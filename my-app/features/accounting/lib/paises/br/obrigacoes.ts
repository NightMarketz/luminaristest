/**
 * Catálogo da instância Brasil para a aba "Calendário fiscal" (FE-INCR-AGENDA-FISCAL PR-2). Os componentes não conhecem
 * código de país: tipo, registro próprio, destino de pendência e formato de período saem daqui.
 */
/** As abas para onde uma pendência leva: subconjunto das `Tab` da contabilidade (o `AccountingView` confere no tsc). */
export type AbaDestino = 'periodos' | 'pendencias' | 'apuracao' | 'compliance' | 'perfil-fiscal';

export interface ObrigacaoUi {
  tipo: 'PAGAMENTO' | 'DECLARACAO';
  /** O servidor conclui a obrigação por um registro dela (`ownRecordState`), sem marcação de pessoa. */
  registroProprio: boolean;
  /** `false` = o servidor recusa marcar e dispensar à mão (`TAX_OBLIGATION_HAS_OWN_RECORD`). */
  aceitaMarcacao: boolean;
  /** Onde se faz o registro próprio, para a que não aceita marcação. */
  registrarEm?: { aba: AbaDestino; chave: string; texto: string };
  /** O cálculo recebe dados que só a pessoa tem (deduções, modo do mês, estimativas pagas). */
  entrada?: 'IRPJ_CSLL';
}

const pagamento: ObrigacaoUi = { tipo: 'PAGAMENTO', registroProprio: false, aceitaMarcacao: true };
const declaracao: ObrigacaoUi = { tipo: 'DECLARACAO', registroProprio: false, aceitaMarcacao: true };

export const OBRIGACOES_UI: Readonly<Record<string, ObrigacaoUi>> = {
  DAS: { tipo: 'PAGAMENTO', registroProprio: true, aceitaMarcacao: false, registrarEm: { aba: 'apuracao', chave: 'registerDas', texto: 'Registrar o DAS' } },
  DARF_IRPJ: { ...pagamento, entrada: 'IRPJ_CSLL' },
  DARF_CSLL: { ...pagamento, entrada: 'IRPJ_CSLL' },
  PIS: pagamento,
  COFINS: pagamento,
  CBS: pagamento,
  IBS: pagamento,
  DCTFWEB: declaracao,
  REINF: { tipo: 'DECLARACAO', registroProprio: true, aceitaMarcacao: true },
  ECD: declaracao,
  ECF: declaracao,
  DEFIS: declaracao,
  PGDAS_D_ANUAL: declaracao,
  DASN_SIMEI: declaracao,
};

/**
 * Família da confirmação automática de cada obrigação (`family`/`obligations` dos tratadores do servidor). Só as que a
 * política aceita (`FAMILIAS_POLITICA_BR`): nas demais não há o que o sistema confirme nem lance.
 */
export const FAMILIA_DA_OBRIGACAO: Readonly<Record<string, string>> = {
  DAS: 'SIMPLES',
  DARF_IRPJ: 'IRPJ_CSLL',
  DARF_CSLL: 'IRPJ_CSLL',
  PIS: 'PIS_COFINS',
  COFINS: 'PIS_COFINS',
  CBS: 'IBS_CBS',
  IBS: 'IBS_CBS',
};

/**
 * Aba onde a pessoa resolve cada pendência. `null` = sem atalho: nenhuma tela resolve (ou a que resolve vem em PR
 * seguinte), e o detalhe do servidor é o que orienta.
 */
export const DESTINO_DA_PENDENCIA: Readonly<Record<string, AbaDestino | null>> = {
  NO_PROFILE_FOR_YEAR: null,
  UNIT_NOT_DEFINED: null,
  YEAR_NOT_CLOSED: 'periodos',
  PENDING_SALES: 'pendencias',
  PREVIOUS_PERIOD_PENDING: 'apuracao',
  LEGAL_PARAMETER_MISSING: null,
  PROVISION_ACCOUNTS_MISSING: null,
  TETO_PRESUMIDO_EXCEDIDO: null,
  LALUR_PARTE_B: 'compliance',
  CBS_REFERENCIA_PROVISORIA: null,
  PERFIL_EMPRESA_INCOMPLETO: null,
  PERFIL_UNIDADE_INCOMPLETO: 'perfil-fiscal',
  MOVIMENTO_EM_OUTRA_UNIDADE: null,
  REGIME_DE_CAIXA: null,
  REGIME_SEM_APURACAO: null,
  ENTRADA_DA_APURACAO_INVALIDA: null,
  REGRA_NAO_REGULAMENTADA: null,
  REINF_SEM_CNPJ_DECLARANTE: null,
  REINF_SEM_CONTATO: null,
  SPED_SEM_GERACAO_ANTERIOR: 'compliance',
  SPED_ENTRADA_INVALIDA: 'compliance',
  SPED_MAIS_DE_UMA_UNIDADE: 'compliance',
  REINF_CLASSTRIB_PENDENTE: null,
  REINF_ECD_INDEFINIDA: null,
  REINF_SEM_EVENTO_GERAVEL: null,
  REINF_ENTRADA_INVALIDA: null,
  REINF_FATOS_ESTORNADOS: null,
  MIT_APURACAO_PENDENTE: 'apuracao',
  MIT_SEM_DEBITO: null,
  MIT_LC224_LIMINAR: null,
  MIT_CADASTRO_INCOMPLETO: null,
  MEI_CADASTRO_INCOMPLETO: 'perfil-fiscal',
};

type Traduz = (key: string, fallback: string, values?: Record<string, string>) => string;

/** `AAAA-MM`, `AAAA-T0n`, `AAAA-A00..A12`, `AAAA-13` (13º) e `AAAA`; outro formato aparece como veio. */
export function formatarPeriodo(periodo: string, t: Traduz): string {
  const [, ano, resto] = /^(\d{4})(?:-(.+))?$/.exec(periodo) ?? [];
  if (!ano) return periodo;
  if (!resto) return ano;
  if (/^(0[1-9]|1[0-2])$/.test(resto)) return `${resto}/${ano}`;
  if (resto === '13') return t('taxObligations.period.thirteenth', '13º de {{ano}}', { ano });
  const trimestre = /^T0([1-4])$/.exec(resto)?.[1];
  if (trimestre) return t('taxObligations.period.quarter', '{{n}}º trimestre de {{ano}}', { n: trimestre, ano });
  if (resto === 'A00') return t('taxObligations.period.annualAdjustment', 'Ajuste anual de {{ano}}', { ano });
  const mes = /^A(0[1-9]|1[0-2])$/.exec(resto)?.[1];
  return mes ? t('taxObligations.period.estimate', '{{mes}}/{{ano}} (estimativa)', { mes, ano }) : periodo;
}
