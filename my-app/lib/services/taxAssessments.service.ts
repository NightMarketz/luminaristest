import { apiClient } from '../api/api-client';
import type { TaxAssessmentConfirmInput, TaxAssessmentListQueryInput, TaxAssessmentPreviewInput, TaxAssessmentScopeQueryInput } from '@/types/contracts/accounting/TaxAssessmentDto.gen';

/**
 * Apuração IRPJ/CSLL (X7) e PIS/Cofins (X8) — leitura + reconcile da provisão (FE-INCR-TAX-ASSESSMENT PR-1).
 * Entrada = contrato GERADO; resposta declarada à mão, espelho de `TaxAssessmentView` do BE (decisão 9 de
 * D-2026-09-28; BRIEF §2). Policy do BE: ler = `canReadTaxAssessment`, reconcile = `canManageTaxAssessment`.
 */

interface ApiEnvelope<T> {
  success: boolean;
  data: T;
}

export type TributoApuracao = 'IRPJ' | 'CSLL' | 'PIS' | 'COFINS';

export interface MemoriaLinha {
  codigo: string;
  descricao: string;
  valorCents: string;
  fonte: string;
}

export interface TaxAssessment {
  id: string;
  tributo: TributoApuracao;
  periodo: string;
  modo: string;
  codigoReceita: string;
  baseCents: string;
  devidoCents: string;
  deducoesCents: string;
  aPagarCents: string;
  saldoNegativoCents: string;
  diferencaPostergadaCents: string;
  status: 'CONFIRMED' | 'SUPERSEDED';
  supersedesId: string | null;
  provisaoPendente: boolean;
  tabelaVersao: string;
  parametrosSha256: string | null;
  avisoParametroLegal: string | null;
  /** O que a pessoa informou ao confirmar. `null` na apuração sem entrada gravada. */
  entradaInformada: Record<string, unknown> | null;
  memoria: MemoriaLinha[];
  confirmedAt: string;
}

/** O que os clientes retiveram no período e ainda não foi deduzido. Sugestão: não entra no cálculo nem se grava sozinha. */
export interface RetencaoSugerida {
  tributo: 'IRPJ' | 'CSLL';
  tipo: 'IRRF' | 'CSLL_RETIDA';
  valorCents: string;
  jaDeduzidoCents: string;
  ids: string[];
}

/** Espelho de `TaxAssessmentPreviewLinha` do BE: a apuração antes de existir. */
export type TaxAssessmentPreviewLinha = Omit<
  TaxAssessment,
  'id' | 'status' | 'supersedesId' | 'provisaoPendente' | 'confirmedAt' | 'parametrosSha256' | 'avisoParametroLegal' | 'entradaInformada'
>;

export interface TaxAssessmentPreview {
  irpj: TaxAssessmentPreviewLinha;
  csll: TaxAssessmentPreviewLinha;
  provisaoContasConfiguradas: boolean;
  avisos: string[];
  retencoesSugeridas: RetencaoSugerida[];
}

/** As 2 gravadas + os períodos seguintes que a substituição derrubou. */
export interface TaxAssessmentConfirmation {
  irpj: TaxAssessment;
  csll: TaxAssessment;
  reconfirmar: string[];
}

const enc = encodeURIComponent;

export const taxAssessmentsService = {
  /** Lista do ano (X7 + X8, vivas e substituídas quando `status` é omitido). */
  async list(query: TaxAssessmentListQueryInput): Promise<TaxAssessment[]> {
    const p = new URLSearchParams({ unitId: query.unitId, anoCalendario: String(query.anoCalendario) });
    if (query.periodo) p.set('periodo', query.periodo);
    if (query.tributo) p.set('tributo', query.tributo);
    if (query.status) p.set('status', query.status);
    return (await apiClient.get<ApiEnvelope<TaxAssessment[]>>(`/accounting/tax-assessments?${p.toString()}`)).data;
  },

  /** Detalhe com a memória de cálculo. */
  async get(id: string, query: TaxAssessmentScopeQueryInput): Promise<TaxAssessment> {
    return (await apiClient.get<ApiEnvelope<TaxAssessment>>(`/accounting/tax-assessments/${enc(id)}?unitId=${enc(query.unitId)}`)).data;
  },

  /** Prévia de IRPJ + CSLL do período; não grava. Quem chama mostra o erro (`silent`). */
  async preview(body: TaxAssessmentPreviewInput): Promise<TaxAssessmentPreview> {
    return (await apiClient.post<ApiEnvelope<TaxAssessmentPreview>>('/accounting/tax-assessments/preview', body, { silent: true })).data;
  },

  /** Confirma pelo valor da prévia (`expectedAPagarCents`); com `supersedesIds`, substitui as vivas do período. */
  async confirm(body: TaxAssessmentConfirmInput): Promise<TaxAssessmentConfirmation> {
    return (await apiClient.post<ApiEnvelope<TaxAssessmentConfirmation>>('/accounting/tax-assessments', body, { silent: true })).data;
  },

  /** Reconcilia a provisão pendente (idempotente no BE). */
  async reconcileProvisao(id: string, body: TaxAssessmentScopeQueryInput): Promise<TaxAssessment> {
    return (await apiClient.post<ApiEnvelope<TaxAssessment>>(`/accounting/tax-assessments/${enc(id)}/provisao`, body)).data;
  },
};
