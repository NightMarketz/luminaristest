import type { PerfilParaObrigacoes } from '../../../models/obrigacoesPorRegime';
import type { PerfilPeriodos } from './periodosEsperados';

/**
 * BE-INCR-CICLO-FISCAL PR-0 (nó CICLO-FISCAL) — os códigos brasileiros do ciclo: obrigações, regras de prazo, modalidades e
 * famílias. O centro não os conhece; quem monta o calendário com eles é `domain/ocorrenciasEsperadas.ts`.
 *
 * O PGDAS-D mensal não é ocorrência própria: vence com o DAS (Res. CGSN 140 art. 38 § 2º II) e é o passo humano dela.
 */
export const OBRIGACOES_CICLO = [
  'DAS', 'DARF_IRPJ', 'DARF_CSLL', 'PIS', 'COFINS', 'CBS', 'IBS',
  'DCTFWEB', 'REINF', 'ECD', 'ECF', 'DEFIS', 'PGDAS_D_ANUAL', 'DASN_SIMEI',
] as const;
export type ObrigacaoCiclo = (typeof OBRIGACOES_CICLO)[number];

/**
 * As regras que uma linha `PRAZO_OBRIGACAO` pode ter (`vencimentoDe` calcula cada uma). `…_BANCARIO_…` é a do DARF: não
 * vence no último dia útil do ano (Res. CMN 4.880 art. 3º; dossiê `prazo-pagamento-31-12`), e a entrega de declaração vence.
 * `DATA_DA_LINHA` = prorrogação: a linha traz a data em `valorJson.data`, no lugar do `valorTexto`.
 */
export const REGRAS_PRAZO = [
  'DIA_20_ADIA', 'DIA_25_ANTECIPA', 'DIA_15_ADIA', 'DIA_15_2O_MES_POS_TRIMESTRE_ADIA',
  'ULTIMO_DIA_UTIL_MES_SEGUINTE', 'ULTIMO_DIA_UTIL_BANCARIO_MES_SEGUINTE', 'ULTIMO_DIA_UTIL_MARCO_ANO_SEGUINTE',
  'ULTIMO_DIA_UTIL_JUNHO_ANO_SEGUINTE', 'ULTIMO_DIA_UTIL_JULHO_ANO_SEGUINTE',
  'DATA_FIXA_31_MARCO_ANO_SEGUINTE', 'DATA_FIXA_ULTIMO_DIA_MAIO', 'JANELA_JAN_MAR', 'DIA_20_DEZEMBRO_ANTECIPA',
  'ULTIMO_DIA_UTIL_JUNHO_OU_MES_SEGUINTE', 'ULTIMO_DIA_UTIL_JULHO_OU_3O_MES_SEGUINTE', 'DATA_FIXA_30_JUNHO_OU_FIM_DO_MES_SEGUINTE', 'DATA_DA_LINHA',
] as const;
export type RegraPrazo = (typeof REGRAS_PRAZO)[number];

export type ModalidadePrazo = 'MENSAL' | 'MENSAL_MEI' | 'TRIMESTRAL' | 'ESTIMATIVA' | 'AJUSTE_ANUAL' | 'ISENTOS_TRIMESTRAL' | 'ANUAL' | 'SITUACAO_ESPECIAL';

/**
 * Os pares obrigação × modalidade que têm linha em `PRAZO_OBRIGACAO` (chave × discriminador). CBS e IBS ficam fora: o
 * prazo deles já é a linha `IBS_CBS/<tributo>/VENCIMENTO`, e um prazo não pode ter duas fontes.
 */
export const MODALIDADES_DA_OBRIGACAO: Readonly<Record<Exclude<ObrigacaoCiclo, 'CBS' | 'IBS'>, readonly ModalidadePrazo[]>> = {
  DAS: ['MENSAL', 'MENSAL_MEI'],
  DARF_IRPJ: ['TRIMESTRAL', 'ESTIMATIVA', 'AJUSTE_ANUAL', 'SITUACAO_ESPECIAL'],
  DARF_CSLL: ['TRIMESTRAL', 'ESTIMATIVA', 'AJUSTE_ANUAL', 'SITUACAO_ESPECIAL'],
  PIS: ['MENSAL'],
  COFINS: ['MENSAL'],
  DCTFWEB: ['MENSAL', 'ANUAL'],
  REINF: ['MENSAL', 'ISENTOS_TRIMESTRAL'],
  ECD: ['ANUAL', 'SITUACAO_ESPECIAL'],
  ECF: ['ANUAL', 'SITUACAO_ESPECIAL'],
  DEFIS: ['ANUAL', 'SITUACAO_ESPECIAL'],
  PGDAS_D_ANUAL: ['ANUAL', 'SITUACAO_ESPECIAL'],
  DASN_SIMEI: ['ANUAL', 'SITUACAO_ESPECIAL'],
};
export type ObrigacaoComPrazo = keyof typeof MODALIDADES_DA_OBRIGACAO;

/** Pré-requisitos do Brasil, somados aos `CENTER_PREREQUISITES` (BRIEF item 7). */
export const PRE_REQUISITOS_BR = [
  'TETO_PRESUMIDO_EXCEDIDO', 'LALUR_PARTE_B', 'CBS_REFERENCIA_PROVISORIA',
  'PERFIL_EMPRESA_INCOMPLETO', 'PERFIL_UNIDADE_INCOMPLETO', 'MOVIMENTO_EM_OUTRA_UNIDADE', 'REGIME_DE_CAIXA', 'REGIME_SEM_APURACAO',
  'ENTRADA_DA_APURACAO_INVALIDA', 'REGRA_NAO_REGULAMENTADA',
  'REINF_SEM_CNPJ_DECLARANTE', 'REINF_SEM_CONTATO', 'SPED_SEM_GERACAO_ANTERIOR', 'SPED_ENTRADA_INVALIDA', 'SPED_MAIS_DE_UMA_UNIDADE',
  'REINF_CLASSTRIB_PENDENTE', 'REINF_ECD_INDEFINIDA', 'REINF_SEM_EVENTO_GERAVEL', 'REINF_ENTRADA_INVALIDA', 'REINF_FATOS_ESTORNADOS',
  'MIT_APURACAO_PENDENTE', 'MIT_SEM_DEBITO', 'MIT_LC224_LIMINAR', 'MIT_CADASTRO_INCOMPLETO',
  'MEI_CADASTRO_INCOMPLETO',
] as const;

/** Avisos que os adaptadores do ciclo acrescentam aos dos serviços donos. */
export const AVISOS_CICLO_BR = ['AVISO_DA_APURACAO', 'RETENCAO_NAO_INFORMADA', 'MODO_MENSAL_PRESUMIDO', 'DOCUMENTOS_SEM_GRUPO', 'SALDO_CREDOR_NAO_INFORMADO'] as const;

/** Famílias que a política de confirmação automática aceita (BRIEF item 16). */
export const FAMILIAS_POLITICA_BR = ['IRPJ_CSLL', 'PIS_COFINS', 'IBS_CBS', 'SIMPLES'] as const;

/** O perfil fiscal do ano, reduzido ao que decide o calendário. `codMun` = IBGE do município da matriz (`null` = sem). */
export type PerfilDoAno = PerfilParaObrigacoes & PerfilPeriodos & { codMun: string | null };
