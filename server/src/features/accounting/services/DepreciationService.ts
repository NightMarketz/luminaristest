/**
 * DepreciationService — imobilizado — depreciação (C8). FIRST-CLASS PRISMA.
 *
 * atomicUntil: postEntry
 *   commit 1 — razão: postEntry(sourceType='fixed_asset.depreciation', sourceId=`${assetId}:${yearMonth}`); gate de período dentro da tx
 *              teste: (genérico — PostingService) PostingService.test.ts › "postEntry TOCTOU: preflight passes (OPEN) but authoritative tx-gate fails (period closed between checks) — no write"
 *   commit 2 — subrazão: CAS addAccumulated (+ FULLY_DEPRECIATED ao esgotar a base) + auditoria, runTransaction próprio
 *              teste: DepreciationService.test.ts › "CAS: addAccumulated devolve null (conflito de version) → ConflictError propaga e aborta (nunca vira failed[])"
 *   desfazer (undoQuota) — commit 1: reverseEntry da cota; commit 2: acumulado := saldo inicial + cotas vivas no razão, status,
 *              chave `${assetId}:${yearMonth}` liberada e auditoria. A chave só sai no commit 2: cota Reversed que ainda a tem é
 *              desfazer pela metade, e repetir o comando ou rodar o mês o completa sem segundo estorno
 *              teste: depreciationUndo.integration.test.ts › "repetir o desfazer completa o bem, sem segundo estorno"
 *   reconcile — runMonth() de novo completa SÓ o commit 2; reconcile() recompõe o acumulado pela soma do razão
 *              teste: DepreciationService.test.ts › "drift (accumulated diverge da soma do razão) → repara 1×; 2ª chamada não repara mais nada"
 *   fora da tx — re-drive best-effort de rascunhos (redriveMissingDrafts) dentro do reconcile
 *              teste: [sem teste — GAP-MAP] (falha do redriveMissingDrafts não é exercitada)
 */
import type { FixedAsset, FixedAssetClass, Prisma } from 'generated/prisma';
import logger from '../../../lib/logger';
import { AccountingPeriodNotOpenError, ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../../lib/errors';
import { amortizationTerms, quotaCumulativa, quotaCumulativaLinear } from '../models/FixedAsset.model';
import type { RunDepreciationFailure, RunDepreciationInput, RunDepreciationResult, ReconcileFixedAssetsInput, ReconcileFixedAssetsResult, UndoDepreciationInput } from '../dtos/DepreciationDto';
import type { IFixedAssetRepository } from '../repositories/IFixedAssetRepository';
import type { IFixedAssetClassRepository } from '../repositories/IFixedAssetClassRepository';
import type { IAccountRepository } from '../repositories/IAccountRepository';
import type { IJournalEntryRepository } from '../repositories/IJournalEntryRepository';
import type { IPostingRepository } from '../repositories/IPostingRepository';
import type { AccountingScopeSettingsService, AccountingScopeSettingsView } from './AccountingScopeSettingsService';
import type { PostingService } from './PostingService';
import type { AuditService } from '../../platform/public/audit';
import type { IAccountingPolicy } from '../policies/IAccountingPolicy';
import type { AccountingScope } from '../../platform/public/accountingScope.types';
import type { IFixedAssetDraftRedriver } from './IFixedAssetDraftCreator';

export const DEPRECIATION_POSTED = 'depreciation.posted';
export const DEPRECIATION_UNDONE = 'depreciation.undone';

/** `sourceType` das quotas mensais — chave de idempotência é `${assetId}:${yearMonth}` (item 13). */
export const DEPRECIATION_SOURCE_TYPE = 'fixed_asset.depreciation';

/** FIX-MENSAGENS-ID-INTERNO lote 4 (F-MSG-2 a1): o bem é `código — descrição` e a classe `código — nome`, como no
 *  FixedAssetService; o cuid só sem rótulo. */
const rotuloAtivo = (a: { id: string; code: string; description: string | null }) => [a.code, a.description].filter(Boolean).join(' — ') || a.id;
const rotuloClasse = (c: { id: string; code: string; name: string }) => [c.code, c.name].filter(Boolean).join(' — ') || c.id;

function minBigInt(a: bigint, b: bigint): bigint {
  return a < b ? a : b;
}

/** Meses de `from` até `to`, INCLUSIVE dos dois extremos (item 12: "mês de ativação e de baixa
 *  contam inteiros") — MESMA fórmula de `FixedAssetService.ts` (duplicada de propósito: são dois
 *  serviços do mesmo nó lendo a mesma regra de domínio, não uma dependência entre eles). */
function monthsBetweenInclusive(from: Date, to: Date): number {
  return (to.getUTCFullYear() - from.getUTCFullYear()) * 12 + (to.getUTCMonth() - from.getUTCMonth()) + 1;
}

/**
 * Série cumulativa do ativo, já com o cap na base. Depreciação: taxa anual (`bookAnnualRateBp ?? annualRateBp`, item
 * 12). Benfeitoria (C8 emenda 3.2, E11): linear em `nBook = min(nContrato, nVida)` meses, `nContrato` de `activatedAt`
 * a `leaseEndDate` inclusive — o razão é o livro contábil; `nFiscal` fica para o Bloco F (P3).
 */
function cumulativeSeries(asset: FixedAsset, klass: FixedAssetClass, base: bigint): (k: number) => bigint {
  if (klass.kind !== 'AMORTIZATION_LEASEHOLD') {
    const bp = asset.bookAnnualRateBp ?? asset.annualRateBp;
    return (k) => minBigInt(quotaCumulativa(base, bp, k), base);
  }
  if (!asset.leaseEndDate) {
    throw new ValidationError(`Ativo '${asset.code}' é benfeitoria (classe '${klass.code}') sem leaseEndDate — não há prazo de amortização (E10).`);
  }
  const { nBook } = amortizationTerms(monthsBetweenInclusive(asset.activatedAt!, asset.leaseEndDate), asset.annualRateBp);
  return (k) => quotaCumulativaLinear(base, nBook, k);
}

/** Item 16 aplicado à conta da benfeitoria: nomeia a conta ausente antes de postar qualquer ativo. */
function assertAmortizationAccount(klass: FixedAssetClass): void {
  if (klass.kind === 'AMORTIZATION_LEASEHOLD' && !klass.amortizationExpenseAccountId) {
    throw new ValidationError(
      `Classe '${klass.code}' (benfeitoria) não tem amortizationExpenseAccountId configurada — configure antes de rodar a amortização (item 16; referencial 3.01.01.07.01.24).`,
    );
  }
}

function lastDayOfMonthUTC(year: number, month: number): Date {
  return new Date(Date.UTC(year, month, 0));
}

function yearMonthOf(dateOnly: string): string {
  return dateOnly.slice(0, 7);
}

const mesAno = (yearMonth: string) => yearMonth.split('-').reverse().join('/');

/** Bem esgotado que perdeu cota volta a depreciar; os outros status não mudam. */
const statusComAcumulado = (asset: FixedAsset, acumulado: bigint) =>
  asset.status === 'FULLY_DEPRECIATED' && acumulado < asset.costCents - asset.residualValueCents ? ('ACTIVE' as const) : undefined;

/**
 * DepreciationService — depreciação mensal + reconcile (BE-INCR-FIXED-ASSETS, nó C8, PR-3, Bloco
 * C itens 12-17). FIRST-CLASS PRISMA, via os repositórios do próprio nó (Contrato §2/§3).
 *
 * **ACC-TIEOUT em DUAS txs (item 14, parecer D3 emendado):** `PostingService.postEntry` abre sua
 * PRÓPRIA tx raiz e não aceita `tx` externo — logo tx1 = `postEntry` (idempotente por `sourceId`)
 * e tx2 = CAS `addAccumulated` + auditoria, num `runTransaction` separado. A janela de crash entre
 * as duas converge por DOIS caminhos: (a) o predicado barato do read-first desta classe — uma
 * chamada seguinte de `runMonth` acha a entry (tx1 já feita) e, se `acumulado` ainda não reflete a
 * cumulativa esperada, completa SÓ a tx2 (sem repostar); (b) `reconcile`, que recomputa
 * `accumulatedDepreciationCents` a partir da SOMA do razão — a rede de segurança para qualquer
 * drift que (a) não pegou (ex.: ninguém rodou aquele mês de novo).
 */
export class DepreciationService {
  // BE-INCR-FIXED-ASSETS PR-5 (setter injection — quebra o ciclo de construção
  // DepreciationService ← FixedAssetService ← [este dep, implementado por PayableService] ←
  // DepreciationService; ver IFixedAssetDraftCreator.ts). `undefined` até o factory wirar:
  // `draftsCreated` fica 0 (o gancho documentado desde o PR-3 — "vazio até o PR-5 existir").
  private fixedAssetDraftRedriver?: IFixedAssetDraftRedriver;

  setFixedAssetDraftRedriver(redriver: IFixedAssetDraftRedriver): void {
    this.fixedAssetDraftRedriver = redriver;
  }

  constructor(
    private readonly assetRepo: IFixedAssetRepository,
    private readonly classRepo: IFixedAssetClassRepository,
    private readonly accountRepo: IAccountRepository,
    private readonly journalEntryRepo: IJournalEntryRepository,
    private readonly postingRepo: IPostingRepository,
    private readonly settingsService: AccountingScopeSettingsService,
    private readonly postingService: PostingService,
    private readonly auditService: AuditService,
    private readonly policy: IAccountingPolicy,
  ) {}

  /**
   * POST /fixed-assets/depreciation/run (item 12). Processa UM mês para TODOS os ativos `ACTIVE`
   * depreciáveis do escopo. Pré-checagem das contas (despesa do escopo + acumulada de CADA classe
   * envolvida) roda ANTES de postar qualquer ativo (item 16). Por ativo: só
   * `AccountingPeriodNotOpenError` vira `failed[]` (memória `erro-especifico-para-skip-em-job`);
   * qualquer outro erro aborta a chamada inteira.
   */
  async runMonth(scope: AccountingScope, dto: RunDepreciationInput): Promise<RunDepreciationResult> {
    if (!this.policy.canManageFixedAssets(scope)) {
      throw new ForbiddenError('Você não tem permissão para rodar a depreciação mensal.');
    }
    const settings = await this.settingsService.get(scope);
    if (!settings.depreciationExpenseAccountId) {
      throw new ValidationError(
        'depreciationExpenseAccountId não configurado em AccountingScopeSettings — configure antes de rodar a depreciação (item 16).',
      );
    }

    const [year, month] = dto.yearMonth.split('-').map(Number);
    const endOfMonth = lastDayOfMonthUTC(year, month);
    const assets = await this.assetRepo.findActiveDepreciable(scope, endOfMonth);

    // Item 16 — nomeia a conta ausente ANTES de postar qualquer ativo: valida TODAS as classes
    // envolvidas num passo prévio, não lazily dentro do loop de postagem.
    const classesById = new Map<string, FixedAssetClass>();
    for (const classId of new Set(assets.map((a) => a.classId))) {
      const klass = await this.classRepo.findById(scope, classId);
      if (!klass) throw new NotFoundError(`Classe de bem do ativo '${rotuloAtivo(assets.find((a) => a.classId === classId)!)}' não foi encontrada.`);
      if (!klass.accumulatedDepreciationAccountId) {
        throw new ValidationError(
          `Classe '${klass.code}' não tem accumulatedDepreciationAccountId configurada — configure antes de rodar a depreciação (item 16).`,
        );
      }
      assertAmortizationAccount(klass);
      classesById.set(classId, klass);
    }

    let posted = 0;
    let skipped = 0;
    const failed: RunDepreciationFailure[] = [];

    for (const asset of assets) {
      const klass = classesById.get(asset.classId)!;
      try {
        const { outcome } = await this.postQuotaStep(scope, asset, klass, settings, dto.yearMonth, endOfMonth);
        if (outcome === 'posted') posted += 1;
        else skipped += 1;
      } catch (error) {
        if (error instanceof AccountingPeriodNotOpenError) {
          failed.push({ assetId: asset.id, code: 'PERIOD_NOT_OPEN', message: error.message });
          continue;
        }
        throw error;
      }
    }

    return { yearMonth: dto.yearMonth, posted, skipped, failed };
  }

  /**
   * Chamado pelo `FixedAssetService.disposeAsset` (execution-plan Passo 14 — "baixa sequencial"):
   * posta a quota do MÊS de `disposedAt` para este ativo, idempotente pelo mesmo mecanismo do
   * `runMonth`, antes do entry de baixa. Substitui o 400 temporário do PR-2. Classe não-depreciável
   * (LAND) não tem quota — no-op.
   */
  async postQuotaForDisposal(scope: AccountingScope, assetId: string, disposedAtDateOnly: string): Promise<void> {
    if (!this.policy.canManageFixedAssets(scope)) {
      throw new ForbiddenError('Você não tem permissão para rodar a depreciação mensal.');
    }
    let asset = await this.assetRepo.findById(scope, assetId);
    if (!asset) throw new NotFoundError(`Ativo '${assetId}' não foi encontrado.`);
    const klass = await this.classRepo.findById(scope, asset.classId);
    if (!klass) throw new NotFoundError(`Classe de bem do ativo '${rotuloAtivo(asset)}' não foi encontrada.`);
    if (!klass.depreciable) return;
    if (!klass.accumulatedDepreciationAccountId) {
      throw new ValidationError(`Classe '${klass.code}' não tem accumulatedDepreciationAccountId configurada (item 16).`);
    }
    assertAmortizationAccount(klass);
    const settings = await this.settingsService.get(scope);
    if (!settings.depreciationExpenseAccountId) {
      throw new ValidationError('depreciationExpenseAccountId não configurado em AccountingScopeSettings (item 16).');
    }
    const yearMonth = yearMonthOf(disposedAtDateOnly);
    const [year, month] = yearMonth.split('-').map(Number);
    // A baixa tira do razão o acumulado do bem: um desfazer que caiu no meio, em outro mês, a faria tirar a cota já estornada.
    if (await this.alinharAoRazao(scope, asset)) asset = (await this.assetRepo.findById(scope, assetId)) ?? asset;
    await this.postQuotaStep(scope, asset, klass, settings, yearMonth, lastDayOfMonthUTC(year, month));
  }

  /**
   * POST /fixed-assets/:id/depreciation/undo (dono, 25/12/2026: "Desfazer pelo bem"). Estorna a ÚLTIMA cota do bem e
   * recompõe o acumulado. Bem baixado não desfaz: a baixa já usou o acumulado no ganho ou na perda.
   */
  async undoQuota(scope: AccountingScope, assetId: string, dto: UndoDepreciationInput): Promise<FixedAsset> {
    if (!this.policy.canManageFixedAssets(scope)) {
      throw new ForbiddenError('Você não tem permissão para desfazer a depreciação.');
    }
    const asset = await this.assetRepo.findById(scope, assetId);
    if (!asset) throw new NotFoundError(`Ativo '${assetId}' não foi encontrado.`);
    if (asset.status === 'DISPOSED') {
      throw new ConflictError(`O bem '${rotuloAtivo(asset)}' já foi baixado, e a baixa usou a depreciação acumulada: a cota não pode ser desfeita.`);
    }
    const cota = await this.journalEntryRepo.findBySource(scope, DEPRECIATION_SOURCE_TYPE, `${asset.id}:${dto.yearMonth}`);
    if (cota?.status === 'Reversed') return this.concluirDesfazer(scope, asset, dto.yearMonth);

    const vivas = await this.journalEntryRepo.findDebitsBySourcePrefix(scope, DEPRECIATION_SOURCE_TYPE, `${asset.id}:`, ['Posted', 'Reconciled'], new Date('9999-12-31'));
    const ultima = vivas.at(-1);
    if (!cota || ultima?.id !== cota.id) {
      const qual = ultima ? `A última cota lançada é a de ${mesAno(ultima.sourceId.slice(asset.id.length + 1))}.` : 'O bem não tem cota lançada.';
      throw new ConflictError(
        cota
          ? `Só a última cota do bem '${rotuloAtivo(asset)}' pode ser desfeita. ${qual} Desfaça da mais nova para a mais antiga.`
          : `O bem '${rotuloAtivo(asset)}' não tem cota lançada em ${mesAno(dto.yearMonth)}. ${qual}`,
      );
    }
    const diaDaCota = cota.date.toISOString().slice(0, 10);
    if (dto.reversalPostingDate < diaDaCota) {
      const dia = diaDaCota.split('-').reverse().join('/');
      throw new ValidationError(`O estorno não pode ter data anterior à da cota, que é de ${dia}. A primeira data aceita é ${dia}.`);
    }
    await this.postingService.reverseEntry(scope, {
      unitId: scope.unitId,
      lancamentoId: cota.id,
      reversalPostingDate: dto.reversalPostingDate,
      reason: dto.reason,
      // Quem desfaz é uma pessoa: num período reaberto vale o motivo dela, não o texto do gravador automático (item 36).
      extemporaneousReason: dto.reason,
      automaticWriter: true,
    });
    return this.concluirDesfazer(scope, asset, dto.yearMonth);
  }

  /** Commit 2 do desfazer: o acumulado vem da soma viva do razão, então repetir dá o mesmo valor. */
  private async concluirDesfazer(scope: AccountingScope, asset: FixedAsset, yearMonth: string): Promise<FixedAsset> {
    return this.assetRepo.runTransaction(async (tx) => {
      const atual = await this.assetRepo.findById(scope, asset.id, tx);
      const cota = await this.journalEntryRepo.findBySource(scope, DEPRECIATION_SOURCE_TYPE, `${asset.id}:${yearMonth}`, tx);
      if (atual && cota?.status !== 'Reversed') return atual; // outra chamada já concluiu este desfazer
      const acumulado = await this.acumuladoDoRazao(scope, asset, tx);
      const recomposto =
        atual &&
        (await this.assetRepo.addAccumulated(scope, atual.id, acumulado - atual.accumulatedDepreciationCents, atual, statusComAcumulado(atual, acumulado), tx));
      if (!recomposto || !cota) {
        throw new ConflictError(`Ativo '${rotuloAtivo(asset)}' foi alterado por outra operação ao desfazer a cota — releia e tente de novo.`);
      }
      await this.journalEntryRepo.setSourceId(scope, cota.id, `${asset.id}:${yearMonth}:undone:${cota.id}`, tx);
      const quotaCents = cota.postings.reduce((soma, p) => soma + p.debitCents, 0n);
      await this.auditService.append(tx, scope, {
        actorUserId: scope.actorUserId,
        eventType: DEPRECIATION_UNDONE,
        targetType: 'fixed_asset',
        targetId: asset.id,
        payload: { assetId: asset.id, yearMonth, quotaCents: quotaCents.toString(), entryId: cota.id, reversalId: cota.reversedById },
      });
      return recomposto;
    });
  }

  private async acumuladoDoRazao(scope: AccountingScope, asset: FixedAsset, tx?: Prisma.TransactionClient): Promise<bigint> {
    return asset.openingAccumulatedCents + BigInt(await this.postingRepo.sumCreditsBySourcePrefix(scope, DEPRECIATION_SOURCE_TYPE, `${asset.id}:`, tx));
  }

  /** Acumulado do bem := razão, quando divergem (queda entre os dois commits de lançar ou de desfazer). */
  private async alinharAoRazao(scope: AccountingScope, asset: FixedAsset): Promise<boolean> {
    const expected = await this.acumuladoDoRazao(scope, asset);
    if (expected === asset.accumulatedDepreciationCents) return false;
    await this.assetRepo.reconcileAccumulated(scope, asset.id, expected, statusComAcumulado(asset, expected));
    logger.warn('Fixed asset reconcile: accumulated drift repaired from ledger', {
      assetId: asset.id,
      was: asset.accumulatedDepreciationCents.toString(),
      expected: expected.toString(),
    });
    return true;
  }

  /**
   * Um ativo, um mês (item 12/13). Read-first decide `posted` vs `skipped`; dentro do ramo
   * `skipped` (entry já existe), completa a tx2 sozinho se ela ficou pendente de um crash
   * anterior, sem repostar tx1 e só até o que o razão tem.
   */
  private async postQuotaStep(
    scope: AccountingScope,
    lido: FixedAsset,
    klass: FixedAssetClass,
    settings: AccountingScopeSettingsView,
    yearMonth: string,
    endOfMonth: Date,
  ): Promise<{ asset: FixedAsset; outcome: 'posted' | 'skipped' }> {
    const sourceId = `${lido.id}:${yearMonth}`;
    const achado = await this.journalEntryRepo.findBySource(scope, DEPRECIATION_SOURCE_TYPE, sourceId);
    // Cota estornada que ainda tem a chave: desfazer que caiu no meio. Completa e segue para lançar o mês de novo.
    const pendente = achado?.status === 'Reversed';
    const asset = pendente ? await this.concluirDesfazer(scope, lido, yearMonth) : lido;
    const existing = pendente ? null : achado;
    const base = asset.costCents - asset.residualValueCents;
    const k = monthsBetweenInclusive(asset.activatedAt!, endOfMonth);
    const cumulativeAt = cumulativeSeries(asset, klass, base);
    const cumK = cumulativeAt(k);
    const isAmortization = klass.kind === 'AMORTIZATION_LEASEHOLD';

    if (existing) {
      // [D3] predicado barato, sem somar o razão: o acumulado já alcança a cumulativa esperada até este mês (`cumK` é o alvo
      // TOTAL, já com `opening`). Abaixo dela há duas causas, e só o razão as separa: tx2 que não rodou (o crédito está lá, falta
      // no bem) ou mês anterior sem cota (não está lá, e rodar aquele mês é o que o lança). Só a primeira se completa aqui.
      if (cumK <= asset.accumulatedDepreciationCents) return { asset, outcome: 'skipped' };
      const acumulado = await this.acumuladoDoRazao(scope, asset);
      const owed = acumulado - asset.accumulatedDepreciationCents;
      if (owed <= 0n) return { asset, outcome: 'skipped' };
      const nextStatus = acumulado === base ? ('FULLY_DEPRECIATED' as const) : undefined;
      const repaired = await this.completeTx2(scope, asset, owed, nextStatus, yearMonth, existing.id);
      return { asset: repaired, outcome: 'skipped' };
    }

    const cumK1 = k > 1 ? cumulativeAt(k - 1) : 0n;
    const rawDelta = cumK - cumK1;
    const quota = minBigInt(rawDelta, base - asset.accumulatedDepreciationCents);
    if (quota <= 0n) return { asset, outcome: 'skipped' };

    // E12 (F-EM-7 → b): benfeitoria debita a conta de amortização da classe; o crédito reusa a acumulada da classe.
    const despesaAccount = isAmortization
      ? await this.requireAccount(scope, klass.amortizationExpenseAccountId!, 'despesa de amortização (amortizationExpenseAccountId)', `da classe '${rotuloClasse(klass)}'`)
      : await this.requireAccount(scope, settings.depreciationExpenseAccountId!, 'despesa de depreciação (depreciationExpenseAccountId)', `das configurações contábeis (depreciação do ativo '${rotuloAtivo(asset)}')`);
    const acumuladaAccount = await this.requireAccount(scope, klass.accumulatedDepreciationAccountId!, 'depreciação acumulada (accumulatedDepreciationAccountId)', `da classe '${rotuloClasse(klass)}'`);

    const dateStr = `${yearMonth}-${String(endOfMonth.getUTCDate()).padStart(2, '0')}`;
    const entry = await this.postingService.postEntry(scope, {
      unitId: scope.unitId,
      date: dateStr,
      description: `${isAmortization ? 'Amortização' : 'Depreciação'} de ${asset.code} — ${klass.name} (${yearMonth})`,
      sourceType: DEPRECIATION_SOURCE_TYPE,
      automaticWriter: true,
      sourceId,
      lines: [
        { accountCode: despesaAccount.code, debitCents: Number(quota), creditCents: 0 },
        { accountCode: acumuladaAccount.code, debitCents: 0, creditCents: Number(quota) },
      ],
    });

    const nextStatus = asset.accumulatedDepreciationCents + quota === base ? ('FULLY_DEPRECIATED' as const) : undefined;
    const posted = await this.completeTx2(scope, asset, quota, nextStatus, yearMonth, entry.id);
    return { asset: posted, outcome: 'posted' };
  }

  /** tx2 — CAS de `accumulatedDepreciationCents` (+ `status` quando esgota a base) + auditoria (item 17). */
  private async completeTx2(
    scope: AccountingScope,
    asset: FixedAsset,
    deltaCents: bigint,
    nextStatus: 'FULLY_DEPRECIATED' | undefined,
    yearMonth: string,
    entryId: string,
  ): Promise<FixedAsset> {
    return this.assetRepo.runTransaction(async (tx) => {
      const updated = await this.assetRepo.addAccumulated(
        scope,
        asset.id,
        deltaCents,
        { accumulatedDepreciationCents: asset.accumulatedDepreciationCents, version: asset.version },
        nextStatus,
        tx,
      );
      if (!updated) {
        throw new ConflictError(`Ativo '${rotuloAtivo(asset)}' foi alterado por outra operação durante a depreciação — releia e tente de novo.`);
      }
      await this.auditService.append(tx, scope, {
        actorUserId: scope.actorUserId,
        eventType: DEPRECIATION_POSTED,
        targetType: 'fixed_asset',
        targetId: asset.id,
        payload: { assetId: asset.id, yearMonth, quotaCents: deltaCents.toString(), entryId },
      });
      return updated;
    });
  }

  /**
   * POST /fixed-assets/reconcile (item 13/14) — espelho de `InventoryService.reconcileInventory`:
   * recomputa `accumulatedDepreciationCents` a partir de `opening + Σcréditos do razão` e repara
   * drift com `logger.warn`. Best-effort por item (um ativo falhando não aborta o passo).
   * `draftsCreated` é o gancho do re-drive de payables com `fixedAssetItems` sem rascunho — vazio
   * até o PR-5 existir (item 22).
   */
  async reconcile(scope: AccountingScope, _dto: ReconcileFixedAssetsInput): Promise<ReconcileFixedAssetsResult> {
    if (!this.policy.canManageFixedAssets(scope)) {
      throw new ForbiddenError('Você não tem permissão para reconciliar ativos.');
    }
    let checked = 0;
    let repaired = 0;
    const assets = await this.assetRepo.findManyByUnit(scope, {});
    for (const asset of assets) {
      checked += 1;
      try {
        if (await this.alinharAoRazao(scope, asset)) repaired += 1;
      } catch (error) {
        logger.warn('Fixed asset reconcile: item re-drive failed', { assetId: asset.id, error });
      }
    }

    // Gancho de re-drive de payables com itens de imobilizado sem rascunho (item 13/22/28) —
    // delega a `IFixedAssetDraftRedriver` (setter-injected; ver ctor). Sem wiring, 0 (mesmo
    // comportamento documentado desde o PR-3 — "vazio até o PR-5 existir").
    const draftsCreated = (await this.fixedAssetDraftRedriver?.redriveMissingDrafts(scope)) ?? 0;

    logger.info('Fixed asset reconcile pass complete', { checked, repaired, draftsCreated });
    return { checked, repaired, draftsCreated };
  }

  /** `dono`: quem guarda o id (classe, configurações) — todo id daqui é interno, então a mensagem nomeia o dono (F-MSG-1 a). */
  private async requireAccount(scope: AccountingScope, id: string, label: string, dono: string) {
    const account = await this.accountRepo.findById(scope, id);
    if (!account || account.deletedAt) throw new ValidationError(`${label} ${dono} não existe neste escopo.`);
    if (!account.acceptsEntries) throw new ValidationError(`${label} '${account.code}' não aceita lançamentos (não é folha).`);
    return account;
  }
}
