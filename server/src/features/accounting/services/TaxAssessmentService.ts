/**
 * TaxAssessmentService — apuração trimestral de IRPJ/CSLL (nó X7, Fase A). FIRST-CLASS PRISMA.
 *
 * atomicUntil: postEntry
 *   commit 1 — razão: reverseEntry da provisão viva de cada substituída da cadeia (tx própria, idempotente) e depois
 *              postEntry(sourceType='tax.assessment.provision', sourceId=<id da apuração>) no último dia do trimestre (BRIEF
 *              item 15, "commit 2"); gate de período dentro de cada tx; a provisão é achada pela fonte, não pelo vínculo
 *              teste: taxAssessmentProvision.integration.test.ts › "item 15 (commit 1 — razão): período fechado ⇒ a confirmação fica, provisão pendente, nenhum lançamento"
 *              teste: taxAssessmentProvision.integration.test.ts › "item 15 (substituição): estorna a provisão da substituída e posta a da nova"
 *              teste: taxAssessmentProvision.integration.test.ts › "item 15 (substituição × vínculo perdido): a substituída postada sem provisaoEntryId é estornada — 1 provisão viva por tributo"
 *   commit 2 — subrazão: CAS provisaoEntryId `where null` (BRIEF item 15, "commit 3"), sem tx de razão
 *              teste: taxAssessmentProvision.integration.test.ts › "item 15 (commit 2 — CAS): crash entre o postEntry e o CAS ⇒ pendente; reconcile reaproveita o lançamento (sem 2º)"
 *   reconcile — POST /tax-assessments/:id/provisao completa o que faltar (estorno da substituída, postEntry idempotente por sourceId, CAS)
 *              teste: taxAssessmentProvision.integration.test.ts › "item 16 + ADR §13 item 11: reconcile completa e é idempotente — 2ª chamada sem lançamento novo, mesmo provisaoEntryId"
 *   fora da tx — a confirmação (BRIEF item 14, "commit 1") commita ANTES, em runTransaction próprio; falha da provisão não a desfaz
 *              teste: taxAssessment.integration.test.ts › "23(e): a trava nasce na tx — falha forçada depois de gravar a trava ⇒ nem apuração nem trava"
 *
 * PR-2 (BRIEF itens 12–14, 17, 19): preview, confirmação e leitura. PR-3 (itens 15, 16): provisão + reconcile.
 */
import type { CompanyFiscalProfile, Prisma, TaxAssessment } from 'generated/prisma';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../../lib/errors';
import logger from '../../../lib/logger';
import { LEDGER_STATUSES } from '../models/ledgerStatus';
import {
  MemoriaCalculoSchema,
  PERIODOS_TRIMESTRAIS,
  apurarPresumidoTrimestral,
  apurarRealTrimestral,
  fimDoTrimestre,
  trimestresEmAtividade,
  type MemoriaAnterior,
  type PeriodoTrimestral,
  type ResultadoApuracao,
  type TributoApuracao,
} from '../models/taxAssessmentCalc';
import type {
  TaxAssessmentCalcView,
  TaxAssessmentConfirmInput,
  TaxAssessmentListQuery,
  TaxAssessmentPreviewInput,
  TaxAssessmentPreviewView,
  TaxAssessmentView,
} from '../dtos/TaxAssessmentDto';
import type { ITaxAssessmentRepository } from '../repositories/ITaxAssessmentRepository';
import type { ICompanyFiscalProfileRepository } from '../repositories/ICompanyFiscalProfileRepository';
import type { IFiscalProfileRepository } from '../repositories/IFiscalProfileRepository';
import type { IAccountRepository } from '../repositories/IAccountRepository';
import type { IPostingRepository } from '../repositories/IPostingRepository';
import type { ILalurRepository } from '../repositories/ILalurRepository';
import type { IAccountingPolicy } from '../policies/IAccountingPolicy';
import type { AccountingScope } from '../scope/AccountingScope';
import type { AccountingReportService } from './AccountingReportService';
import type { AuditService } from './AuditService';
import type { PostingService } from './PostingService';
import { formaEfetiva } from './CompanyFiscalProfileService';
import { quarterWindows } from './SpedEcfGenerationService';
import { receitaBrutaPorAtividade } from './receitaBrutaPorAtividade';

export const TAX_ASSESSMENT_CONFIRMED = 'tax.assessment.confirmed';
export const TAX_ASSESSMENT_SUPERSEDED = 'tax.assessment.superseded';
/** `sourceType` da provisão (item 15): chave de idempotência = id da apuração. */
export const TAX_ASSESSMENT_PROVISION_SOURCE_TYPE = 'tax.assessment.provision';

const TRIBUTOS: readonly TributoApuracao[] = ['IRPJ', 'CSLL'];
const idx = (p: string): number => PERIODOS_TRIMESTRAIS.indexOf(p as PeriodoTrimestral);

interface Calculo {
  perfil: CompanyFiscalProfile;
  resultados: Record<TributoApuracao, ResultadoApuracao>;
  contasConfiguradas: boolean;
  avisos: string[];
  /** Ids das memórias confirmadas lidas como "anteriores" (F-TA-3 a) — re-checados dentro da tx da confirmação. */
  anterioresIds: string[];
}

/**
 * F-TA-3 (a) + decisão do dono 04/10 (lacuna L-A, "cadeia obsoleta ⇒ 409"): para apurar `periodo`, cada trimestre
 * anterior em atividade precisa de um CONFIRMED por tributo, e nenhum deles pode estar obsoleto — obsoleto = confirmado
 * ANTES do CONFIRMED do trimestre que o antecede (o anterior foi substituído depois), ou sucessor de um obsoleto.
 * Devolve as listas em ordem; vazias ⇒ a cadeia está sã. Trimestre anterior ao início de atividade não é exigido.
 */
export function verificarCadeia(
  confirmados: Pick<TaxAssessment, 'tributo' | 'periodo' | 'confirmedAt'>[],
  periodo: PeriodoTrimestral,
  ativos: PeriodoTrimestral[],
): { faltantes: string[]; obsoletos: string[] } {
  const faltantes = new Set<string>();
  const obsoletos = new Set<string>();
  const exigidos = PERIODOS_TRIMESTRAIS.filter((p) => idx(p) < idx(periodo) && ativos.includes(p));
  for (const tributo of TRIBUTOS) {
    let anterior: Date | null = null;
    let cadeiaObsoleta = false;
    for (const p of exigidos) {
      const row = confirmados.find((c) => c.tributo === tributo && c.periodo === p);
      if (!row) {
        faltantes.add(p);
        anterior = null;
        continue;
      }
      if (cadeiaObsoleta || (anterior && row.confirmedAt < anterior)) {
        cadeiaObsoleta = true;
        obsoletos.add(p);
      }
      anterior = row.confirmedAt;
    }
  }
  const ordem = (s: Set<string>) => [...s].sort((a, b) => idx(a) - idx(b));
  return { faltantes: ordem(faltantes), obsoletos: ordem(obsoletos) };
}

/** L-C (decisão do dono 04/10): pendente ⇔ CONFIRMED ∧ devido > 0 ∧ sem lançamento de provisão. */
export function provisaoPendente(row: Pick<TaxAssessment, 'status' | 'devidoCents' | 'provisaoEntryId'>): boolean {
  return row.status === 'CONFIRMED' && row.devidoCents > 0n && row.provisaoEntryId === null;
}

function calcView(r: ResultadoApuracao, periodo: string): TaxAssessmentCalcView {
  return {
    tributo: r.tributo,
    periodo,
    modo: r.modo,
    codigoReceita: r.codigoReceita,
    baseCents: r.baseCents.toString(),
    devidoCents: r.devidoCents.toString(),
    deducoesCents: r.deducoesCents.toString(),
    aPagarCents: r.aPagarCents.toString(),
    saldoNegativoCents: r.saldoNegativoCents.toString(),
    tabelaVersao: r.tabelaVersao,
    memoria: r.memoria,
  };
}

export function toTaxAssessmentView(row: TaxAssessment): TaxAssessmentView {
  return {
    id: row.id,
    tributo: row.tributo as TributoApuracao,
    periodo: row.periodo,
    modo: row.modo,
    codigoReceita: row.codigoReceita,
    baseCents: row.baseCents.toString(),
    devidoCents: row.devidoCents.toString(),
    deducoesCents: row.deducoesCents.toString(),
    aPagarCents: row.aPagarCents.toString(),
    saldoNegativoCents: row.saldoNegativoCents.toString(),
    status: row.status as TaxAssessmentView['status'],
    supersedesId: row.supersedesId,
    provisaoPendente: provisaoPendente(row),
    tabelaVersao: row.tabelaVersao,
    memoria: MemoriaCalculoSchema.parse(row.memoria),
    confirmedAt: row.confirmedAt.toISOString(),
  };
}

/**
 * BE-INCR-TAX-ASSESSMENT Fase A (nó X7). Lê o perfil da PJ (X13), as contas da provisão da unidade (F-TA-6 a), o razão
 * (itens 6/7) e o e-Lalur; calcula pelas funções puras do PR-1 e persiste a confirmação. Nunca escreve no perfil além
 * da trava da forma (F-X7-5 a), nem no e-Lalur.
 */
export class TaxAssessmentService {
  constructor(
    private readonly repo: ITaxAssessmentRepository,
    private readonly companyProfileRepo: ICompanyFiscalProfileRepository,
    private readonly fiscalProfileRepo: IFiscalProfileRepository,
    private readonly accountRepo: IAccountRepository,
    private readonly postingRepo: IPostingRepository,
    private readonly lalurRepo: ILalurRepository,
    private readonly reportService: AccountingReportService,
    private readonly auditService: AuditService,
    private readonly policy: IAccountingPolicy,
    private readonly postingService: PostingService,
  ) {}

  /** POST /accounting/tax-assessments/preview (item 13) — calcula IRPJ e CSLL juntos (art. 31 § 7º); não persiste. */
  async preview(scope: AccountingScope, dto: TaxAssessmentPreviewInput): Promise<TaxAssessmentPreviewView> {
    if (!this.policy.canReadTaxAssessment(scope)) throw new ForbiddenError('Você não tem permissão para apurar IRPJ/CSLL.');
    const c = await this.calcular(scope, dto);
    return {
      irpj: calcView(c.resultados.IRPJ, dto.periodo),
      csll: calcView(c.resultados.CSLL, dto.periodo),
      provisaoContasConfiguradas: c.contasConfiguradas,
      avisos: c.avisos,
    };
  }

  /**
   * POST /accounting/tax-assessments (item 14) — commit 1. Recalcula FORA da tx e abre UMA `runTransaction` com todos os
   * gates autoritativos dentro dela (memória authoritative-gate-inside-tx): CAS do a pagar, um só CONFIRMED vivo por
   * (PJ, ano, tributo, período), cadeia de trimestres (F-TA-3 a / L-A), anteriores ainda vivos, regime do ano, trava
   * da forma; marca as substituídas, grava as 2 linhas e audita.
   */
  async confirm(scope: AccountingScope, dto: TaxAssessmentConfirmInput): Promise<TaxAssessmentView[]> {
    if (!this.policy.canManageTaxAssessment(scope)) throw new ForbiddenError('Você não tem permissão para confirmar a apuração de IRPJ/CSLL.');
    const c = await this.calcular(scope, dto);
    const ano = dto.anoCalendario;
    const periodo = dto.periodo as PeriodoTrimestral;
    const supersedesIds = dto.supersedesIds ?? [];

    const created = await this.repo.runTransaction(async (tx) => {
      for (const t of TRIBUTOS) {
        if (dto.expectedAPagarCents[t] !== c.resultados[t].aPagarCents.toString()) {
          throw new ConflictError(
            `${t}: o valor a pagar mudou (esperado ${dto.expectedAPagarCents[t]}, recalculado ${c.resultados[t].aPagarCents}) — refaça o preview.`,
            'TAX_ASSESSMENT_STALE',
          );
        }
      }

      const confirmados = await this.repo.findMany(scope, { anoCalendario: ano, status: 'CONFIRMED' }, tx);
      const vivos = confirmados.filter((r) => r.periodo === periodo);
      for (const id of supersedesIds) {
        if (!vivos.some((v) => v.id === id)) {
          throw new ConflictError(`supersedesIds: '${id}' não é a apuração CONFIRMED vigente de ${periodo}/${ano}.`, 'TAX_ASSESSMENT_SUPERSEDES_INVALID');
        }
      }
      for (const v of vivos) {
        if (!supersedesIds.includes(v.id)) {
          throw new ConflictError(
            `${v.tributo} de ${periodo}/${ano} já está confirmado (${v.id}) — para corrigir, envie supersedesIds com o id.`,
            'TAX_ASSESSMENT_ALREADY_CONFIRMED',
          );
        }
      }

      const ativos = trimestresEmAtividade(ano, c.perfil.inicioAtividadeEm, c.perfil.encerramentoAtividadeEm);
      const cadeia = verificarCadeia(confirmados, periodo, ativos);
      if (cadeia.faltantes.length > 0) {
        throw new ConflictError(`Confirme antes, em ordem: ${cadeia.faltantes.join(', ')} de ${ano} (F-TA-3).`, 'TAX_ASSESSMENT_ORDER');
      }
      if (cadeia.obsoletos.length > 0) {
        throw new ConflictError(
          `Trimestre anterior substituído: reconfirme por substituição, em ordem, ${cadeia.obsoletos.join(', ')} de ${ano} antes de ${periodo} (F-TA-3).`,
          'TAX_ASSESSMENT_CHAIN_STALE',
        );
      }
      const idsAnterioresVivos = confirmados.filter((r) => idx(r.periodo) < idx(periodo)).map((r) => r.id);
      if (idsAnterioresVivos.length !== c.anterioresIds.length || c.anterioresIds.some((id) => !idsAnterioresVivos.includes(id))) {
        throw new ConflictError('Um trimestre anterior mudou durante a confirmação — refaça o preview.', 'TAX_ASSESSMENT_STALE');
      }

      // O cálculo leu o perfil fora da tx: relê dentro dela, senão um PUT/DELETE concorrente passa pelo gate de regime e
      // a trava fica gravada sobre um perfil que não é o que gerou o número (achado 1 do review independente do PR-2).
      const perfilTx = await this.companyProfileRepo.findByYear(scope, ano, tx);
      if (!perfilTx || perfilTx.updatedAt.getTime() !== c.perfil.updatedAt.getTime()) {
        throw new ConflictError(`O perfil fiscal da empresa de ${ano} mudou durante a confirmação — refaça o preview.`, 'TAX_ASSESSMENT_STALE');
      }
      const outroRegime = confirmados.find((r) => r.regime !== c.perfil.regime);
      if (outroRegime) {
        throw new ConflictError(
          `O regime do perfil (${c.perfil.regime}) difere do das apurações já confirmadas em ${ano} (${outroRegime.regime}).`,
          'TAX_ASSESSMENT_REGIME_MISMATCH',
        );
      }

      const now = new Date();
      await this.companyProfileRepo.travarFormaApuracao(scope, ano, now, tx);

      const rows: TaxAssessment[] = [];
      for (const t of TRIBUTOS) {
        const r = c.resultados[t];
        const substituida = vivos.find((v) => v.tributo === t) ?? null;
        if (substituida && !(await this.repo.markSuperseded(scope, substituida.id, tx))) {
          throw new ConflictError(`A apuração ${substituida.id} foi alterada por outra operação — releia e tente de novo.`, 'TAX_ASSESSMENT_STALE');
        }
        const row = await this.repo.create(
          scope,
          {
            unitId: scope.unitId,
            anoCalendario: ano,
            tributo: t,
            regime: c.perfil.regime,
            forma: 'TRIMESTRAL',
            periodo,
            modo: r.modo,
            codigoReceita: r.codigoReceita,
            baseCents: r.baseCents,
            devidoCents: r.devidoCents,
            deducoesCents: r.deducoesCents,
            aPagarCents: r.aPagarCents,
            saldoNegativoCents: r.saldoNegativoCents,
            memoria: r.memoria as unknown as Prisma.InputJsonValue,
            tabelaVersao: r.tabelaVersao,
            supersedesId: substituida?.id ?? null,
            confirmedAt: now,
          },
          tx,
        );
        await this.auditService.append(tx, scope, {
          actorUserId: scope.actorUserId,
          eventType: TAX_ASSESSMENT_CONFIRMED,
          targetType: 'tax_assessment',
          targetId: row.id,
          payload: {
            assessmentId: row.id,
            tributo: t,
            periodo,
            anoCalendario: ano,
            aPagarCents: r.aPagarCents.toString(),
            devidoCents: r.devidoCents.toString(),
            tabelaVersao: r.tabelaVersao,
          },
        });
        if (substituida) {
          await this.auditService.append(tx, scope, {
            actorUserId: scope.actorUserId,
            eventType: TAX_ASSESSMENT_SUPERSEDED,
            targetType: 'tax_assessment',
            targetId: substituida.id,
            payload: { assessmentId: substituida.id, supersededById: row.id, tributo: t, periodo, anoCalendario: ano },
          });
        }
        rows.push(row);
      }
      return rows;
    });

    // Item 15 — commits 2/3 do BRIEF, best-effort DEPOIS do commit 1: falha ⇒ a confirmação fica, pendente, motivo no log.
    const views: TaxAssessmentView[] = [];
    for (const row of created) {
      try {
        views.push(toTaxAssessmentView(await this.provisionar(scope, row)));
      } catch (error) {
        logger.warn('Tax assessment: provisão pendente (a confirmação fica; reconcile em POST /tax-assessments/:id/provisao)', {
          assessmentId: row.id,
          motivo: error instanceof Error ? error.message : String(error),
          error, // stack: um bug de código não vira "pendente" sem rastro (achado 6 do review do PR-3)
        });
        views.push(toTaxAssessmentView((await this.repo.findById(scope, row.id)) ?? row));
      }
    }
    return views;
  }

  /**
   * POST /accounting/tax-assessments/:id/provisao (item 16) — reconcile: completa o que faltar dos commits 2/3 do BRIEF.
   * Idempotente: o estorno e o `postEntry` são idempotentes, e o CAS só vincula se ainda estiver nulo. Erros (período
   * fechado, conta não configurada) sobem ao chamador — aqui não há commit 1 a proteger.
   */
  async reconcileProvisao(scope: AccountingScope, id: string): Promise<TaxAssessmentView> {
    if (!this.policy.canManageTaxAssessment(scope)) throw new ForbiddenError('Você não tem permissão para reconciliar a provisão de IRPJ/CSLL.');
    const row = await this.repo.findById(scope, id);
    if (!row) throw new NotFoundError(`Apuração '${id}' não foi encontrada.`);
    if (row.status !== 'CONFIRMED') {
      // Substituída: a única coisa que pode faltar é o estorno da própria provisão (achado 1 do review do PR-3).
      await this.estornarProvisaoViva({ ...scope, unitId: row.unitId }, row);
      return toTaxAssessmentView(row);
    }
    return toTaxAssessmentView(await this.provisionar(scope, row));
  }

  /**
   * Item 15 (F-X7-4 a). A provisão cai no razão da UNIDADE LIDA (`row.unitId`, F-X7-7 a). Ordem: (1) estorna a provisão
   * viva de TODA a cadeia de substituídas — antes de postar a nova, para nunca haver duas vivas; (2) se pendente (L-C),
   * posta D despesa / C a recolher pelo `devidoCents` no último dia do trimestre, ou reaproveita o lançamento já postado
   * por um commit anterior que perdeu o vínculo; (3) CAS do `provisaoEntryId`.
   *
   * A provisão de uma linha é achada pela FONTE (`sourceType`, `sourceId` = id da linha), não pelo `provisaoEntryId`: o
   * vínculo pode ter se perdido entre o `postEntry` e o CAS (achado 1 do review do PR-3). Nada já feito é refeito, então
   * o reconcile de um trimestre já completo não esbarra no gate de período (achado 4).
   */
  private async provisionar(scope: AccountingScope, row: TaxAssessment): Promise<TaxAssessment> {
    const s: AccountingScope = { ...scope, unitId: row.unitId };
    for (let id = row.supersedesId; id; ) {
      const sub = await this.repo.findById(s, id);
      if (!sub) break;
      await this.estornarProvisaoViva(s, sub);
      id = sub.supersedesId;
    }
    if (!provisaoPendente(row)) return row;

    let entry = await this.postingService.findEntryBySource(s, TAX_ASSESSMENT_PROVISION_SOURCE_TYPE, row.id);
    if (!entry) {
      const fp = await this.fiscalProfileRepo.findByScope(s);
      const ids =
        row.tributo === 'IRPJ'
          ? { despesa: fp?.irpjDespesaAccountId, recolher: fp?.irpjRecolherAccountId }
          : { despesa: fp?.csllDespesaAccountId, recolher: fp?.csllRecolherAccountId };
      const despesa = await this.contaDaProvisao(s, ids.despesa, `despesa de ${row.tributo}`);
      const recolher = await this.contaDaProvisao(s, ids.recolher, `${row.tributo} a recolher`);
      const valor = Number(row.devidoCents);
      entry = await this.postingService.postEntry(s, {
        unitId: s.unitId,
        date: fimDoTrimestre(row.anoCalendario, row.periodo as PeriodoTrimestral),
        description: `Provisão de ${row.tributo} — ${row.periodo}/${row.anoCalendario} (apuração ${row.id})`,
        sourceType: TAX_ASSESSMENT_PROVISION_SOURCE_TYPE,
        sourceId: row.id,
        lines: [
          { accountCode: despesa, debitCents: valor, creditCents: 0 },
          { accountCode: recolher, debitCents: 0, creditCents: valor },
        ],
      });
    }
    await this.repo.setProvisaoEntryId(s, row.id, entry.id); // false ⇒ outra chamada já vinculou; a releitura mostra
    return (await this.repo.findById(s, row.id)) ?? row;
  }

  /** Estorna a provisão da linha, se existir e ainda estiver viva (`Posted`). Já estornada ⇒ nada (sem gate de período). */
  private async estornarProvisaoViva(scope: AccountingScope, row: TaxAssessment): Promise<void> {
    const entry = await this.postingService.findEntryBySource(scope, TAX_ASSESSMENT_PROVISION_SOURCE_TYPE, row.id);
    if (!entry || entry.reversedById || entry.status !== 'Posted') return;
    await this.postingService.reverseEntry(scope, {
      unitId: scope.unitId,
      lancamentoId: entry.id,
      reversalPostingDate: fimDoTrimestre(row.anoCalendario, row.periodo as PeriodoTrimestral),
      reason: `apuração ${row.id} substituída`,
    });
  }

  /** F-TA-7 (a): conta ausente ⇒ erro com o motivo (a confirmação vira pendente; o reconcile devolve 400). */
  private async contaDaProvisao(scope: AccountingScope, id: string | null | undefined, rotulo: string): Promise<string> {
    if (!id) throw new ValidationError(`Conta de ${rotulo} não configurada no perfil fiscal da unidade (F-TA-7).`);
    const account = await this.accountRepo.findById(scope, id);
    if (!account || account.deletedAt) throw new ValidationError(`Conta de ${rotulo} '${id}' não existe neste escopo.`);
    return account.code;
  }

  /** GET /accounting/tax-assessments (item 17) — da PJ, por ano; filtros opcionais de período e status. */
  async list(scope: AccountingScope, q: TaxAssessmentListQuery): Promise<TaxAssessmentView[]> {
    if (!this.policy.canReadTaxAssessment(scope)) throw new ForbiddenError('Você não tem permissão para ler as apurações de IRPJ/CSLL.');
    const rows = await this.repo.findMany(scope, { anoCalendario: q.anoCalendario, periodo: q.periodo, status: q.status });
    return rows.map(toTaxAssessmentView);
  }

  /** GET /accounting/tax-assessments/:id (item 17). */
  async getById(scope: AccountingScope, id: string): Promise<TaxAssessmentView> {
    if (!this.policy.canReadTaxAssessment(scope)) throw new ForbiddenError('Você não tem permissão para ler as apurações de IRPJ/CSLL.');
    const row = await this.repo.findById(scope, id);
    if (!row) throw new NotFoundError(`Apuração '${id}' não foi encontrada.`);
    return toTaxAssessmentView(row);
  }

  // ─── cálculo (preview e confirmação) ─────────────────────────────────────────────────────────────────────────

  private async calcular(scope: AccountingScope, dto: TaxAssessmentPreviewInput): Promise<Calculo> {
    const ano = dto.anoCalendario;
    const periodo = dto.periodo as PeriodoTrimestral;
    const perfil = await this.companyProfileRepo.findByYear(scope, ano);
    if (!perfil) throw new ValidationError(`Perfil fiscal da empresa de ${ano} não cadastrado — cadastre antes de apurar.`);
    if (perfil.regime === 'SIMPLES' || perfil.regime === 'MEI') {
      throw new ValidationError(`Regime ${perfil.regime}: o IRPJ/CSLL vai no DAS — DAS é da onda 3 (ADR D12).`);
    }
    if (formaEfetiva(perfil.regime, perfil.formaApuracaoIrpjCsll) === 'ANUAL') {
      throw new ValidationError('Forma de apuração anual é da Fase B.');
    }

    const w = quarterWindows(ano).find((x) => x.perApur === periodo)!;
    const outras = await this.repo.findOtherUnitsWithMovement(scope, w.from, w.to, LEDGER_STATUSES);
    if (outras.length > 0) {
      throw new ValidationError(
        `Outra(s) unidade(s) da empresa com movimento em ${periodo}/${ano}: ${outras.join(', ')}. A Fase A apura uma unidade só (F-X7-7 a).`,
        { unidades: outras },
      );
    }

    const fp = await this.fiscalProfileRepo.findByScope(scope);
    const despesas = [fp?.irpjDespesaAccountId, fp?.csllDespesaAccountId].filter((x): x is string => !!x);
    const contasConfiguradas = !!(fp?.irpjDespesaAccountId && fp.csllDespesaAccountId && fp.irpjRecolherAccountId && fp.csllRecolherAccountId);

    const confirmados = await this.repo.findMany(scope, { anoCalendario: ano, status: 'CONFIRMED' });
    const anterioresRows = confirmados.filter((r) => idx(r.periodo) < idx(periodo));
    const anteriores = (t: TributoApuracao): MemoriaAnterior[] =>
      anterioresRows
        .filter((r) => r.tributo === t)
        .map((r) => ({ periodo: r.periodo as PeriodoTrimestral, memoria: MemoriaCalculoSchema.parse(r.memoria) }));

    const resultados = {} as Record<TributoApuracao, ResultadoApuracao>;
    if (perfil.regime === 'PRESUMIDO') {
      const receita = await receitaBrutaPorAtividade({ accountRepo: this.accountRepo, postingRepo: this.postingRepo }, scope, w.from, w.to);
      for (const t of TRIBUTOS) {
        resultados[t] = apurarPresumidoTrimestral({
          ano,
          periodo,
          tributo: t,
          receitaServicoCents: BigInt(receita.servicoCents),
          receitaRevendaCents: BigInt(receita.revendaCents),
          perfil,
          anteriores: anteriores(t),
          deducoes: dto.deducoes,
        });
      }
    } else {
      const resultado = await this.reportService.resultadoAntesIrpjCsll(scope, w.from, w.to, despesas);
      const entries = await this.lalurRepo.findManyEntries(scope, { year: ano, quarter: periodo, includeArchived: false });
      const parteBFechada = (await this.lalurRepo.findClosing(scope, ano, periodo)) !== null;
      for (const t of TRIBUTOS) {
        const livro = t === 'IRPJ' ? 'lalur' : 'lacs';
        resultados[t] = apurarRealTrimestral({
          ano,
          periodo,
          tributo: t,
          resultadoAntesCents: BigInt(resultado),
          contasProvisaoConfiguradas: despesas.length === 2,
          linhasParteA: entries.filter((e) => e.livro === livro).map((e) => ({ codigo: e.codigo, valorCents: e.valorCents })),
          parteBFechada,
          perfil,
          deducoes: dto.deducoes,
        });
      }
    }

    const avisos: string[] = [];
    if (!contasConfiguradas) {
      avisos.push(
        'Contas da provisão (despesa e a recolher de IRPJ/CSLL) não configuradas no perfil fiscal da unidade: a confirmação fica com a provisão pendente até configurar e reconciliar (F-TA-7).',
      );
    }
    const cadeia = verificarCadeia(confirmados, periodo, trimestresEmAtividade(ano, perfil.inicioAtividadeEm, perfil.encerramentoAtividadeEm));
    if (cadeia.faltantes.length > 0) avisos.push(`Trimestre(s) anterior(es) sem confirmação: ${cadeia.faltantes.join(', ')} — a confirmação será recusada (F-TA-3).`);
    if (cadeia.obsoletos.length > 0) avisos.push(`Trimestre(s) anterior(es) a reconfirmar por substituição: ${cadeia.obsoletos.join(', ')} (F-TA-3).`);

    return { perfil, resultados, contasConfiguradas, avisos, anterioresIds: anterioresRows.map((r) => r.id) };
  }
}
