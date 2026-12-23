import type { z } from 'zod';
import { AppError, ValidationError } from '../../../../../../lib/errors';
import { LC224_TAXA_MUDA_NO_TRIMESTRE, PARTE_B_ABERTA } from '../../../../models/taxAssessmentCalc';
import type { OccurrencePreview, Prerequisite } from '../../../../models/complianceCycle';
import { brl } from '../../../../models/presumidoTeto';

/**
 * CICLO-FISCAL PR-1 (BRIEF item 7) — os erros nomeados dos serviços donos que são "falta algo do usuário ou da plataforma",
 * e não defeito. Um código que não está aqui sobe e conta como falha da PJ.
 */
const PRE_REQUISITO_DO_ERRO: Readonly<Record<string, string>> = {
  PARAMETRO_LEGAL_AUSENTE: 'LEGAL_PARAMETER_MISSING',
  COMPANY_PROFILE_MISSING: 'NO_PROFILE_FOR_YEAR',
  COMPANY_PROFILE_INCOMPLETE: 'PERFIL_EMPRESA_INCOMPLETO',
  UNIT_PROFILE_INCOMPLETE: 'PERFIL_UNIDADE_INCOMPLETO',
  OTHER_UNIT_HAS_MOVEMENT: 'MOVIMENTO_EM_OUTRA_UNIDADE',
  CASH_BASIS_NOT_SUPPORTED: 'REGIME_DE_CAIXA',
  REGIME_WITHOUT_ASSESSMENT: 'REGIME_SEM_APURACAO',
  IBS_CBS_SIMPLES_MEI: 'REGIME_SEM_APURACAO',
  PROVISION_ACCOUNT_INVALID: 'PROVISION_ACCOUNTS_MISSING',
  ASSESSMENT_INPUT_INVALID: 'ENTRADA_DA_APURACAO_INVALIDA',
  [LC224_TAXA_MUDA_NO_TRIMESTRE]: 'REGRA_NAO_REGULAMENTADA',
  SIMPLES_REGRA_NAO_REGULAMENTADA: 'REGRA_NAO_REGULAMENTADA',
  TAX_ASSESSMENT_ORDER: 'PREVIOUS_PERIOD_PENDING',
  IBS_CBS_ASSESSMENT_ORDER: 'PREVIOUS_PERIOD_PENDING',
  PRESUMIDO_TETO_EXCEDIDO: 'TETO_PRESUMIDO_EXCEDIDO',
  [PARTE_B_ABERTA]: 'LALUR_PARTE_B',
  MEI_ENQUADRAMENTO_NAO_DECLARADO: 'MEI_CADASTRO_INCOMPLETO',
  MEI_OCUPACOES_NAO_DECLARADAS: 'MEI_CADASTRO_INCOMPLETO',
  MEI_OCUPACAO_EXCLUIDA: 'MEI_CADASTRO_INCOMPLETO',
  SIMEI_CNAE_FORA_ANEXO_XI: 'MEI_CADASTRO_INCOMPLETO',
};

export function preRequisitoDoErro(error: unknown): Prerequisite | null {
  if (!(error instanceof AppError)) return null;
  const code = PRE_REQUISITO_DO_ERRO[error.errorCode];
  return code ? { code, detail: error.message } : null;
}

type Aviso = OccurrencePreview['notices'][number];

/** Os serviços donos avisam em texto; quando ele abre com `CODIGO_ASSIM: `, esse é o código. */
export function avisosDe(textos: readonly string[]): Aviso[] {
  return textos.map((texto) => {
    const [prefixo, codigo] = /^([A-Z0-9]+(?:_[A-Z0-9]+)+): /.exec(texto) ?? [];
    return { code: codigo ?? 'AVISO_DA_APURACAO', detail: prefixo ? texto.slice(prefixo.length) : texto, blocking: false };
  });
}

/** Retenção gravada nos recebimentos e fora da conta: o a pagar está maior que o devido até alguém informá-la. */
export const avisoDeRetencao = (tributo: string, valorCents: string): Aviso => ({
  code: 'RETENCAO_NAO_INFORMADA',
  detail: `Há ${brl(BigInt(valorCents))} de ${tributo} retidos nos recebimentos do período que não foram informados na apuração.`,
  blocking: true,
});

/** Dono, 23/12/2026: marcar como paga ou entregue conta como entrega, e daí em diante a rotina só avisa. */
export const AVISO_VALOR_MUDOU_APOS_MARCACAO =
  'O valor desta apuração mudou depois que a obrigação, ou a DCTFWeb do período, foi marcada como paga ou entregue. Confira se falta retificar ou pagar a diferença; se a marcação foi engano, desfaça-a.';

/** Pré-requisito de quem calculou a prévia mas não tem onde lançar a provisão. */
export const contasDaProvisao = (configuradas: boolean): Prerequisite[] =>
  configuradas ? [] : [{ code: 'PROVISION_ACCOUNTS_MISSING', detail: 'Configure as contas da provisão no perfil fiscal da unidade.' }];

/** A unidade da linha confirmada por último (F-CF-10 a). */
export function unidadeDaUltima(linhas: ReadonlyArray<{ unitId: string; confirmedAt: Date }>): string | null {
  return [...linhas].sort((a, b) => b.confirmedAt.getTime() - a.confirmedAt.getTime())[0]?.unitId ?? null;
}

/**
 * Item 15 — a entrada é a da prévia da família sem o que a ocorrência já diz (unidade, ano, período): o schema é o mesmo,
 * completado com esses campos, e eles não se guardam. Vir com um deles ⇒ 400, para não aceitar o que seria ignorado.
 */
export function entradaDaOcorrencia(schema: z.ZodType<object>, daOcorrencia: Record<string, unknown>, raw: unknown): Record<string, unknown> {
  const informado = raw as Record<string, unknown>;
  const repetidas = Object.keys(daOcorrencia).filter((chave) => chave in informado);
  if (repetidas.length > 0) {
    throw new ValidationError(`Estes campos vêm da obrigação e não se informam: ${repetidas.join(', ')}.`, null, 'TAX_OBLIGATION_INPUT_OCCURRENCE_KEY');
  }
  const completo = schema.parse({ ...informado, ...daOcorrencia }) as Record<string, unknown>;
  return Object.fromEntries(Object.entries(completo).filter(([chave]) => !(chave in daOcorrencia)));
}
