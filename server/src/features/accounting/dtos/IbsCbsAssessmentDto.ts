import { z } from 'zod';
import { isValidDateOnly } from '../../platform/public/dates';

/**
 * IBS-CBS-2027 PR-2 (BRIEF `docs/accounting/BE-INCR-IBS-CBS-2027-brief.md` §4.2, itens 9, 10, 13) — `.strict()`.
 * `unitId` = unidade lida (escopo/policy + proveniência), como nos DTOs do X7/X8: o resolver de escopo exige a unidade.
 * `anoCalendario` antes do início da apuração ⇒ 400 nomeado (F-IBS-7 b) — Onda 3.2: o marco é a linha
 * `OBRIGACAO_REGIME/IBS_CBS_APURACAO` (`inicioApuracaoIbsCbs`), que um DTO não lê; a recusa mora no serviço, com esta mensagem.
 */
export const IBS_CBS_ANTES_DE_2027 = 'apuração de IBS/CBS começa em 01/2027 — F-IBS-7 (b), dispensa do art. 348 § 1º';

const AnoCalendario = z.number().int();

const PreviewFields = {
  unitId: z.string().min(1),
  anoCalendario: AnoCalendario,
  mes: z.number().int().min(1).max(12),
  tributo: z.enum(['IBS', 'CBS']),
};

export const IbsCbsAssessmentPreviewSchema = z.object(PreviewFields).strict();
export type IbsCbsAssessmentPreviewInput = z.infer<typeof IbsCbsAssessmentPreviewSchema>;

/** `expectedSupersedesId` = o id CONFIRMED vivo do (mês, tributo) que esta substitui, ou null para a 1ª — divergente ⇒ 409. */
export const IbsCbsAssessmentConfirmSchema = z.object({ ...PreviewFields, expectedSupersedesId: z.string().min(1).nullable() }).strict();
export type IbsCbsAssessmentConfirmInput = z.infer<typeof IbsCbsAssessmentConfirmSchema>;

export const IbsCbsAssessmentListQuerySchema = z
  .object({ unitId: z.string().min(1), anoCalendario: z.coerce.number().int() })
  .strict();
export type IbsCbsAssessmentListQuery = z.infer<typeof IbsCbsAssessmentListQuerySchema>;

/** Query do reconcile (item 12) e do resumo (PR-5 item 22): só a unidade do escopo. */
export const IbsCbsAssessmentScopeQuerySchema = z.object({ unitId: z.string().min(1) }).strict();

/**
 * Códigos da memória (BRIEF §4.2) + as linhas da reclassificação do item 12 (RECLASSIFICACAO_*, RECEITA_BRUTA_ATE_APURACAO).
 * PR-3: sai `CREDITOS_NAO_IMPLEMENTADOS_PR3`; entram `ANTECIPACAO_SEM_REDUCAO` (dono 21/10, alíquota cheia + aviso) e
 * `CBS_ALIQUOTA_PROVISORIA` (dono 22/10, taxa provisória só na prévia).
 */
export const MemoriaLinhaIbsCbsKind = z.enum([
  'DEBITO_DOC', 'DIVERGENCIA_DOC', 'VENDA_SEM_DOCUMENTO', 'DOCUMENTOS_SEM_GRUPO',
  'CONFERENCIA_SEM_ALIQUOTA', 'CONFERENCIA_SEM_BASE',
  'RECLASSIFICACAO_SERVICO', 'RECLASSIFICACAO_REVENDA', 'RECEITA_BRUTA_ATE_APURACAO',
  'CREDITO_ENTRADA', 'CREDITO_NAO_APROPRIADO', 'USO_CONSUMO_PESSOAL',
  'ANTECIPACAO_ART10', 'ANTECIPACAO_SEM_REDUCAO', 'ACERTO_ART10', 'PAGAMENTO_INDEVIDO_ART38', 'CBS_ALIQUOTA_PROVISORIA',
  'SPLIT_EXTINCAO',
  'CLASSE_PROVISORIA_P_IBS_4', 'SALDO',
]);

/** Códigos que levam sufixo `_n` (um por documento, nota, pagamento ou consumo). */
const SUFIXO_POR_LINHA = /^(DEBITO_DOC|DIVERGENCIA_DOC|CREDITO_ENTRADA|CREDITO_NAO_APROPRIADO|USO_CONSUMO_PESSOAL|ANTECIPACAO_ART10|ACERTO_ART10|PAGAMENTO_INDEVIDO_ART38|SPLIT_EXTINCAO)_\d+$/;

/** Linha da memória (schema do X7) com o código restrito ao enum (sufixo `_n` por documento). */
export const MemoriaLinhaIbsCbsSchema = z
  .object({
    codigo: z.string().refine((c) => MemoriaLinhaIbsCbsKind.safeParse(c.replace(SUFIXO_POR_LINHA, '$1')).success, { message: 'código de memória fora do enum' }),
    descricao: z.string(),
    valorCents: z.string().regex(/^-?\d+$/),
    fonte: z.string(),
  })
  .strict();
export const MemoriaIbsCbsSchema = z.array(MemoriaLinhaIbsCbsSchema);

/**
 * PR-5 (item 22; BRIEF §4.2 `IbsCbsResumoSchema`) — contrato de saída do resumo. `memoria` entra porque o item 22 a lista
 * ("saldo a recolher por tributo, vencimento, memória"). `vencimento` null = linha de vencimento sem valor publicado (aviso).
 */
export const IbsCbsResumoSchema = z
  .object({
    id: z.string(),
    tributo: z.enum(['IBS', 'CBS']),
    anoCalendario: z.number(),
    mes: z.number(),
    saldoARecolherCents: z.bigint().nonnegative(),
    vencimento: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(isValidDateOnly, 'Data inválida no calendário.').nullable(),
    avisos: z.array(z.string()),
    memoria: MemoriaIbsCbsSchema,
  })
  .strict();
export type IbsCbsResumo = z.infer<typeof IbsCbsResumoSchema>;
