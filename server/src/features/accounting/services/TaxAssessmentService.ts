/**
 * TaxAssessmentService — apuração trimestral de IRPJ/CSLL (nó X7, Fase A). FIRST-CLASS PRISMA.
 *
 * atomicUntil: postEntry
 *   commit 1 — razão: reverseEntry da provisão viva de cada linha SUPERSEDED do mesmo (PJ, ano, tributo, período) —
 *              substituídas e posteriores da cascata, com ou sem `supersedesId` apontando para elas;
 *              tx própria, idempotente) e depois postEntry(sourceType='tax.assessment.provision', sourceId=<id da
 *              apuração>) no último dia do período — trimestre, mês A0m ou 31/12 no A00 (BRIEF item 15, "commit 2"; Fase B
 *              item 16) —; gate de período dentro de cada tx; a provisão é achada pela FONTE, não pelo vínculo. Valor =
 *              `valorProvisao` (devido + diferença postergada; no A00 a diferença do ajuste, com sinal: < 0 ⇒ D saldo
 *              negativo a compensar / C despesa)
 *              teste: taxAssessmentProvision.integration.test.ts › "item 15 (commit 1 — razão): período fechado ⇒ a confirmação fica, provisão pendente, nenhum lançamento"
 *              teste: taxAssessmentProvision.integration.test.ts › "item 15 (substituição): estorna a provisão da substituída e a dos posteriores da cascata, e posta a da nova"
 *              teste: taxAssessmentProvision.integration.test.ts › "item 15 (substituição × vínculo perdido): a substituída postada sem provisaoEntryId é estornada — 1 provisão viva por tributo"
 *              teste: taxAssessmentAnual.integration.test.ts › "26 (m): A00 abaixo do provisionado ⇒ D saldo negativo a compensar / C despesa em 31/12, e o LAIR do item 6 não muda"
 *              X8 PR-3 (BRIEF X8 item 17): linhas PIS/COFINS `M01..M12` — fim do mês; D despesa / C a recolher = débito e,
 *              no não cumulativo, + D a recuperar / C redutora = outros créditos do mês e + D a recolher / C a recuperar =
 *              crédito consumido (`consumoPisCofins`); nos 2 regimes, + D retido a compensar / C a conciliar = retenções e
 *              + D a recolher / C retido = parte abatida; chamado pelo `PisCofinsAssessmentService` via `provisionarAposConfirmacao`
 *              teste: pisCofinsProvision.integration.test.ts › "retenções (dono 06/10): D retido a compensar / C a conciliar com clientes + baixa contra o a recolher — 10 pernas no Real; excedente fica no ativo no Presumido; a recolher = DARF"
 *              teste: pisCofinsProvision.integration.test.ts › "item 17 (não cumulativo): + D a recolher / C PIS/COFINS a recuperar = crédito da NF-e aproveitado; saldo credor anterior consumido também é baixado"
 *              teste: pisCofinsProvision.integration.test.ts › "item 17 / L-5: outros créditos entram no a recuperar; o mês seguinte consome o saldo que os inclui — a recuperar nunca credor, a recolher = DARF"
 *              teste: pisCofinsProvision.integration.test.ts › "item 17 (substituição): estorna a provisão da substituída e posta a da nova — 1 provisão viva por tributo; período fechado ⇒ confirmação fica, pendente"
 *   commit 2 — subrazão: CAS provisaoEntryId `where null` (BRIEF item 15, "commit 3"), sem tx de razão
 *              teste: taxAssessmentProvision.integration.test.ts › "item 15 (commit 2 — CAS): crash entre o postEntry e o CAS ⇒ pendente; reconcile reaproveita o lançamento (sem 2º)"
 *              teste: pisCofinsProvision.integration.test.ts › "item 17 (commit 2 — CAS): crash entre o postEntry e o CAS ⇒ pendente; reconcile reaproveita o lançamento (sem 2º)"
 *   reconcile — POST /tax-assessments/:id/provisao completa o que faltar; nada já feito é refeito (sem gate de período)
 *              teste: taxAssessmentProvision.integration.test.ts › "item 16 + ADR §13 item 11: reconcile completa e é idempotente — 2ª chamada sem lançamento novo, mesmo provisaoEntryId"
 *              teste: pisCofinsProvision.integration.test.ts › "itens 18 + 19 (D4 + D6 do PR-2): mês confirmado com débito > 0 e provisão pendente bloqueia o encerramento; o reconcile (2×, idempotente) provisiona e o encerramento passa"
 *   fora da tx — a confirmação (BRIEF item 14, "commit 1") commita ANTES, em runTransaction próprio; falha da provisão não a desfaz
 *              teste: taxAssessmentProvision.integration.test.ts › "item 15 (commit 1 — razão): período fechado ⇒ a confirmação fica, provisão pendente, nenhum lançamento"
 *              teste: taxAssessmentProvision.integration.test.ts › "item 15 (cascata × estorno falho): reconfirmar o posterior estorna a provisão órfã antes de postar — nunca 2 vivas"
 */
import type { LegalParameterService } from '../../legalParameters/services/LegalParameterService';
import { tabelaApuracaoDe, type TabelaApuracao } from '../models/taxAssessmentParams';
import { parametrosUsados, type ParametrosUsados } from '../../legalParameters/models/legalParameter';
import { janelaDoPeriodo } from '../models/janelaApuracao';
import type { CompanyFiscalProfile, FiscalProfile, Prisma, TaxAssessment } from 'generated/prisma';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../../lib/errors';
import logger from '../../../lib/logger';
import type { AccountingScope } from '../../platform/public/accountingScope.types';
import type { IAccountingPolicy } from '../policies/IAccountingPolicy';
import type { ITaxAssessmentRepository } from '../repositories/ITaxAssessmentRepository';
import type { ICompanyFiscalProfileRepository } from '../repositories/ICompanyFiscalProfileRepository';
import type { IFiscalProfileRepository } from '../repositories/IFiscalProfileRepository';
import type { IAccountRepository } from '../repositories/IAccountRepository';
import type { IPostingRepository } from '../repositories/IPostingRepository';
import type { ILalurRepository } from '../paises/br/repositories/ILalurRepository';
import type { IAccountingPeriodRepository } from '../repositories/IAccountingPeriodRepository';
import type { AuditService } from '../../platform/public/audit';
import type { PostingService } from './PostingService';
import type { AccountingReportService } from './AccountingReportService';
import type { TaxAssessmentConfirmInput, TaxAssessmentListQuery, TaxAssessmentPreviewInput } from '../dtos/TaxAssessmentDto';
import { formaEfetiva } from './CompanyFiscalProfileService';
import { receitaBrutaPorAtividade, REVENDA_ACCOUNT_CODE, SERVICO_ACCOUNT_CODE, type ReceitaPorAtividade } from './receitaBrutaPorAtividade';
import { RECEITA_NAO_USO_CODE } from '../fixtures/ChartOfAccountsFixture';
import { CLOSING_SOURCE_TYPE } from '../models/closing';
import { montarRastreio, validarRastreio, type ContextoRastreio, type MovimentoConta, type RastreioApuracao } from '../models/taxAssessmentRastreio';
import { repartirReceitaHospitalar, type ChecklistHospitalarEmpresa } from '../models/presuncaoHospitalar';
import type { IReceitaFiscalRepository } from '../repositories/IReceitaFiscalRepository';
import type { IServiceFiscalProfileRepository } from '../repositories/IServiceFiscalProfileRepository';
import { quarterWindows } from './SpedEcfGenerationService';
import { LEDGER_STATUSES } from '../models/ledgerStatus';
import {
  MemoriaCalculoSchema,
  PERIODOS_TRIMESTRAIS,
  apurarPresumidoTrimestral,
  apurarRealTrimestral,
  fimDoTrimestre,
  maxZero,
  trimestresEmAtividade,
  valorLinha,
  type MemoriaAnterior,
  type MemoriaLinha,
  type PeriodoTrimestral,
  type TributoApuracao,
} from '../models/taxAssessmentCalc';
import {
  PROVISAO_AJUSTE_ANUAL,
  apurarAjusteAnual,
  apurarBalancete,
  apurarEstimativaReceitaBruta,
  fimDoMes,
  mesesEmAtividade,
  type MesConfirmado,
  type ModoMensal,
  type ReceitaMes,
  type ResultadoApuracaoAnual,
} from '../models/taxAssessmentCalcAnual';
import { monthBounds } from '../../platform/public/dates';
import { daApuracaoComLancamento, describeApuracoes, supersedesNaoCasa } from '../models/rotulosMensagem';
import { isLalurMes, periodoBounds, type LalurMes } from '../paises/br/models/Lalur.model';
import type { TributoPisCofins } from '../models/pisCofinsParams';
import { isPeriodoPisCofins } from '../models/pisCofinsCalc';
import { consumoPisCofins, provisaoPendente, retidoDaProvisao, valorProvisao } from '../models/taxAssessmentProvisao';
import { brl, type TetoPresumidoResultado } from '../models/presumidoTeto';
import type { PresumidoTetoService } from './PresumidoTetoService';
import { compararRetencoes, somarInformado } from '../models/retencoesSugeridas';
import { competenciasDaJanela } from '../models/taxOptimizationReport';
import type { ITaxWithholdingRepository } from '../repositories/ITaxWithholdingRepository';

// Reexport: a casa destas funções puras é `models/taxAssessmentProvisao` (Onda 1.2); importadores antigos seguem válidos.
export {
  consumoPisCofins,
  creditoNfeAproveitado,
  provisaoPendente,
  saldoAnteriorAproveitado,
  valorProvisao,
  type ConsumoPisCofins,
} from '../models/taxAssessmentProvisao';

export const TAX_ASSESSMENT_CONFIRMED = 'tax.assessment.confirmed';
/** `sourceType` da provisão (item 15): chave de idempotência = id da apuração. */
export const TAX_ASSESSMENT_PROVISION_SOURCE_TYPE = 'tax.assessment.provision';

type LinhaLancamento = { accountCode: string; debitCents: number; creditCents: number };

/**
 * Ordem dos períodos no ano (F-TA-3 a; Fase B item 13): `T01..T04` ou `A01..A12` e, por último, o `A00` — o ajuste
 * depende de todos os meses, e substituir um mês derruba também o `A00` (cascata).
 */
const ordem = (p: string): number => (p === 'A00' ? 13 : isLalurMes(p) ? Number(p.slice(1)) : PERIODOS_TRIMESTRAIS.indexOf(p as PeriodoTrimestral));

/**
 * Data da provisão e do estorno (itens 15/16): fim do trimestre, do mês `A0m`, ou 31/12 no `A00`. X8 PR-3 (BRIEF X8 item
 * 17): `M01..M12` de PIS/Cofins ⇒ último dia do mês.
 */
export function fimDoPeriodo(ano: number, periodo: string): string {
  if (periodo === 'A00') return `${ano}-12-31`;
  if (isLalurMes(periodo) || isPeriodoPisCofins(periodo)) return fimDoMes(ano, Number(periodo.slice(1)));
  return fimDoTrimestre(ano, periodo as PeriodoTrimestral);
}

/** Item 15 (F-TB-4 b): mês fechado = `SOFT_CLOSED` ou `HARD_CLOSED`; não semeado conta como aberto (`monthsCovered`). */
const FECHADO = new Set(['SOFT_CLOSED', 'HARD_CLOSED']);
export const TAX_ASSESSMENT_SUPERSEDED = 'tax.assessment.superseded';

const TRIBUTOS: readonly TributoApuracao[] = ['IRPJ', 'CSLL'];
/**
 * X8 PR-2 (BRIEF X8 item 12, F-X8-2 a): a tabela `tax_assessments` guarda também PIS/COFINS (`M01..M12`). Os gates e
 * cálculos de IRPJ/CSLL leem só as próprias linhas — uma linha de PIS confirmada em paralelo não pode virar
 * "anterior mudou" (409 espúrio) nem entrar na checagem de regime.
 */
const doIrpjCsll = (r: TaxAssessment): boolean => (TRIBUTOS as readonly string[]).includes(r.tributo);
/** RETENCOES-FONTE item 29: Σ das linhas `DEDUCAO_n` de IRRF/CSLL_RETIDA da memória confirmada (o tipo abre a descrição — `somarDeducoes`). */
const retidoDeduzido = (r: TaxAssessment): bigint =>
  MemoriaCalculoSchema.parse(r.memoria)
    .filter((l) => /^DEDUCAO_\d+$/.test(l.codigo) && /^(IRRF|CSLL_RETIDA)\b/.test(l.descricao))
    .reduce((s, l) => s + BigInt(l.valorCents), 0n);

export interface TaxAssessmentView {
  id: string;
  /** X8 PR-2: a leitura serve também PIS/COFINS (BRIEF X8 item 16). */
  tributo: TributoApuracao | TributoPisCofins;
  periodo: string;
  modo: string;
  codigoReceita: string;
  baseCents: string;
  devidoCents: string;
  deducoesCents: string;
  aPagarCents: string;
  saldoNegativoCents: string;
  /** Fase B item 17 (F-TB-5 b): só no IRPJ do mês do excesso do 16%. */
  diferencaPostergadaCents: string;
  status: 'CONFIRMED' | 'SUPERSEDED';
  supersedesId: string | null;
  provisaoPendente: boolean;
  tabelaVersao: string;
  /** BE-INCR-LEGAL-PARAMS PR-4 (item 7): sha256 das linhas de lei do período; null nas anteriores ao PR-4. */
  parametrosSha256: string | null;
  /** PR-4 (item 10): aviso da mudança de parâmetro legal ("reconfirme" / "valor mudou depois do pagamento"). */
  avisoParametroLegal: string | null;
  /** O que a pessoa informou ao confirmar (AGENDA-FISCAL PR-5): a tela refaz o período a partir daqui, sem perder as deduções. */
  entradaInformada: Record<string, unknown> | null;
  memoria: MemoriaLinha[];
  confirmedAt: string;
}

export type TaxAssessmentPreviewLinha = Omit<TaxAssessmentView, 'id' | 'status' | 'supersedesId' | 'provisaoPendente' | 'confirmedAt' | 'parametrosSha256' | 'avisoParametroLegal' | 'entradaInformada'>;

/**
 * RETENCOES-FONTE item 29: o que os clientes retiveram no período lido, menos o que os meses confirmados já deduziram (só no
 * balancete e no ajuste anual). `retentor` não vem: o recebimento não o guarda e o usuário escolhe ao informar.
 */
export interface RetencaoSugeridaX7 {
  tributo: TributoApuracao;
  tipo: 'IRRF' | 'CSLL_RETIDA';
  valorCents: string;
  jaDeduzidoCents: string;
  /** Todas as retenções do período lido, inclusive as que os meses já deduziram. */
  ids: string[];
}

export interface TaxAssessmentPreviewView {
  irpj: TaxAssessmentPreviewLinha;
  csll: TaxAssessmentPreviewLinha;
  provisaoContasConfiguradas: boolean;
  avisos: string[];
  /** Só quando nenhuma retenção foi informada; é sugestão, não entra no cálculo nem se grava sozinha. */
  retencoesSugeridas: RetencaoSugeridaX7[];
}

/** Confirmação: as 2 linhas gravadas + os períodos posteriores que a cascata marcou SUPERSEDED (a reconfirmar). */
export interface TaxAssessmentConfirmView {
  irpj: TaxAssessmentView;
  csll: TaxAssessmentView;
  reconfirmar: string[];
}

interface Calculo {
  perfil: CompanyFiscalProfile;
  forma: string;
  irpj: ResultadoApuracaoAnual;
  csll: ResultadoApuracaoAnual;
  provisaoContasConfiguradas: boolean;
  avisos: string[];
  /** Ids das memórias CONFIRMED anteriores que o cálculo leu (F-TA-3 a) — re-checados dentro da tx. */
  anterioresIds: string[];
  /** BE-INCR-LEGAL-PARAMS PR-4 (item 7): as linhas de lei do período que o cálculo recebeu. */
  parametros: ParametrosUsados;
  /** PRESUMIDO-TETO-78MI item 9c: receita de Y−1 acima do teto ⇒ a confirmação recusa (null fora do Presumido). */
  tetoExcedido: TetoPresumidoResultado | null;
  /** EMENDA RASTREIO (item 2, F-RT-1 a): janela lida e as contas de cada linha `RAZAO` — da mesma leitura do cálculo. */
  razao: ContextoRastreio['razao'];
  /** EMENDA RASTREIO (item 4): as confirmadas anteriores que o cálculo leu, para a origem das linhas `MEMORIA_ANTERIOR`. */
  anteriores: { id: string; periodo: string; tributo: string; retidoDeduzidoCents: bigint }[];
}

/** Item 2: a linha da memória de cada conta de presunção (`receitaBrutaPorAtividade` lê só 3.1, 3.3 e 3.4). */
const LINHA_DA_CONTA_DE_RECEITA: Record<string, string> = {
  [SERVICO_ACCOUNT_CODE]: 'RECEITA_SERVICO',
  [REVENDA_ACCOUNT_CODE]: 'RECEITA_REVENDA',
  [RECEITA_NAO_USO_CODE]: 'RECEITA_NAO_USO',
};
const contasDaReceita = (rec: Pick<ReceitaPorAtividade, 'contas'>): Record<string, MovimentoConta[]> => {
  const out: Record<string, MovimentoConta[]> = {};
  for (const c of rec.contas) {
    const codigo = LINHA_DA_CONTA_DE_RECEITA[c.code];
    if (codigo) (out[codigo] ??= []).push({ accountId: c.accountId, accountCode: c.code, accountName: c.name, movimentoCents: BigInt(c.netCents) });
  }
  return out;
};
const contasDoResultado = (contas: { accountId: string; code: string; name: string; cents: number }[]): MovimentoConta[] =>
  contas.map((c) => ({ accountId: c.accountId, accountCode: c.code, accountName: c.name, movimentoCents: BigInt(c.cents) }));
const dia = (d: Date): string => d.toISOString().slice(0, 10); // janelas UTC: o dia date-only é o prefixo ISO

/**
 * PR-4 (item 10; dono 07/10 "Gravar a entrada") — o que o usuário informou na confirmação do X7, sem o que é do pedido
 * (unidade, CAS, substituídas). O job de recálculo reconfirma com isto.
 */
export type EntradaInformadaX7 = Pick<TaxAssessmentConfirmInput, 'deducoes' | 'modoMensal' | 'estimativasPagas'>;
const entradaX7 = (i: TaxAssessmentPreviewInput): EntradaInformadaX7 => ({
  deducoes: i.deducoes,
  ...(i.modoMensal !== undefined ? { modoMensal: i.modoMensal } : {}),
  ...(i.estimativasPagas !== undefined ? { estimativasPagas: i.estimativasPagas } : {}),
});

/** PR-4 — o resultado de um recálculo, para o job comparar com a linha confirmada. */
export interface RecalculoView {
  linhas: Record<string, Pick<TaxAssessment, 'baseCents' | 'devidoCents' | 'aPagarCents' | 'saldoNegativoCents' | 'diferencaPostergadaCents'>>;
  parametros: ParametrosUsados;
}

/** CICLO-FISCAL PR-1 — o que a rotina do calendário guarda além da prévia da tela. */
export type PreviaDoSistemaX7 = TaxAssessmentPreviewView & { parametrosSha256: string; tetoExcedido: boolean };

/**
 * BE-INCR-TAX-ASSESSMENT Fase A PR-2 (nó X7; BRIEF itens 12–14, 17, 19) — prévia, confirmação (commit 1) e leitura
 * da apuração trimestral de IRPJ/CSLL. A aritmética é das funções puras do PR-1 (`taxAssessmentCalc`); aqui só se lê
 * perfil, razão, e-Lalur e memórias confirmadas, e se grava.
 *
 * PR-3 (itens 15, 16): depois do commit 1, a provisão no razão em best-effort (ver o cabeçalho `atomicUntil`) e o
 * reconcile. O encerramento × provisão pendente (item 18) mora no `ExerciseClosingService`.
 *
 * Confirmação (item 14): recalcula FORA da tx e abre UMA `runTransaction` com todos os gates autoritativos dentro
 * (memória `authoritative-gate-inside-tx`): perfil igual ao lido no cálculo, memórias anteriores iguais, CAS do a
 * pagar, ordem dos trimestres (F-TA-3 a), um só CONFIRMED por (PJ, ano, tributo, período), regime igual ao das
 * confirmações do ano, trava da forma (F-X7-5 a) e a cascata da substituição.
 *
 * Cascata (decisão do dono, 04/10, lacuna do F-TA-3 "força reconfirmar os seguintes"): substituir Tq marca
 * SUPERSEDED também as linhas CONFIRMED dos trimestres posteriores, sem substituta, e devolve a lista em
 * `reconfirmar`; a ordem do F-TA-3 obriga reconfirmá-los em sequência. Com 409 puro não haveria saída.
 *
 * Fase B PR-3 (BRIEF B itens 5, 6, 11, 13–17): os mesmos endpoints aceitam `A00..A12` na forma `ANUAL` — estimativa
 * por receita bruta ou balancete de suspensão/redução no mês (`modoMensal`), ajuste anual no `A00`. A cascata vale
 * para os meses (decisão do dono 05/10, [[D-2026-10-05-X7-FASE-B-PR3-LACUNAS]] 2, contra o 409 da letra do item 13):
 * substituir `A0k` derruba `A0(k+1)..A12` e o `A00`. O balancete exige os meses anteriores em atividade fechados,
 * dentro da tx (item 15, F-TB-4 b).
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
    private readonly policy: IAccountingPolicy,
    private readonly auditService: AuditService,
    private readonly postingService: PostingService,
    /** Fase B item 15 (F-TB-4 b): status dos meses anteriores ao balancete, lido dentro da tx da confirmação. */
    private readonly periodRepo: Pick<IAccountingPeriodRepository, 'findByYearMonth'>,
    /** BE-INCR-LEGAL-PARAMS PR-1 (F-LP-4 a): a fotografia dos coeficientes de lei que as funções puras recebem. */
    private readonly legalParams: Pick<LegalParameterService, 'fotografia'>,
    /** PRESUMIDO-TETO-78MI itens 8–9 (F-PT-1 c): o teto de R$ 78 mi na prévia (aviso) e na confirmação (400) do Presumido. */
    private readonly presumidoTeto: Pick<PresumidoTetoService, 'avaliar'>,
    /**
     * EFICIENCIA-FISCAL PR-5 (item 26; dono, 28/10, lacuna 1): a subrazão por serviço e o perfil fiscal de cada serviço —
     * a parte hospitalar (8 %/12 %) da receita de serviço (Lei 9.249/1995 art. 15 § 2º). Só leitura.
     */
    private readonly receitaFiscalRepo: Pick<IReceitaFiscalRepository, 'findServicosEntreDias'>,
    private readonly serviceFiscalRepo: Pick<IServiceFiscalProfileRepository, 'findManyByServiceRefs'>,
    /** RETENCOES-FONTE item 29: as retenções sofridas de cada mês, só leitura. */
    private readonly retencoesRepo: Pick<ITaxWithholdingRepository, 'findSufferedByCompetencia'>,
  ) {}

  /**
   * EFICIENCIA-FISCAL PR-5 (item 26): Σ da receita dos serviços HOSPITALAR na data (`repartirReceitaHospitalar`) na janela;
   * os avisos `HOSPITALAR_REQUISITO_AUSENTE` vão para a prévia. O teto na 3.1 é da função pura do cálculo.
   */
  private async receitaHospitalar(scope: AccountingScope, empresa: ChecklistHospitalarEmpresa, de: Date, ate: Date, avisos: string[]): Promise<bigint> {
    // Janelas UTC (`to` às 23:59:59.999Z): o dia date-only é o prefixo ISO.
    const linhas = await this.receitaFiscalRepo.findServicosEntreDias(scope, de.toISOString().slice(0, 10), ate.toISOString().slice(0, 10));
    const refs = [...new Set(linhas.map((l) => l.serviceRef).filter((r): r is string => r !== null))];
    if (refs.length === 0) return 0n;
    const perfis = await this.serviceFiscalRepo.findManyByServiceRefs(scope, refs);
    const r = repartirReceitaHospitalar(linhas, perfis, empresa);
    for (const a of r.avisos) if (!avisos.includes(a)) avisos.push(a);
    return r.hospitalarCents;
  }

  /** Item 13 — calcula IRPJ e CSLL juntos (BRIEF item 13, art. 31 § 7º) e não persiste. */
  async preview(scope: AccountingScope, input: TaxAssessmentPreviewInput): Promise<TaxAssessmentPreviewView> {
    this.assertRead(scope);
    return this.montarPrevia(scope, input, await this.calcular(scope, input));
  }

  /** CICLO-FISCAL PR-1 (item 8) — a mesma prévia, SEM a policy de usuário (autor PLATFORM). Só o adaptador do ciclo chama. */
  async previewPeloSistema(scope: AccountingScope, input: TaxAssessmentPreviewInput): Promise<PreviaDoSistemaX7> {
    const c = await this.calcular(scope, input);
    return { ...(await this.montarPrevia(scope, input, c)), parametrosSha256: c.parametros.sha256, tetoExcedido: c.tetoExcedido !== null };
  }

  private async montarPrevia(scope: AccountingScope, input: TaxAssessmentPreviewInput, c: Calculo): Promise<TaxAssessmentPreviewView> {
    const retencoes = await this.compararSofridas(scope, input, c);
    return {
      irpj: toPreviewLinha(c.irpj, input.periodo),
      csll: toPreviewLinha(c.csll, input.periodo),
      provisaoContasConfiguradas: c.provisaoContasConfiguradas,
      avisos: [...c.avisos, ...retencoes.avisos],
      retencoesSugeridas: retencoes.sugeridas,
    };
  }

  /**
   * RETENCOES-FONTE item 29 (F-RET-8 a) — trimestre: os 3 meses; receita bruta: só o mês (BRIEF B item 7); balancete e A00: o
   * período em curso menos o já deduzido nos meses confirmados (BRIEF B itens 8 e 10; IN RFB 1.700/2017 art. 47 § 5º II e III).
   */
  private async compararSofridas(scope: AccountingScope, input: TaxAssessmentPreviewInput, c: Calculo): Promise<{ sugeridas: RetencaoSugeridaX7[]; avisos: string[] }> {
    const gravadas = (
      await Promise.all(competenciasDaJanela({ periodStart: c.razao.from, periodEnd: c.razao.to }).map((m) => this.retencoesRepo.findSufferedByCompetencia(scope, m)))
    ).flat();
    const acumulado = input.periodo === 'A00' || input.modoMensal === 'BALANCETE';
    const deduzido = (t: TributoApuracao) => (acumulado ? c.anteriores.filter((a) => a.tributo === t).reduce((s, a) => s + a.retidoDeduzidoCents, 0n) : 0n);
    const jaDeduzido = new Map([['IRRF', deduzido('IRPJ')], ['CSLL', deduzido('CSLL')]] as const);
    // `OUTRA` não é retenção na fonte de cliente: não conta como informada.
    const informadas = input.deducoes.filter((d) => d.tipo !== 'OUTRA').map((d) => ({ tributo: d.tipo === 'IRRF' ? ('IRRF' as const) : ('CSLL' as const), valorCents: d.valorCents }));
    const r = compararRetencoes({ tributos: ['IRRF', 'CSLL'] as const, informado: somarInformado(informadas), gravadas, jaDeduzido, periodo: `${input.periodo}/${input.anoCalendario}` });
    return {
      sugeridas: r.sugeridas.map((x) => ({
        ...(x.tributo === 'IRRF' ? { tributo: 'IRPJ' as const, tipo: 'IRRF' as const } : { tributo: 'CSLL' as const, tipo: 'CSLL_RETIDA' as const }),
        valorCents: x.valorCents.toString(),
        jaDeduzidoCents: (jaDeduzido.get(x.tributo) ?? 0n).toString(),
        ids: x.ids,
      })),
      avisos: r.avisos,
    };
  }

  /** Item 14 — confirmação, commit 1. */
  async confirm(scope: AccountingScope, input: TaxAssessmentConfirmInput): Promise<TaxAssessmentConfirmView> {
    this.assertManage(scope);
    return this.confirmar(scope, input, null);
  }

  /**
   * BE-INCR-LEGAL-PARAMS PR-4 (item 10; dono 07/10 "Ator PLATFORM") — o recálculo do job, SEM a policy de usuário: o
   * autor é a plataforma (`scope.actorUserId = 'PLATFORM'`). Só o `TaxAssessmentRecalcService` chama.
   */
  async recalcularPeloSistema(scope: AccountingScope, input: TaxAssessmentPreviewInput): Promise<RecalculoView> {
    const c = await this.calcular(scope, input);
    return { linhas: { IRPJ: c.irpj, CSLL: c.csll }, parametros: c.parametros };
  }

  /** PR-4 (item 10) — a confirmação do job: mesma cascata, mesmos gates na tx, autor PLATFORM, aviso opcional na linha. */
  async confirmarPeloSistema(scope: AccountingScope, input: TaxAssessmentConfirmInput, aviso: string | null): Promise<TaxAssessmentConfirmView> {
    return this.confirmar(scope, input, aviso);
  }

  private async confirmar(scope: AccountingScope, input: TaxAssessmentConfirmInput, aviso: string | null): Promise<TaxAssessmentConfirmView> {
    const c = await this.calcular(scope, input);
    // PRESUMIDO-TETO-78MI item 9c (F-PT-1 c): a confirmação é o efeito irreversível (provisão e DARF com código do Presumido)
    // — receita de Y−1 acima do teto ⇒ 400, fora da tx, como a receita do período. O campo declarado no perfil já é coberto
    // pelo gate "perfil igual ao lido" dentro da tx (item 9d). Vale também para o job (`confirmarPeloSistema`).
    if (c.tetoExcedido) {
      const t = c.tetoExcedido;
      throw new ValidationError(
        `PRESUMIDO_TETO_EXCEDIDO: receita total de ${input.anoCalendario - 1} (${brl(t.receitaUsadaCents!)}) acima do teto do Lucro Presumido (${brl(t.limiteCents!)}) — a empresa está obrigada ao Lucro Real em ${input.anoCalendario} (Lei 9.718/1998 art. 14 I); a apuração do Presumido não se confirma.`,
        { receitaUsadaCents: t.receitaUsadaCents!.toString(), limiteCents: t.limiteCents!.toString(), fonte: t.fonte },
        'PRESUMIDO_TETO_EXCEDIDO',
      );
    }
    const { anoCalendario: ano, periodo } = input;
    const owner = scope.ownerUserId;
    const rastreio = await this.rastreioDaConfirmacao(scope, ano, c);

    const r = await this.repo.runTransaction(async (tx) => {
      const perfilTx = await this.companyProfileRepo.findByYear(scope, ano, tx);
      if (!perfilTx || perfilTx.updatedAt.getTime() !== c.perfil.updatedAt.getTime()) {
        throw new ConflictError(`o perfil fiscal da empresa de ${ano} mudou durante a confirmação — refaça a prévia.`, 'TAX_ASSESSMENT_STALE');
      }
      const confirmados = (await this.repo.findConfirmedByYear(owner, ano, tx)).filter(doIrpjCsll);
      const anteriores = confirmados.filter((r) => ordem(r.periodo) < ordem(periodo));
      if (!mesmoConjunto(anteriores.map((r) => r.id), c.anterioresIds)) {
        throw new ConflictError(`as apurações confirmadas anteriores a ${periodo}/${ano} mudaram — refaça a prévia.`, 'TAX_ASSESSMENT_STALE');
      }

      // CAS do a pagar (item 14).
      for (const t of TRIBUTOS) {
        const r = t === 'IRPJ' ? c.irpj : c.csll;
        if (input.expectedAPagarCents[t] !== r.aPagarCents.toString()) {
          throw new ConflictError(
            `${t}: a pagar recalculado (${r.aPagarCents} centavos) difere do esperado (${input.expectedAPagarCents[t]}) — refaça a prévia.`,
            'TAX_ASSESSMENT_CAS',
          );
        }
      }

      // Ordem (F-TA-3 a; Fase B item 13): Tq exige T(q−1) e A0m exige A0(m−1) CONFIRMED nos 2 tributos, salvo o 1º
      // período ou o anterior fora da atividade. O A00 exige todos os meses — a função pura do ajuste recusa (item 10).
      const q = ordem(periodo);
      const anterior = periodoAnterior(periodo);
      if (anterior) {
        const emAtividade = isLalurMes(periodo)
          ? mesesEmAtividade(ano, perfilTx.inicioAtividadeEm, perfilTx.encerramentoAtividadeEm).map(nomeMes)
          : trimestresEmAtividade(ano, perfilTx.inicioAtividadeEm, perfilTx.encerramentoAtividadeEm);
        const faltam = (emAtividade as string[]).includes(anterior) ? TRIBUTOS.filter((t) => !anteriores.some((r) => r.periodo === anterior && r.tributo === t)) : [];
        if (faltam.length > 0) {
          throw new ConflictError(`confirme ${anterior}/${ano} (${faltam.join(', ')}) antes de ${periodo} (BRIEF X7 F-TA-3 a).`, 'TAX_ASSESSMENT_ORDER');
        }
      }

      // Item 15 (F-TB-4 b), gate autoritativo DENTRO da tx: o balancete de A0m exige os meses 01..m−1 em atividade da
      // unidade lida fechados (o Diário escriturado — IN 1.700 art. 52 § 4º). O mês m pode estar aberto (provisão).
      if (input.modoMensal === 'BALANCETE') {
        const abertos = await this.mesesAbertosAntes(scope, ano, periodo as LalurMes, perfilTx, tx);
        if (abertos.length > 0) {
          throw new ValidationError(
            `balancete de ${periodo}/${ano}: feche antes os meses ${abertos.join(', ')} da unidade (SOFT_CLOSED ou HARD_CLOSED) — o balancete só vale com o Diário escriturado (IN RFB 1.700/2017 art. 52 § 4º; X7 BRIEF B item 15).`,
          );
        }
      }

      // Um só CONFIRMED por (PJ, ano, tributo, período) (item 14).
      const vivos = confirmados.filter((r) => r.periodo === periodo);
      const supersedes = input.supersedesIds ?? [];
      if (supersedes.some((id) => !vivos.some((r) => r.id === id))) {
        throw new ConflictError(supersedesNaoCasa(scope, `${periodo}/${ano}`, vivos), 'TAX_ASSESSMENT_SUPERSEDES');
      }
      const naoNomeados = vivos.filter((r) => !supersedes.includes(r.id));
      if (naoNomeados.length > 0) {
        throw new ConflictError(
          `${periodo}/${ano} já tem apuração confirmada (${describeApuracoes(scope, naoNomeados)}) — para substituir, informe supersedesIds.`,
          'TAX_ASSESSMENT_ALREADY_CONFIRMED',
        );
      }

      // Cascata: os trimestres posteriores CONFIRMED caem junto (decisão do dono, 04/10).
      const posteriores = supersedes.length > 0 ? confirmados.filter((r) => ordem(r.periodo) > q) : [];

      // Regime igual ao das confirmações do ano que continuam vivas (item 14).
      const outroRegime = confirmados.filter((r) => !supersedes.includes(r.id) && !posteriores.includes(r) && r.regime !== perfilTx.regime);
      if (outroRegime.length > 0) {
        throw new ConflictError(
          `o regime do perfil (${perfilTx.regime}) difere do das apurações confirmadas de ${ano} (${outroRegime.map((r) => `${r.periodo} ${r.regime}`).join(', ')}).`,
          'TAX_ASSESSMENT_REGIME',
        );
      }

      // Trava da forma na mesma tx (F-X7-5 a): 0 linhas = já travada, segue.
      await this.companyProfileRepo.travarFormaApuracao(scope, ano, new Date(), tx);

      const cair = [...vivos, ...posteriores];
      const mudou = await this.repo.markSuperseded(owner, cair.map((r) => r.id), tx);
      if (mudou !== cair.length) {
        throw new ConflictError(`apuração substituída em paralelo em ${ano} — refaça a prévia.`, 'TAX_ASSESSMENT_STALE');
      }

      const confirmedAt = new Date();
      const gravadas = {} as Record<TributoApuracao, TaxAssessment>;
      for (const t of TRIBUTOS) {
        const r = t === 'IRPJ' ? c.irpj : c.csll;
        const substituida = vivos.find((v) => v.tributo === t) ?? null;
        const row = await this.repo.create(
          {
            userId: owner,
            unitId: scope.unitId,
            anoCalendario: ano,
            tributo: t,
            regime: perfilTx.regime,
            forma: c.forma,
            periodo,
            modo: r.modo,
            codigoReceita: r.codigoReceita,
            baseCents: r.baseCents,
            devidoCents: r.devidoCents,
            deducoesCents: r.deducoesCents,
            aPagarCents: r.aPagarCents,
            saldoNegativoCents: r.saldoNegativoCents,
            diferencaPostergadaCents: r.diferencaPostergadaCents,
            memoria: MemoriaCalculoSchema.parse(r.memoria) as Prisma.InputJsonValue,
            tabelaVersao: r.tabelaVersao,
            parametrosIds: c.parametros.ids,
            parametrosSha256: c.parametros.sha256,
            entradaInformada: entradaX7(input) as Prisma.InputJsonValue,
            avisoParametroLegal: aviso,
            rastreio: rastreio[t] as Prisma.InputJsonValue,
            status: 'CONFIRMED',
            supersedesId: substituida?.id ?? null,
            confirmedById: scope.actorUserId,
            confirmedAt,
          },
          tx,
        );
        gravadas[t] = row;
        await this.auditService.append(tx, scope, {
          actorUserId: scope.actorUserId,
          eventType: TAX_ASSESSMENT_CONFIRMED,
          targetType: 'tax_assessment',
          targetId: row.id,
          payload: {
            assessmentId: row.id,
            tributo: t,
            periodo,
            anoCalendario: String(ano),
            aPagarCents: row.aPagarCents.toString(),
            devidoCents: row.devidoCents.toString(),
            tabelaVersao: row.tabelaVersao,
            parametrosSha256: c.parametros.sha256, // LEGAL-PARAMS PR-4 (item 7): o snapshot entra na trilha
            modo: row.modo, // Fase B item 25 (allowlist): o modo do mês e a diferença postergada entram na trilha
            diferencaPostergadaCents: row.diferencaPostergadaCents.toString(),
          },
        });
      }
      for (const s of cair) {
        await this.auditService.append(tx, scope, {
          actorUserId: scope.actorUserId,
          eventType: TAX_ASSESSMENT_SUPERSEDED,
          targetType: 'tax_assessment',
          targetId: s.id,
          payload: {
            assessmentId: s.id,
            supersededById: gravadas[s.tributo as TributoApuracao].id,
            tributo: s.tributo,
            periodo: s.periodo,
            anoCalendario: String(ano),
          },
        });
      }
      return { gravadas, cair, reconfirmar: [...new Set(posteriores.map((r) => r.periodo))].sort() };
    });

    const [irpj, csll] = await this.provisionarAposConfirmacao(scope, r.cair, [r.gravadas.IRPJ, r.gravadas.CSLL]);
    return { irpj: toView(irpj), csll: toView(csll), reconfirmar: r.reconfirmar };
  }

  /**
   * EMENDA RASTREIO (itens 1–5): a origem de cada linha da memória dos 2 tributos, montada FORA da tx (como o cálculo) e
   * validada antes de gravar. Item 3 (F-RT-2 a): o saldo de cada conta do rastreio no fim da janela = movimento do
   * exercício (1º/jan do ano-calendário até o fim da janela), sem o lançamento de encerramento — o saldo da conta de
   * resultado no balancete antes do encerramento (insumo I3; crédito − débito, o sinal de todas as regras da DRE).
   * Uma leitura a mais, congelada na coluna: lançamento retroativo posterior não muda o que foi confirmado.
   */
  private async rastreioDaConfirmacao(scope: AccountingScope, ano: number, c: Calculo): Promise<Record<TributoApuracao, RastreioApuracao>> {
    const contas = Object.values(c.razao.contasPorCodigo).flat();
    let saldoFinalPorConta: Map<string, bigint> | undefined;
    if (contas.length > 0) {
      const totais = await this.postingRepo.groupByAccount(scope, LEDGER_STATUSES, {
        from: new Date(Date.UTC(ano, 0, 1)),
        to: new Date(`${c.razao.to}T23:59:59.999Z`),
        excludeSourceTypes: [CLOSING_SOURCE_TYPE],
      });
      const ids = new Set(contas.map((m) => m.accountId));
      saldoFinalPorConta = new Map(totais.filter((t) => ids.has(t.accountId)).map((t) => [t.accountId, BigInt(t.creditCents - t.debitCents)]));
    }
    const out = {} as Record<TributoApuracao, RastreioApuracao>;
    for (const t of TRIBUTOS) {
      const memoria = (t === 'IRPJ' ? c.irpj : c.csll).memoria;
      const rastreio = montarRastreio(memoria, { razao: c.razao, saldoFinalPorConta, anteriores: c.anteriores.filter((a) => a.tributo === t) });
      out[t] = validarRastreio(rastreio, memoria);
    }
    return out;
  }

  /**
   * Item 15 — commits 2/3 do BRIEF, best-effort DEPOIS do commit 1: falha ⇒ a confirmação fica, motivo no log. Primeiro
   * estorna as provisões de TUDO que caiu (substituídas + posteriores da cascata), depois provisiona as novas. Devolve as
   * novas relidas (ou a linha do commit 1, se a provisão falhou). Pública para o `PisCofinsAssessmentService` (BRIEF X8
   * item 17: "bridge no molde do X7 item 15") — o mesmo mecanismo, sem uma 2ª cópia do 2-commits.
   */
  async provisionarAposConfirmacao(scope: AccountingScope, cair: TaxAssessment[], novas: TaxAssessment[]): Promise<TaxAssessment[]> {
    this.assertManage(scope);
    for (const s of cair) await this.bestEffort(s.id, () => this.estornarProvisaoViva(scope, s));
    const out: TaxAssessment[] = [];
    for (const n of novas) out.push((await this.bestEffort(n.id, () => this.provisionar(scope, n))) ?? n);
    return out;
  }

  /** Item 15: "falha em qualquer passo ⇒ a confirmação fica". O erro inteiro (stack) vai ao log; nunca relança. */
  private async bestEffort<T>(assessmentId: string, fn: () => Promise<T>): Promise<T | null> {
    try {
      return await fn();
    } catch (error) {
      logger.warn('Tax assessment: provisão pendente (a confirmação fica; reconcile em POST /tax-assessments/:id/provisao)', {
        assessmentId,
        motivo: error instanceof Error ? error.message : String(error),
        error,
      });
      return null;
    }
  }

  /**
   * Item 16 — POST /accounting/tax-assessments/:id/provisao (reconcile): completa o que faltar. Idempotente: estorno e
   * `postEntry` são idempotentes, nada já feito é refeito e o CAS só vincula se estiver nulo. Aqui os erros (período
   * fechado, conta não configurada) sobem ao chamador — não há commit 1 a proteger. Linha SUPERSEDED: a única coisa que
   * pode faltar é o estorno da própria provisão.
   */
  async reconcileProvisao(scope: AccountingScope, id: string): Promise<TaxAssessmentView> {
    this.assertManage(scope);
    return this.completarProvisao(scope, id);
  }

  /** CICLO-FISCAL item 17 — o mesmo reconcile, SEM a policy de usuário (autor PLATFORM). Só o adaptador do ciclo chama. */
  async reconcileProvisaoPeloSistema(scope: AccountingScope, id: string): Promise<TaxAssessmentView> {
    return this.completarProvisao(scope, id);
  }

  private async completarProvisao(scope: AccountingScope, id: string): Promise<TaxAssessmentView> {
    const row = await this.repo.findById(scope.ownerUserId, id);
    if (!row) throw new NotFoundError(`Apuração '${id}' não encontrada.`);
    // X8 PR-3 (BRIEF X8 item 18): a mesma rota serve as linhas de PIS/COFINS — `contasDaProvisao` escolhe as contas pelo
    // tributo (a guarda de 400 do PR-2 do X8 saiu).
    if (row.status !== 'CONFIRMED') {
      await this.estornarProvisaoViva(scope, row);
      return toView(row);
    }
    return toView(await this.provisionar(scope, row));
  }

  /**
   * Item 15 (F-X7-4 a). A provisão cai no razão da UNIDADE LIDA (`row.unitId`, F-X7-7 a). (1) estorna a provisão viva de
   * TODA linha SUPERSEDED do mesmo (PJ, ano, tributo, período) — antes de postar a nova, para nunca haver duas vivas. Não
   * basta a cadeia `supersedesId`: o posterior que caiu na cascata do #504 é reconfirmado com `supersedesId = null`, e a
   * provisão dele, se o estorno falhou na confirmação que o derrubou, ficaria órfã (review independente do PR-3 v2,
   * achado 1). Falha aqui ⇒ a nova não é postada (L-C); (2) se pendente (L-C), reaproveita
   * o lançamento já postado pela fonte (crash entre post e CAS) ou posta D despesa / C a recolher pelo `devidoCents` no
   * último dia do trimestre; (3) CAS do `provisaoEntryId`.
   */
  private async provisionar(scope: AccountingScope, row: TaxAssessment): Promise<TaxAssessment> {
    const owner = scope.ownerUserId;
    const caidas = await this.repo.findMany(owner, { anoCalendario: row.anoCalendario, periodo: row.periodo, status: 'SUPERSEDED' });
    for (const sub of caidas.filter((r) => r.tributo === row.tributo)) await this.estornarProvisaoViva(scope, sub);
    if (!provisaoPendente(row)) return row;

    const s: AccountingScope = { ...scope, unitId: row.unitId };
    let entry = await this.postingService.findEntryBySource(s, TAX_ASSESSMENT_PROVISION_SOURCE_TYPE, row.id);
    if (entry && (entry.reversedById || entry.status !== 'Posted')) {
      // A fonte é a chave de idempotência do `postEntry`: um lançamento estornado fora do fluxo não pode ser re-postado
      // nem vinculado (re-verificação do review do PR-3, ADV5). Corrigir = substituir a apuração.
      throw new ValidationError(`A provisão ${daApuracaoComLancamento(scope, row, entry)} foi estornada fora do fluxo — substitua a apuração para provisionar de novo.`);
    }
    if (!entry) {
      const fp = await this.fiscalProfileRepo.findByScope(s);
      const lines = doIrpjCsll(row) ? await this.linhasIrpjCsll(s, row, fp) : await this.linhasPisCofins(s, row, fp);
      entry = await this.postingService.postEntry(s, {
        unitId: s.unitId,
        date: fimDoPeriodo(row.anoCalendario, row.periodo),
        description: `Provisão de ${row.tributo}${row.periodo === 'A00' ? ' (ajuste anual)' : ''} — ${row.periodo}/${row.anoCalendario} (apuração ${row.id})`,
        sourceType: TAX_ASSESSMENT_PROVISION_SOURCE_TYPE,
        automaticWriter: true,
        sourceId: row.id,
        lines,
      });
    }
    await this.repo.setProvisaoEntryId(owner, row.id, entry.id); // false ⇒ outra chamada já vinculou; a releitura mostra
    return (await this.repo.findById(owner, row.id)) ?? row;
  }

  /** Estorna a provisão da linha (achada pela fonte), se existir e ainda estiver viva. Já estornada ⇒ nada, sem gate de período. */
  private async estornarProvisaoViva(scope: AccountingScope, row: TaxAssessment): Promise<void> {
    const s: AccountingScope = { ...scope, unitId: row.unitId };
    const entry = await this.postingService.findEntryBySource(s, TAX_ASSESSMENT_PROVISION_SOURCE_TYPE, row.id);
    if (!entry || entry.reversedById || entry.status !== 'Posted') return;
    await this.postingService.reverseEntry(s, {
      unitId: s.unitId,
      lancamentoId: entry.id,
      reversalPostingDate: fimDoPeriodo(row.anoCalendario, row.periodo),
      reason: `apuração ${row.id} substituída`,
      automaticWriter: true,
    });
  }

  /** Item 15 (Fase A) + item 16 (Fase B): D despesa / C a recolher pelo valor da provisão; com sinal negativo, D saldo negativo / C despesa. + o retido (RETENCOES-FONTE item 31). */
  private async linhasIrpjCsll(s: AccountingScope, row: TaxAssessment, fp: FiscalProfile | null): Promise<LinhaLancamento[]> {
    const ids =
      row.tributo === 'IRPJ'
        ? { despesa: fp?.irpjDespesaAccountId, recolher: fp?.irpjRecolherAccountId, saldoNegativo: fp?.irpjSaldoNegativoAccountId, retido: fp?.retencaoIrrfCompensarAccountId, rotuloRetido: 'IRRF retido a compensar' }
        : { despesa: fp?.csllDespesaAccountId, recolher: fp?.csllRecolherAccountId, saldoNegativo: fp?.csllSaldoNegativoAccountId, retido: fp?.retencaoCsllCompensarAccountId, rotuloRetido: 'CSLL retida a compensar' };
    const valorSinal = valorProvisao(row);
    const par = (debito: string, credito: string, cents: bigint): LinhaLancamento[] => [
      { accountCode: debito, debitCents: Number(cents), creditCents: 0 },
      { accountCode: credito, debitCents: 0, creditCents: Number(cents) },
    ];
    const recolher = () => this.contaDaProvisao(s, ids.recolher, `${row.tributo} a recolher`);
    const lines: LinhaLancamento[] = [];
    // Fase B item 16 (F-TB-3 a): ajuste anual abaixo do que os meses provisionaram ⇒ D saldo negativo a compensar
    // (Asset, P-B8) / C despesa. A guarda de circularidade do item 6 exclui a conta de despesa: o LAIR não muda.
    // Valor 0 (mês suspenso só com retenção): sem este par, porque o `postEntry` recusa linha zerada.
    if (valorSinal !== 0n) {
      const despesa = await this.contaDaProvisao(s, ids.despesa, `despesa de ${row.tributo}`);
      if (valorSinal > 0n) lines.push(...par(despesa, await recolher(), valorSinal));
      else lines.push(...par(await this.contaDaProvisao(s, ids.saldoNegativo, `saldo negativo de ${row.tributo} a compensar`), despesa, -valorSinal));
    }
    // RETENCOES-FONTE item 31 (F-RET-14 a, molde X8): reconhecimento pelo informado — zera a transitória que o recebimento
    // debitou — e baixa do a recolher pela parte abatida. O excedente fica no ativo (F-TA-9 a).
    const retido = retidoDaProvisao(row);
    if (retido.doPeriodo > 0n || retido.abatido > 0n) {
      const compensar = await this.contaDaProvisao(s, ids.retido, ids.rotuloRetido);
      if (retido.doPeriodo > 0n) lines.push(...par(compensar, await this.contaDaProvisao(s, fp?.retencaoConciliarAccountId, 'retenções a conciliar com clientes'), retido.doPeriodo));
      if (retido.abatido > 0n) lines.push(...par(await recolher(), compensar, retido.abatido));
    }
    return lines;
  }

  /**
   * BRIEF X8 item 17 (F-X8-4 a, F-PCB-1 b, F-PCB-3 a) — provisão de PIS/COFINS do mês:
   *  - D dedução da receita (`pis|cofinsDespesaAccountId`, Revenue — F-PCB-1R a) / C a recolher (`pis|cofinsRecolherAccountId`) = débito bruto;
   *  - não cumulativo (`consumoPisCofins`, decisões do dono 06/10): + D a recuperar / C redutora de despesa
   *    (`pisCofinsCreditoOutrosAccountId`) = outros créditos do mês (L-5) e + D a recolher / C a recuperar = crédito
   *    consumido (NF-e + outros + saldo anterior; L-1/L-2/L-4); o crédito não consumido (saldo credor) fica no ativo;
   *  - retenções (nos 2 regimes; dono 06/10, reabre o resto do F-PCB-3 a): + D retido a compensar / C retenções a
   *    conciliar com clientes = retenções do mês e + D a recolher / C retido a compensar = parte abatida.
   * Um lançamento por tributo/mês, até 10 pernas (teto da L-3 ajustado de 6 para 10); linha zerada não entra.
   */
  private async linhasPisCofins(s: AccountingScope, row: TaxAssessment, fp: FiscalProfile | null): Promise<LinhaLancamento[]> {
    const pis = row.tributo === 'PIS';
    const c = consumoPisCofins(row);
    const debito = Number(row.devidoCents);
    const baixa = Number(c.nfe + c.outros + c.saldoAnterior);
    const lines: LinhaLancamento[] = [];
    const recolher = async () => this.contaDaProvisao(s, pis ? fp?.pisRecolherAccountId : fp?.cofinsRecolherAccountId, `${row.tributo} a recolher`);
    const recuperavel = async () => this.contaDaProvisao(s, fp?.pisCofinsRecuperavelAccountId, 'PIS/COFINS a recuperar');
    if (debito > 0) {
      const despesa = await this.contaDaProvisao(s, pis ? fp?.pisDespesaAccountId : fp?.cofinsDespesaAccountId, `despesa de ${row.tributo}`);
      lines.push({ accountCode: despesa, debitCents: debito, creditCents: 0 }, { accountCode: await recolher(), debitCents: 0, creditCents: debito });
    }
    // L-5: reconhecimento dos outros créditos do mês no ativo — C redutora de despesa (Expense), nunca receita.
    if (c.outrosDoMes > 0n) {
      const redutora = await this.contaDaProvisao(s, fp?.pisCofinsCreditoOutrosAccountId, 'créditos de PIS/COFINS sobre despesas (redutora)');
      const v = Number(c.outrosDoMes);
      lines.push({ accountCode: await recuperavel(), debitCents: v, creditCents: 0 }, { accountCode: redutora, debitCents: 0, creditCents: v });
    }
    // L-1/L-2/L-4: baixa do "a recuperar" pelo crédito consumido (NF-e + outros + saldo anterior) — um par só.
    if (baixa > 0) {
      lines.push({ accountCode: await recolher(), debitCents: baixa, creditCents: 0 }, { accountCode: await recuperavel(), debitCents: 0, creditCents: baixa });
    }
    // Retenções (dono 06/10; reabre o resto do F-PCB-3 a): reconhecimento D retido a compensar / C retenções a conciliar
    // com clientes (transitória — o fato gerador, o recebimento líquido, está fora do sistema) e baixa D a recolher / C
    // retido a compensar pela parte abatida. O excedente fica no ativo (compensação fora do sistema, F-TA-9 a).
    const retido = async () => this.contaDaProvisao(s, fp?.pisCofinsRetidoCompensarAccountId, 'PIS/COFINS retido a compensar');
    if (c.retencoesDoMes > 0n) {
      const conciliar = await this.contaDaProvisao(s, fp?.pisCofinsRetencaoConciliarAccountId, 'retenções de PIS/COFINS a conciliar com clientes');
      const v = Number(c.retencoesDoMes);
      lines.push({ accountCode: await retido(), debitCents: v, creditCents: 0 }, { accountCode: conciliar, debitCents: 0, creditCents: v });
    }
    if (c.retencoes > 0n) {
      const v = Number(c.retencoes);
      lines.push({ accountCode: await recolher(), debitCents: v, creditCents: 0 }, { accountCode: await retido(), debitCents: 0, creditCents: v });
    }
    return lines;
  }

  /** F-TA-7 (a): conta ausente ⇒ erro com o motivo (a confirmação fica pendente; o reconcile devolve 400). */
  private async contaDaProvisao(scope: AccountingScope, id: string | null | undefined, rotulo: string): Promise<string> {
    if (!id) throw new ValidationError(`Conta de ${rotulo} não configurada no perfil fiscal da unidade (F-TA-7).`, null, 'PROVISION_ACCOUNT_INVALID');
    const account = await this.accountRepo.findById(scope, id);
    if (!account || account.deletedAt) throw new ValidationError(`Conta de ${rotulo} não encontrada na unidade da apuração.`, null, 'PROVISION_ACCOUNT_INVALID');
    return account.code;
  }

  /** Item 17 — lista da PJ no ano (o `unitId` do escopo só resolve policy). */
  async list(scope: AccountingScope, query: TaxAssessmentListQuery): Promise<TaxAssessmentView[]> {
    this.assertRead(scope);
    const rows = await this.repo.findMany(scope.ownerUserId, { anoCalendario: query.anoCalendario, periodo: query.periodo, tributo: query.tributo, status: query.status });
    return rows.map(toView);
  }

  /** Item 17 — detalhe com memória; id de outra PJ ⇒ 404. */
  async get(scope: AccountingScope, id: string): Promise<TaxAssessmentView> {
    this.assertRead(scope);
    const row = await this.repo.findById(scope.ownerUserId, id);
    if (!row) throw new NotFoundError(`Apuração '${id}' não encontrada.`);
    return toView(row);
  }

  /** Lê perfil, razão, e-Lalur e memórias confirmadas e chama as funções puras do PR-1. Recusas do item 13. */
  private async calcular(scope: AccountingScope, input: TaxAssessmentPreviewInput): Promise<Calculo> {
    const { anoCalendario: ano, periodo } = input;
    const perfil = await this.companyProfileRepo.findByYear(scope, ano);
    if (!perfil) throw new ValidationError(`perfil fiscal da empresa de ${ano} ausente — cadastre-o antes de apurar IRPJ/CSLL.`, null, 'COMPANY_PROFILE_MISSING');
    if (perfil.regime === 'SIMPLES' || perfil.regime === 'MEI') {
      throw new ValidationError(`regime ${perfil.regime}: IRPJ/CSLL entram no DAS — DAS é da onda 3 (ADR-INCR-TAX-ASSESSMENT D12).`, null, 'REGIME_WITHOUT_ASSESSMENT');
    }
    if (perfil.regime !== 'PRESUMIDO' && perfil.regime !== 'REAL') throw new ValidationError(`regime '${perfil.regime}' sem apuração trimestral.`, null, 'REGIME_WITHOUT_ASSESSMENT');
    const forma = formaEfetiva(perfil.regime, perfil.formaApuracaoIrpjCsll);
    // Fase B item 11: Txx exige a forma TRIMESTRAL e Axx a ANUAL, contra o perfil efetivo do ano.
    const anual = periodo === 'A00' || isLalurMes(periodo);
    if (forma !== (anual ? 'ANUAL' : 'TRIMESTRAL')) {
      throw new ValidationError(`${periodo}/${ano}: o período ${anual ? 'anual' : 'trimestral'} exige a forma ${anual ? 'ANUAL' : 'TRIMESTRAL'} no perfil fiscal da empresa do ano (forma efetiva: ${forma ?? 'nenhuma'}) — X7 BRIEF B item 11.`, null, 'COMPANY_PROFILE_INCOMPLETE');
    }

    // A janela que o cálculo LÊ: trimestre; mês (receita bruta); período em curso (balancete); ano (A00).
    const w = !anual
      ? quarterWindows(ano)[ordem(periodo)]
      : input.modoMensal === 'RECEITA_BRUTA'
        ? monthBounds(ano, Number(periodo.slice(1)))
        : periodoBounds(ano, periodo as 'A00' | LalurMes, perfil.inicioAtividadeEm);
    const outras = (await this.postingRepo.unitIdsWithMovement(scope.ownerUserId, LEDGER_STATUSES, w.from, w.to)).filter((u) => u !== scope.unitId);
    if (outras.length > 0) {
      throw new ValidationError(`outra unidade da PJ com movimento em ${periodo}/${ano}: a apuração consolidada é da Fase C (ADR F-X7-7 a).`, {
        unidadesComMovimento: outras,
      }, 'OTHER_UNIT_HAS_MOVEMENT');
    }

    const fp = await this.fiscalProfileRepo.findByScope(scope);
    const contasBase = !!(fp?.irpjDespesaAccountId && fp.csllDespesaAccountId && fp.irpjRecolherAccountId && fp.csllRecolherAccountId);
    const despesaIds = [fp?.irpjDespesaAccountId, fp?.csllDespesaAccountId].filter((x): x is string => !!x);
    const avisos: string[] = [];
    if (!contasBase) {
      avisos.push('contas da provisão de IRPJ/CSLL não configuradas no perfil fiscal da unidade — a provisão ficará pendente (BRIEF X7 F-TA-7 a).');
    }
    // RETENCOES-FONTE item 31: a memória calculada diz se a provisão vai usar o "retido a compensar" e a transitória, inclusive
    // quando o A00 baixa só a sobra dos meses, sem dedução nova. Mesma leitura de `linhasIrpjCsll`.
    const contasDoRetido = (r: { irpj: ResultadoApuracaoAnual; csll: ResultadoApuracaoAnual }): boolean => {
      const falta = (x: ResultadoApuracaoAnual, compensar: string | null | undefined): boolean => {
        const { doPeriodo, abatido } = retidoDaProvisao(x);
        return ((doPeriodo > 0n || abatido > 0n) && !compensar) || (doPeriodo > 0n && !fp?.retencaoConciliarAccountId);
      };
      if (!falta(r.irpj, fp?.retencaoIrrfCompensarAccountId) && !falta(r.csll, fp?.retencaoCsllCompensarAccountId)) return true;
      avisos.push('contas de retenção sofrida (retido a compensar e retenções a conciliar) não configuradas no perfil fiscal da unidade — a provisão com retido ficará pendente (RETENCOES-FONTE item 31).');
      return false;
    };

    const linhasLegais = await this.legalParams.fotografia(['TAX_ASSESSMENT', 'CSLL_ALIQUOTA', 'CODIGO_RECEITA']);
    const tabela = tabelaApuracaoDe(linhasLegais);
    const janela = janelaDoPeriodo(ano, periodo);
    const parametros = parametrosUsados(linhasLegais, janela.de, janela.ate);
    const confirmados = (await this.repo.findConfirmedByYear(scope.ownerUserId, ano)).filter(doIrpjCsll);
    const anterioresRows = confirmados.filter((r) => ordem(r.periodo) < ordem(periodo));
    const anteriores = (t: TributoApuracao): MemoriaAnterior[] =>
      anterioresRows.filter((r) => r.tributo === t).map((r) => ({ periodo: r.periodo as PeriodoTrimestral, memoria: MemoriaCalculoSchema.parse(r.memoria) }));
    const deducoes = input.deducoes;
    const anterioresIds = anterioresRows.map((r) => r.id);
    const anterioresLidas = anterioresRows.map((r) => ({ id: r.id, periodo: r.periodo, tributo: r.tributo, retidoDeduzidoCents: retidoDeduzido(r) }));
    const razao = (contasPorCodigo: Record<string, MovimentoConta[]>): ContextoRastreio['razao'] => ({ from: dia(w.from), to: dia(w.to), contasPorCodigo });

    if (anual) {
      const { contasPorCodigo, ...r } = await this.calcularAnual(scope, input, perfil, w, despesaIds, anterioresRows, avisos, tabela);
      return { perfil, forma, ...r, provisaoContasConfiguradas: contasDoRetido(r) && contasBase, avisos, anterioresIds, parametros, tetoExcedido: null, razao: razao(contasPorCodigo), anteriores: anterioresLidas };
    }

    let irpj: ResultadoApuracaoAnual;
    let csll: ResultadoApuracaoAnual;
    let tetoExcedido: TetoPresumidoResultado | null = null;
    let contasPorCodigo: Record<string, MovimentoConta[]>;
    if (perfil.regime === 'PRESUMIDO') {
      // PRESUMIDO-TETO-78MI item 9b: o mesmo aviso das obrigações na prévia; EXCEDIDO segue para o 400 da confirmação.
      const teto = await this.presumidoTeto.avaliar(scope, ano);
      avisos.push(...teto.avisos);
      if (teto.situacao === 'EXCEDIDO') tetoExcedido = teto;
      const rec = await receitaBrutaPorAtividade({ accountRepo: this.accountRepo, postingRepo: this.postingRepo, fiscalProfileRepo: this.fiscalProfileRepo }, scope, w.from, w.to);
      contasPorCodigo = contasDaReceita(rec);
      const base = {
        tabela,
        ano,
        periodo,
        receitaServicoCents: BigInt(rec.servicoCents),
        receitaRevendaCents: BigInt(rec.revendaCents),
        receitaNaoUsoCents: BigInt(rec.naoUsoCents),
        receitaHospitalarCents: await this.receitaHospitalar(scope, perfil, w.from, w.to, avisos), // EFICIENCIA-FISCAL PR-5 item 26
        perfil,
        deducoes,
      };
      // BE-INCR-TAX-PRESUMIDO-16 (F-P16-2): a diferença postergada do 16% vem da função pura, na coluna que o X9 lê.
      irpj = apurarPresumidoTrimestral({ ...base, periodo: periodo as PeriodoTrimestral, tributo: 'IRPJ', anteriores: anteriores('IRPJ') });
      csll = apurarPresumidoTrimestral({ ...base, periodo: periodo as PeriodoTrimestral, tributo: 'CSLL', anteriores: anteriores('CSLL') });
    } else {
      const contasDespesa = despesaIds.length === 2;
      if (!contasDespesa) avisos.push('guarda de circularidade sem contas configuradas: o resultado inclui eventual despesa de IRPJ/CSLL já lançada (BRIEF X7 item 7).');
      const res = await this.reportService.resultadoAntesIrpjCsllPorConta(scope, w.from, w.to, despesaIds);
      const resultado = BigInt(res.netCents);
      contasPorCodigo = { LAIR: contasDoResultado(res.contas) };
      const parteBFechada = !!(await this.lalurRepo.findClosing(scope, ano, periodo));
      const linhas = async (livro: string) =>
        (await this.lalurRepo.findManyEntries(scope, { year: ano, quarter: periodo, livro, includeArchived: false })).map((l) => ({ codigo: l.codigo, valorCents: l.valorCents }));
      const base = { tabela, ano, periodo, resultadoAntesCents: resultado, contasProvisaoConfiguradas: contasDespesa, parteBFechada, perfil, deducoes };
      irpj = { ...apurarRealTrimestral({ ...base, periodo: periodo as PeriodoTrimestral, tributo: 'IRPJ', linhasParteA: await linhas('lalur') }), diferencaPostergadaCents: 0n };
      csll = { ...apurarRealTrimestral({ ...base, periodo: periodo as PeriodoTrimestral, tributo: 'CSLL', linhasParteA: await linhas('lacs') }), diferencaPostergadaCents: 0n };
    }
    return { perfil, forma, irpj, csll, provisaoContasConfiguradas: contasDoRetido({ irpj, csll }) && contasBase, avisos, anterioresIds, parametros, tetoExcedido, razao: razao(contasPorCodigo), anteriores: anterioresLidas };
  }

  /**
   * Fase B (itens 5–10): lê razão, e-Lalur e os meses confirmados e chama as funções puras do PR-1. IRPJ e CSLL saem do
   * MESMO ramo — o modo do mês é um só (art. 31 § 7º; art. 47 § 1º; invariante 9 do ADR).
   */
  private async calcularAnual(
    scope: AccountingScope,
    input: TaxAssessmentPreviewInput,
    perfil: CompanyFiscalProfile,
    w: { from: Date; to: Date },
    despesaIds: string[],
    anterioresRows: TaxAssessment[],
    avisos: string[],
    tabela: TabelaApuracao,
  ): Promise<{ irpj: ResultadoApuracaoAnual; csll: ResultadoApuracaoAnual; contasPorCodigo: Record<string, MovimentoConta[]> }> {
    const { anoCalendario: ano, periodo, deducoes } = input;
    const meses = (t: TributoApuracao): MesConfirmado[] => anterioresRows.filter((r) => r.tributo === t && isLalurMes(r.periodo)).map(toMesConfirmado);
    const contasDespesa = despesaIds.length === 2;
    const realDoPeriodo = async () => {
      if (!contasDespesa) avisos.push('guarda de circularidade sem contas configuradas: o resultado inclui eventual despesa de IRPJ/CSLL já lançada (BRIEF X7 item 7).');
      const res = await this.reportService.resultadoAntesIrpjCsllPorConta(scope, w.from, w.to, despesaIds);
      const linhas = async (livro: string) =>
        (await this.lalurRepo.findManyEntries(scope, { year: ano, quarter: periodo, livro, includeArchived: false })).map((l) => ({ codigo: l.codigo, valorCents: l.valorCents }));
      // EMENDA RASTREIO (item 2): o LAIR do ajuste (`LAIR`) e o do balancete (`LAIR_PERIODO_EM_CURSO`) vêm das mesmas contas.
      const contas = contasDoResultado(res.contas);
      return {
        resultadoAntesCents: BigInt(res.netCents),
        contasProvisaoConfiguradas: contasDespesa,
        linhasIrpj: await linhas('lalur'),
        linhasCsll: await linhas('lacs'),
        contasPorCodigo: { LAIR: contas, LAIR_PERIODO_EM_CURSO: contas },
      };
    };

    if (periodo === 'A00') {
      const r = await realDoPeriodo();
      const parteBFechada = !!(await this.lalurRepo.findClosing(scope, ano, 'A00'));
      const base = { tabela, ano, resultadoAntesCents: r.resultadoAntesCents, contasProvisaoConfiguradas: r.contasProvisaoConfiguradas, parteBFechada, perfil, deducoes, estimativasPagas: input.estimativasPagas };
      const irpj = apurarAjusteAnual({ ...base, tributo: 'IRPJ', linhasParteA: r.linhasIrpj, meses: meses('IRPJ') });
      const csll = apurarAjusteAnual({ ...base, tributo: 'CSLL', linhasParteA: r.linhasCsll, meses: meses('CSLL') });
      const fp = await this.fiscalProfileRepo.findByScope(scope);
      for (const [t, res, conta] of [['IRPJ', irpj, fp?.irpjSaldoNegativoAccountId], ['CSLL', csll, fp?.csllSaldoNegativoAccountId]] as const) {
        if (!conta && valorLinha(res.memoria, PROVISAO_AJUSTE_ANUAL, periodo) < 0n) {
          avisos.push(`${t}: ajuste abaixo do provisionado nos meses e conta de saldo negativo a compensar não configurada — a provisão ficará pendente (BRIEF X7 B item 16).`);
        }
      }
      return { irpj, csll, contasPorCodigo: r.contasPorCodigo };
    }

    const mes = periodo as LalurMes;
    const m = Number(mes.slice(1));
    // Item 9 (e decisão 1 do PR-3): só o IRPJ do prestador exclusivo lê a receita dos meses anteriores do ano.
    let contasDoMes: Record<string, MovimentoConta[]> = {};
    const receitaDoMes = async (k: number): Promise<ReceitaMes> => {
      const b = monthBounds(ano, k);
      const rec = await receitaBrutaPorAtividade({ accountRepo: this.accountRepo, postingRepo: this.postingRepo, fiscalProfileRepo: this.fiscalProfileRepo }, scope, b.from, b.to);
      if (k === m) contasDoMes = contasDaReceita(rec); // EMENDA RASTREIO (item 2): só o mês apurado tem linha RECEITA_*
      return { periodo: nomeMes(k), servicoCents: BigInt(rec.servicoCents), revendaCents: BigInt(rec.revendaCents), naoUsoCents: BigInt(rec.naoUsoCents) };
    };
    const receitasAnteriores = async (): Promise<ReceitaMes[]> => {
      if (!perfil.prestadoraExclusivaServicos) return [];
      const ks = mesesEmAtividade(ano, perfil.inicioAtividadeEm, perfil.encerramentoAtividadeEm).filter((k) => k < m);
      return Promise.all(ks.map(receitaDoMes));
    };

    if (input.modoMensal === 'RECEITA_BRUTA') {
      const rec = await receitaDoMes(m);
      const anteriores = await receitasAnteriores();
      const b = monthBounds(ano, m);
      const receitaHospitalarCents = await this.receitaHospitalar(scope, perfil, b.from, b.to, avisos); // EFICIENCIA-FISCAL PR-5 item 26 (lacuna 2: estimativa também)
      const base = { tabela, ano, periodo: mes, receitaServicoCents: rec.servicoCents, receitaRevendaCents: rec.revendaCents, receitaNaoUsoCents: rec.naoUsoCents, receitaHospitalarCents, receitasMesesAnteriores: anteriores, perfil, deducoes };
      return {
        irpj: apurarEstimativaReceitaBruta({ ...base, tributo: 'IRPJ', confirmados: meses('IRPJ') }),
        csll: apurarEstimativaReceitaBruta({ ...base, tributo: 'CSLL', confirmados: meses('CSLL') }),
        contasPorCodigo: contasDoMes,
      };
    }

    // BALANCETE — o gate dos meses fechados é da confirmação (item 15); a prévia só avisa.
    const abertos = await this.mesesAbertosAntes(scope, ano, mes, perfil);
    if (abertos.length > 0) avisos.push(`balancete de ${mes}/${ano}: meses ainda abertos (${abertos.join(', ')}) — a confirmação exige-os fechados (BRIEF X7 B item 15).`);
    const r = await realDoPeriodo();
    const receita = perfil.prestadoraExclusivaServicos ? { receitaMes: await receitaDoMes(m), receitasMesesAnteriores: await receitasAnteriores() } : {};
    const base = { tabela, ano, periodo: mes, resultadoAntesCents: r.resultadoAntesCents, contasProvisaoConfiguradas: r.contasProvisaoConfiguradas, perfil, deducoes };
    return {
      irpj: apurarBalancete({ ...base, tributo: 'IRPJ', linhasParteA: r.linhasIrpj, anteriores: meses('IRPJ'), ...receita }),
      csll: apurarBalancete({ ...base, tributo: 'CSLL', linhasParteA: r.linhasCsll, anteriores: meses('CSLL') }),
      contasPorCodigo: r.contasPorCodigo,
    };
  }

  /** Item 15: meses 01..m−1 em atividade da unidade lida que não estão `SOFT_CLOSED`/`HARD_CLOSED` (não semeado = aberto). */
  private async mesesAbertosAntes(
    scope: AccountingScope,
    ano: number,
    periodo: LalurMes,
    perfil: Pick<CompanyFiscalProfile, 'inicioAtividadeEm' | 'encerramentoAtividadeEm'>,
    tx?: Prisma.TransactionClient,
  ): Promise<string[]> {
    const m = Number(periodo.slice(1));
    const ks = mesesEmAtividade(ano, perfil.inicioAtividadeEm, perfil.encerramentoAtividadeEm).filter((k) => k < m);
    const abertos: string[] = [];
    for (const k of ks) {
      const p = await this.periodRepo.findByYearMonth(scope, ano, k, tx);
      if (!p || !FECHADO.has(p.status)) abertos.push(nomeMes(k));
    }
    return abertos;
  }

  private assertRead(scope: AccountingScope): void {
    if (!this.policy.canReadTaxAssessment(scope)) throw new ForbiddenError('Você não tem permissão para ler a apuração de IRPJ/CSLL.');
  }

  private assertManage(scope: AccountingScope): void {
    if (!this.policy.canManageTaxAssessment(scope)) throw new ForbiddenError('Você não tem permissão para confirmar a apuração de IRPJ/CSLL.');
  }
}

const nomeMes = (k: number): LalurMes => `A${String(k).padStart(2, '0')}` as LalurMes;

/** O período que precisa estar confirmado antes (F-TA-3 a; item 13): T(q−1), A0(m−1); nenhum no 1º e no A00. */
function periodoAnterior(periodo: string): string | null {
  if (periodo === 'A00') return null;
  if (isLalurMes(periodo)) return periodo === 'A01' ? null : nomeMes(Number(periodo.slice(1)) - 1);
  const q = PERIODOS_TRIMESTRAIS.indexOf(periodo as PeriodoTrimestral);
  return q > 0 ? PERIODOS_TRIMESTRAIS[q - 1] : null;
}

function toMesConfirmado(r: TaxAssessment): MesConfirmado {
  return {
    id: r.id,
    periodo: r.periodo as LalurMes,
    tributo: r.tributo as TributoApuracao,
    modo: r.modo as ModoMensal,
    devidoCents: r.devidoCents,
    deducoesCents: r.deducoesCents,
    aPagarCents: r.aPagarCents,
    diferencaPostergadaCents: r.diferencaPostergadaCents,
    memoria: MemoriaCalculoSchema.parse(r.memoria),
  };
}

function mesmoConjunto(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((x) => b.includes(x));
}

function toPreviewLinha(r: ResultadoApuracaoAnual, periodo: string): TaxAssessmentPreviewLinha {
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
    diferencaPostergadaCents: r.diferencaPostergadaCents.toString(),
    tabelaVersao: r.tabelaVersao,
    memoria: r.memoria,
  };
}

/** Exportada para o `PisCofinsAssessmentService` (X8 PR-2): a mesma vista serve as linhas de PIS/COFINS. */
export function toView(row: TaxAssessment): TaxAssessmentView {
  return {
    id: row.id,
    tributo: row.tributo as TaxAssessmentView['tributo'],
    periodo: row.periodo,
    modo: row.modo,
    codigoReceita: row.codigoReceita,
    baseCents: row.baseCents.toString(),
    devidoCents: row.devidoCents.toString(),
    deducoesCents: row.deducoesCents.toString(),
    aPagarCents: row.aPagarCents.toString(),
    saldoNegativoCents: row.saldoNegativoCents.toString(),
    diferencaPostergadaCents: row.diferencaPostergadaCents.toString(),
    status: row.status as 'CONFIRMED' | 'SUPERSEDED',
    supersedesId: row.supersedesId,
    provisaoPendente: provisaoPendente(row),
    tabelaVersao: row.tabelaVersao,
    parametrosSha256: row.parametrosSha256,
    avisoParametroLegal: row.avisoParametroLegal,
    entradaInformada: row.entradaInformada as Record<string, unknown> | null,
    memoria: MemoriaCalculoSchema.parse(row.memoria),
    confirmedAt: row.confirmedAt.toISOString(),
  };
}
