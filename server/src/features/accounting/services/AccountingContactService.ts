import type { AccountingContact } from 'generated/prisma';
import { ForbiddenError, NotFoundError, ValidationError } from '../../../lib/errors';
import {
  ACCOUNTING_CONTACT_ARCHIVED,
  ACCOUNTING_CONTACT_REGISTERED,
  crcNumberUfs,
} from '../models/AccountingContact.model';
import type { RegisterContactInput, UpdateContactInput } from '../dtos/AccountingContactDto';
import type { IAccountingContactRepository } from '../repositories/IAccountingContactRepository';
import type { IAccountingPolicy } from '../policies/IAccountingPolicy';
import type { AuditService } from '../../platform/public/audit';
import type { AccountingScope } from '../../platform/public/accountingScope.types';
import { accountingScopeWhere } from '../../platform/public/accountingScope';

/**
 * AccountingContactService — cadastro do contador destinatário (BE-INCR-CONTADOR-DELIVERY, itens
 * 1-3). FIRST-CLASS PRISMA. Catálogo puro: gerencia a IDENTIDADE profissional que o log de entrega
 * referencia por FK; NUNCA posta no razão (um contato é metadado, não valor contábil).
 *
 * Invariantes provadas aqui:
 * - Policy-first: toda entrada checa `canManageAccountingContact`/`canReadAccountingContact` ANTES
 *   de qualquer acesso a dados (o teste prova que o repo não é tocado no caminho negado).
 * - Cross-tenant: id de outro escopo resolve `null` no repo e vira `NotFoundError` — nunca
 *   `ForbiddenError` (D8/ACC-CD-4: um 403 confirmaria que a linha existe em outro tenant).
 * - 1:N por escopo (F-CD5-a): não existe chave de negócio única. Dois contadores vivos no mesmo
 *   `(userId, unitId)` são válidos — por isso não há tratamento de P2002 aqui, ao contrário do
 *   `CounterpartyService`.
 * - Arquivar é SOFT (`deletedAt`) e NÃO é idempotente: a leitura é de linha viva, então a segunda
 *   chamada é `NotFoundError` (o teste prova). Não há rename-on-key (o análogo do `Counterparty`):
 *   sem `@@unique` de nome, não há chave para liberar.
 * - PII: `name`/`email` ficam na linha; o payload de auditoria carrega só `contactId` + o registro
 *   profissional (`crcNumber`/`crcUf`), que a allowlist autoriza explicitamente.
 */
export class AccountingContactService {
  constructor(
    private readonly contactRepo: IAccountingContactRepository,
    private readonly auditService: AuditService,
    private readonly policy: IAccountingPolicy,
  ) {}

  // ── Reads ──────────────────────────────────────────────────────────────────
  async listContacts(scope: AccountingScope): Promise<AccountingContact[]> {
    if (!this.policy.canReadAccountingContact(scope)) {
      throw new ForbiddenError('Você não tem permissão para listar contadores.');
    }
    return this.contactRepo.findManyByUnit(scope);
  }

  async getContact(scope: AccountingScope, id: string): Promise<AccountingContact> {
    if (!this.policy.canReadAccountingContact(scope)) {
      throw new ForbiddenError('Você não tem permissão para ler contadores.');
    }
    return this.requireContact(scope, id);
  }

  /**
   * Resolve um contato do escopo ou lança `NotFoundError`. É o ponto de reuso que o
   * `AccountingDeliveryService` chama para amarrar `contactId` ao pacote (F-CD8-a: o mesmo contato
   * pré-preenche o signatário do PRÓXIMO DTO de geração, responsabilidade do caller).
   */
  async requireContact(scope: AccountingScope, id: string): Promise<AccountingContact> {
    const contact = await this.contactRepo.findById(scope, id);
    if (!contact) throw new NotFoundError(`Contador '${id}' não foi encontrado.`);
    return contact;
  }

  // ── Commands ───────────────────────────────────────────────────────────────
  async registerContact(
    scope: AccountingScope,
    dto: RegisterContactInput,
  ): Promise<AccountingContact> {
    if (!this.policy.canManageAccountingContact(scope)) {
      throw new ForbiddenError('Você não tem permissão para cadastrar contadores.');
    }
    const { userId, unitId } = accountingScopeWhere(scope);
    return this.contactRepo.runTransaction(async (tx) => {
      const created = await this.contactRepo.create(
        {
          userId,
          unitId,
          name: dto.name,
          email: dto.email,
          cpf: dto.cpf,
          phone: dto.phone ?? null,
          crcNumber: dto.crcNumber,
          crcUf: dto.crcUf,
          crcCertificate: dto.crcCertificate ?? null,
          crcCertificateValidUntil: dto.crcCertificateValidUntil
            ? new Date(`${dto.crcCertificateValidUntil}T00:00:00.000Z`)
            : null,
          createdById: scope.actorUserId,
        },
        tx,
      );
      await this.auditService.append(tx, scope, {
        actorUserId: scope.actorUserId,
        eventType: ACCOUNTING_CONTACT_REGISTERED,
        targetType: 'accounting_contact',
        targetId: created.id,
        // name/email JAMAIS entram aqui (D5): a trilha é append-only e hash-encadeada, então PII
        // que entra não sai. `contactId` resolve para a linha, que continua apagável/mascarável.
        payload: { contactId: created.id, crcNumber: created.crcNumber, crcUf: created.crcUf },
      });
      return created;
    });
  }

  /**
   * Atualiza nome/e-mail/CRC. **Sem evento de auditoria** — e isto é deliberado, não esquecimento:
   * o BRIEF (item 14) lista na allowlist apenas `contact.registered` e `contact.archived`, e
   * `canonicalizeAuditPayload` LANÇA para eventType desconhecido. Emitir um `contact.updated` que
   * a spec não previu quebraria o gate em runtime; a lacuna está registrada no relatório da sessão
   * para o dono decidir (regra 2 do formulário — não escolher por conta própria).
   */
  async updateContact(
    scope: AccountingScope,
    id: string,
    dto: UpdateContactInput,
  ): Promise<AccountingContact> {
    if (!this.policy.canManageAccountingContact(scope)) {
      throw new ForbiddenError('Você não tem permissão para editar contadores.');
    }
    await this.requireContact(scope, id);
    // Cruzamento UF × número do CRC no patch PARCIAL: o DTO só cruza quando os dois vêm juntos;
    // aqui o campo que não veio é lido da linha existente, para o patch nunca deixar a linha
    // inconsistente (cédula 10/09 §6, F13). Leitura + gate + escrita DENTRO da tx com `tx`
    // propagado (server/CLAUDE.md gate 5; review achado 7): dois PATCHes concorrentes
    // ({crcNumber:RJ…,crcUf:RJ} × {crcUf:SP}) não podem entrelaçar e deixar RJ-…/SP.
    return this.contactRepo.runTransaction(async (tx) => {
      const current = await this.contactRepo.findById(scope, id, tx);
      if (!current) throw new NotFoundError(`Contador '${id}' não foi encontrado.`);
      const nextNumber = dto.crcNumber ?? current.crcNumber;
      const nextUf = dto.crcUf ?? current.crcUf;
      const embedded = crcNumberUfs(nextNumber);
      // Número gravado fora do formato atual (o `/T-` que a máscara antiga aceitava; 0 linhas no dev.db):
      // sem sigla para cruzar, um patch de UF passaria sem conferência (revisão independente do #426).
      if (embedded.length === 0 && (dto.crcUf !== undefined || dto.crcNumber !== undefined)) {
        throw new ValidationError(
          'o número do CRC gravado não segue o formato do CFC — envie crcNumber (UF-NNNNNN/O-D) junto com crcUf.',
        );
      }
      if (embedded.length && !embedded.includes(nextUf)) {
        throw new ValidationError(
          `crcUf (${nextUf}) diverge da UF do número do CRC (${embedded.join(' ou ')}) — ajuste os dois juntos.`,
        );
      }
      return this.contactRepo.update(scope, id, {
      ...(dto.name !== undefined ? { name: dto.name } : {}),
      ...(dto.email !== undefined ? { email: dto.email } : {}),
      ...(dto.cpf !== undefined ? { cpf: dto.cpf } : {}),
      ...(dto.phone !== undefined ? { phone: dto.phone } : {}),
      ...(dto.crcNumber !== undefined ? { crcNumber: dto.crcNumber } : {}),
      ...(dto.crcUf !== undefined ? { crcUf: dto.crcUf } : {}),
      ...(dto.crcCertificate !== undefined ? { crcCertificate: dto.crcCertificate } : {}),
      ...(dto.crcCertificateValidUntil !== undefined
        ? {
            crcCertificateValidUntil: dto.crcCertificateValidUntil
              ? new Date(`${dto.crcCertificateValidUntil}T00:00:00.000Z`)
              : null,
          }
        : {}),
      }, tx);
    });
  }

  /**
   * Arquiva (soft-delete). **Não é idempotente e o teste prova isso:** `findById` lê só linha viva
   * (`deletedAt: null`), então a segunda chamada é `NotFoundError`, não um no-op silencioso. A FK
   * do log de entrega é `Restrict`, então um contato COM entregas históricas continua resolvível
   * pelo id — arquivar não apaga a trilha nem quebra o log.
   */
  async archiveContact(scope: AccountingScope, id: string): Promise<AccountingContact> {
    if (!this.policy.canManageAccountingContact(scope)) {
      throw new ForbiddenError('Você não tem permissão para arquivar contadores.');
    }
    const contact = await this.contactRepo.findById(scope, id);
    if (!contact) throw new NotFoundError(`Contador '${id}' não foi encontrado.`);

    return this.contactRepo.runTransaction(async (tx) => {
      const archived = await this.contactRepo.update(scope, id, { deletedAt: new Date() }, tx);
      await this.auditService.append(tx, scope, {
        actorUserId: scope.actorUserId,
        eventType: ACCOUNTING_CONTACT_ARCHIVED,
        targetType: 'accounting_contact',
        targetId: id,
        payload: { contactId: id },
      });
      return archived;
    });
  }

  // ── Perfil de pacote (C6b PR-3, F-C6b-2 a) ────────────────────────────────
  /**
   * `GET /delivery/profile` — a lista de `kind` que a UI pré-marca no `build` do pacote para este
   * contato. `null` (nunca salvo) devolve `kinds: []`, nunca lança. Contato arquivado é
   * `NotFoundError` (mesma leitura de linha viva de `requireContact` — `findById` já filtra
   * `deletedAt: null`).
   */
  async getPackageProfile(scope: AccountingScope, contactId: string): Promise<{ kinds: string[] }> {
    if (!this.policy.canReadAccountingContact(scope)) {
      throw new ForbiddenError('Você não tem permissão para ler o perfil de pacote.');
    }
    const contact = await this.requireContact(scope, contactId);
    return { kinds: packageProfileKinds(contact.packageProfile) };
  }

  /**
   * `PUT /delivery/profile` — grava o perfil. SUGESTÃO, não gate (§Bloco B item 6 do BRIEF): o
   * corpo do `build`/`confirm` da entrega pode divergir do perfil salvo e passa normalmente — quem
   * valida `extraJobIds` é `AccountingDeliveryService.resolveExtras`, nunca este método.
   */
  async setPackageProfile(
    scope: AccountingScope,
    contactId: string,
    kinds: string[],
  ): Promise<{ kinds: string[] }> {
    if (!this.policy.canManageAccountingContact(scope)) {
      throw new ForbiddenError('Você não tem permissão para editar o perfil de pacote.');
    }
    await this.requireContact(scope, contactId);
    const updated = await this.contactRepo.updatePackageProfile(scope, contactId, kinds);
    return { kinds: packageProfileKinds(updated.packageProfile) };
  }
}

/** `AccountingContact.packageProfile` é `Json?` (SQLite não tem array nativo) — normaliza para
 *  `string[]`, tolerando `null`/forma inesperada em vez de lançar (dado interno, nunca do usuário
 *  direto: só `setPackageProfile`, já validado pelo DTO `.strict()`, escreve nesta coluna). */
function packageProfileKinds(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
}
