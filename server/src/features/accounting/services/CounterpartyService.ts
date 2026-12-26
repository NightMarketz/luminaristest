import { ForbiddenError, NotFoundError, ValidationError } from '../../../lib/errors';
import { Prisma } from 'generated/prisma';
import type { Counterparty } from 'generated/prisma';
import {
  COUNTERPARTY_ARCHIVED,
  COUNTERPARTY_CREATED,
  COUNTERPARTY_REGIME_SET,
  deletedCounterpartyName,
  erroRegimeContraparte,
  deletedCounterpartyNameNormalized,
  normalizeCounterpartyName,
} from '../models/Counterparty.model';
import type {
  ArchiveCounterpartyInput,
  CreateCounterpartyInput,
  ListCounterpartiesQueryInput,
  SetCounterpartyRegimeInput,
} from '../dtos/CounterpartyDto';
import { assertKnownCodes } from '../models/registrationVocabulary';
import type { RegistrationVocabularyPort } from '../ports/RegistrationVocabularyPort';
import type { ICounterpartyRepository } from '../repositories/ICounterpartyRepository';
import type { IAccountingPolicy } from '../policies/IAccountingPolicy';
import type { AuditService } from '../../platform/public/audit';
import type { AccountingScope } from '../../platform/public/accountingScope.types';
import { accountingScopeWhere } from '../../platform/public/accountingScope';

/**
 * CounterpartyService — supplier/customer catalog (INCR-COUNTERPARTY / A1). FIRST-CLASS PRISMA. Pure
 * catalog CRUD (create/list/get/archive): it manages the counterparty IDENTITY that the AP/AR
 * subledger links to by FK; it NEVER posts to the ledger (a counterparty is metadata, not a ledger
 * value). The AP/AR create paths resolve a body-supplied counterpartyId through
 * `counterpartyRepo.findById(scope, id)` RE-SCOPED (SEC-A1-1), so this service owns the only scoped
 * catalog reads/writes.
 *
 * Invariants proved here:
 * - SEC-A1-2: the business key is `[userId, unitId, type, nameNormalized]` (dedupe per SCOPE, folded —
 *   BRIEF-W2-A/F1(b)) — a P2002 maps to a ValidationError, never a raw crash. Two tenants named "ACME"
 *   are two distinct rows; " Padaria X" and "padaria x" within the SAME scope are the SAME row.
 * - SEC-A1-4: archive is soft (deletedAt + rename-on-key on BOTH `name → deleted:<id>:<name>` and
 *   `nameNormalized → deleted:<id>:<nameNormalized>`) so the unique key is freed and an archive+recreate
 *   of the same name never trips P2002. Historical AP/AR links stay intact (the FK id is stable; the
 *   mangled name lives only on the archived row).
 * - Every catalog state change emits an AuditEvent in the SAME tx (T8).
 */
export class CounterpartyService {
  constructor(
    private readonly counterpartyRepo: ICounterpartyRepository,
    private readonly auditService: AuditService,
    private readonly policy: IAccountingPolicy,
    private readonly vocabulary: Pick<RegistrationVocabularyPort, 'counterpartyRegimes'>,
  ) {}

  // ── Reads ──────────────────────────────────────────────────────────────────
  async listCounterparties(
    scope: AccountingScope,
    params: ListCounterpartiesQueryInput,
  ): Promise<Counterparty[]> {
    if (!this.policy.canReadCounterparty(scope)) {
      throw new ForbiddenError('Você não tem permissão para listar contrapartes.');
    }
    return this.counterpartyRepo.findManyByUnit(scope, {
      type: params.type,
      includeArchived: params.includeArchived,
    });
  }

  async getCounterparty(scope: AccountingScope, id: string): Promise<Counterparty> {
    if (!this.policy.canReadCounterparty(scope)) {
      throw new ForbiddenError('Você não tem permissão para ler contrapartes.');
    }
    const counterparty = await this.counterpartyRepo.findById(scope, id);
    if (!counterparty) throw new NotFoundError(`Contraparte '${id}' não foi encontrada.`);
    return counterparty;
  }

  // ── Create ─────────────────────────────────────────────────────────────────
  async createCounterparty(scope: AccountingScope, dto: CreateCounterpartyInput): Promise<Counterparty> {
    if (!this.policy.canManageCounterparty(scope)) {
      throw new ForbiddenError('Você não tem permissão para criar contrapartes.');
    }
    this.assertRegimeConhecido(dto.regimeTributario);
    const { userId, unitId } = accountingScopeWhere(scope);
    const erroRegime = erroRegimeContraparte(dto.regimeTributario, dto.taxId);
    if (erroRegime) throw new ValidationError(erroRegime);
    try {
      return await this.counterpartyRepo.runTransaction(async (tx) => {
        await this.assertDeclaracaoNoEscopo(scope, dto.declaracaoOptanteDocumentId ?? null, tx);
        const created = await this.counterpartyRepo.create(
          {
            userId,
            unitId,
            type: dto.type,
            name: dto.name,
            nameNormalized: normalizeCounterpartyName(dto.name),
            ref: dto.ref ?? null,
            taxId: dto.taxId ?? null,
            regimeTributario: dto.regimeTributario ?? null,
            declaracaoOptanteDocumentId: dto.declaracaoOptanteDocumentId ?? null,
            createdById: scope.actorUserId,
          },
          tx,
        );
        await this.auditService.append(tx, scope, {
          actorUserId: scope.actorUserId,
          eventType: COUNTERPARTY_CREATED,
          targetType: 'counterparty',
          targetId: created.id,
          // name is third-party PII on a hash-chained trail with no deletedAt/cascade/retroactive
          // fix (dono decision 2026-08-31, AskUserQuestion "trocar por referência") — counterpartyId
          // resolves to the row, which stays deletable/maskable. Mirrors the implicit-mint payload in
          // counterpartyResolution.ts and matches ACCOUNTING_AUDIT_EVENTS['counterparty.created'] already.
          payload: { counterpartyId: created.id, type: created.type, ref: created.ref, regimeTributario: created.regimeTributario ?? '' },
        });
        return created;
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ValidationError(
          `Já existe uma contraparte ${dto.type === 'CUSTOMER' ? 'cliente' : 'fornecedor'} com o nome '${dto.name}' nesta unidade.`,
        );
      }
      throw error;
    }
  }

  // ── Archive ────────────────────────────────────────────────────────────────
  /**
   * Archive a counterparty: soft-delete (deletedAt) + rename-on-key so the name is freed for reuse
   * (SEC-A1-4). Idempotent — archiving an already-archived counterparty returns it unchanged. The AP/
   * AR rows that reference it keep their own name snapshot and their stable counterpartyId link.
   */
  async archiveCounterparty(
    scope: AccountingScope,
    id: string,
    _dto: ArchiveCounterpartyInput,
  ): Promise<Counterparty> {
    if (!this.policy.canManageCounterparty(scope)) {
      throw new ForbiddenError('Você não tem permissão para arquivar contrapartes.');
    }
    const counterparty = await this.counterpartyRepo.findById(scope, id);
    if (!counterparty) throw new NotFoundError(`Contraparte '${id}' não foi encontrada.`);
    if (counterparty.deletedAt) return counterparty; // idempotent

    return this.counterpartyRepo.runTransaction(async (tx) => {
      const archived = await this.counterpartyRepo.update(
        scope,
        id,
        {
          deletedAt: new Date(),
          name: deletedCounterpartyName(id, counterparty.name),
          // BRIEF-W2-A comp. 4: mangle nameNormalized TOO — the `@@unique` constrains it now, not
          // `name`. Without this, the rename-on-delete frees `name` but leaves `nameNormalized`
          // occupied, and an archive+recreate of the same name trips P2002 again (SEC-A1-4, memória
          // unique-de-idempotencia-x-soft-delete).
          nameNormalized: deletedCounterpartyNameNormalized(id, counterparty.nameNormalized),
        },
        tx,
      );
      await this.auditService.append(tx, scope, {
        actorUserId: scope.actorUserId,
        eventType: COUNTERPARTY_ARCHIVED,
        targetType: 'counterparty',
        targetId: id,
        // name dropped for the same reason as counterparty.created above — reference, not PII, on
        // the immutable trail; matches ACCOUNTING_AUDIT_EVENTS['counterparty.archived'] already.
        payload: { counterpartyId: id, type: counterparty.type },
      });
      return archived;
    });
  }

  // ── Regime (RETENCOES-FONTE PR-1, item 5) ─────────────────────────────────
  /**
   * Comando que grava `regimeTributario` e `declaracaoOptanteDocumentId` (F-RET-5 a). A coerência com o `taxId` da linha
   * (PF ⇒ CPF) e o escopo do SourceDocument rodam DENTRO da tx, sobre a linha relida. Contraparte arquivada ⇒ 404.
   * Auditoria sem `taxId` nem nome (memória allowlist de auditoria).
   */
  async setRegime(scope: AccountingScope, id: string, dto: SetCounterpartyRegimeInput): Promise<Counterparty> {
    if (!this.policy.canManageCounterparty(scope)) {
      throw new ForbiddenError('Você não tem permissão para alterar contrapartes.');
    }
    this.assertRegimeConhecido(dto.regimeTributario);
    return this.counterpartyRepo.runTransaction(async (tx) => {
      const atual = await this.counterpartyRepo.findById(scope, id, tx);
      if (!atual) throw new NotFoundError(`Contraparte '${id}' não foi encontrada.`);
      const erroRegime = erroRegimeContraparte(dto.regimeTributario, atual.taxId);
      if (erroRegime) throw new ValidationError(erroRegime);
      const declaracao = dto.declaracaoOptanteDocumentId ?? null;
      await this.assertDeclaracaoNoEscopo(scope, declaracao, tx);
      const updated = await this.counterpartyRepo.update(scope, id, { regimeTributario: dto.regimeTributario, declaracaoOptanteDocumentId: declaracao }, tx);
      await this.auditService.append(tx, scope, {
        actorUserId: scope.actorUserId,
        eventType: COUNTERPARTY_REGIME_SET,
        targetType: 'counterparty',
        targetId: id,
        payload: { counterpartyId: id, regimeTributario: updated.regimeTributario ?? '', declaracaoOptanteDocumentId: updated.declaracaoOptanteDocumentId ?? '' },
      });
      return updated;
    });
  }

  /** PAIS-NA-BORDA F5 P5: a lista de regimes é do país; `null`/ausente (sem regime) segue livre. */
  private assertRegimeConhecido(regime: string | null | undefined): void {
    assertKnownCodes('REGIME_CONTRAPARTE_DESCONHECIDO', { regimeTributario: { code: regime, accepted: this.vocabulary.counterpartyRegimes } });
  }

  /** A declaração de optante é um SourceDocument vivo do MESMO escopo; de outro escopo ou apagado ⇒ 400. */
  private async assertDeclaracaoNoEscopo(scope: AccountingScope, documentId: string | null, tx: Prisma.TransactionClient): Promise<void> {
    if (documentId === null) return;
    if (!(await this.counterpartyRepo.sourceDocumentExists(scope, documentId, tx))) {
      throw new ValidationError(`declaracaoOptanteDocumentId '${documentId}' não é um documento desta unidade.`);
    }
  }
}
