/**
 * BE-INCR-DP-CONVENCAO PR-1 (§2.1 itens 2 e 3) — DTOs de `/api/dp/estabelecimento-convencoes` e
 * `/api/dp/repis-certificados`. `.strict()`; o `unitId` resolve o escopo e é o estabelecimento do registro. Convenção e
 * tipo não mudam por PATCH: apaga-se e cadastra-se de novo. Os updates não têm `.default()`.
 */
import { z } from 'zod';
import { problemasDoCertificado, REPIS_MOTIVOS_SO_PISO, REPIS_TIPOS } from '../models/cadastros';
import { DateOnlySchema } from '../models/vigencia';

const unitId = z.string().min(1);
const fonte = z.string().trim().min(3).max(500);
const texto = (max: number) => z.string().trim().min(1).max(max);
const naoVazio = (o: Record<string, unknown>) => Object.keys(o).some((k) => k !== 'unitId' && o[k] !== undefined);
const vigenciaOk = (v: { vigenteDesde?: string; vigenteAte?: string | null }) =>
  !v.vigenteDesde || !v.vigenteAte || v.vigenteAte >= v.vigenteDesde;

// ── convenção do estabelecimento ─────────────────────────────────────────────────────────────────────────────────────
/** `convencaoId` ou `motivoNenhuma` (nenhuma convenção se aplica, F-CCT-4 a), exatamente um. Sem `vigenteAte` ⇒ o fim da convenção. */
export const CreateEstabelecimentoConvencaoSchema = z
  .object({
    unitId,
    convencaoId: z.string().cuid().optional(),
    motivoNenhuma: texto(500).optional(),
    vigenteDesde: DateOnlySchema,
    vigenteAte: DateOnlySchema.nullable().optional(),
    fonte,
  })
  .strict()
  .refine((o) => (o.convencaoId === undefined) !== (o.motivoNenhuma === undefined), 'informe convencaoId ou motivoNenhuma, um só')
  .refine(vigenciaOk, 'vigenteAte < vigenteDesde');
export const UpdateEstabelecimentoConvencaoSchema = z
  .object({ unitId, vigenteDesde: DateOnlySchema.optional(), vigenteAte: DateOnlySchema.nullable().optional(), fonte: fonte.optional() })
  .strict()
  .refine(naoVazio, 'nada a alterar')
  .refine(vigenciaOk, 'vigenteAte < vigenteDesde');
export type CreateEstabelecimentoConvencaoInput = z.infer<typeof CreateEstabelecimentoConvencaoSchema>;
export type UpdateEstabelecimentoConvencaoInput = z.infer<typeof UpdateEstabelecimentoConvencaoSchema>;

// ── certificado REPIS ────────────────────────────────────────────────────────────────────────────────────────────────
const certificado = {
  identificacao: texto(200),
  vigenteDesde: DateOnlySchema,
  vigenteAte: DateOnlySchema, // obrigatório: o certificado vence
  fonte,
};
const porTipo = {
  adotaHoraExtraReduzida: z.boolean().optional(),
  adotaAdicionalTempoReduzido: z.boolean().optional(),
  motivoSoPiso: z.enum(REPIS_MOTIVOS_SO_PISO).optional(),
  beneficioConcedido: texto(1000).nullable().optional(),
  certidaoBeneficio: texto(500).nullable().optional(),
  termoRtDesde: DateOnlySchema.nullable().optional(),
  termoRtAte: DateOnlySchema.nullable().optional(),
};
export const CreateRepisCertificadoSchema = z
  .object({ unitId, convencaoId: z.string().cuid(), tipo: z.enum(REPIS_TIPOS), ...certificado, ...porTipo })
  .strict()
  .superRefine((c, ctx) => {
    for (const { campo, mensagem } of problemasDoCertificado(c)) ctx.addIssue({ code: 'custom', path: [campo], message: mensagem });
  });
/** O que o tipo exige é conferido no serviço, sobre o registro já com a alteração. */
export const UpdateRepisCertificadoSchema = z
  .object({ unitId, ...certificado, ...porTipo })
  .partial({ identificacao: true, vigenteDesde: true, vigenteAte: true, fonte: true })
  .strict()
  .refine(naoVazio, 'nada a alterar')
  .refine(vigenciaOk, 'vigenteAte < vigenteDesde');
/** §2.1 item 3 — a data desde a qual o regime volta a ser o geral, informada por pessoa, com o motivo. */
export const DesenquadrarRepisSchema = z.object({ unitId, desde: DateOnlySchema, motivo: texto(500) }).strict();
export type CreateRepisCertificadoInput = z.infer<typeof CreateRepisCertificadoSchema>;
export type UpdateRepisCertificadoInput = z.infer<typeof UpdateRepisCertificadoSchema>;
export type DesenquadrarRepisInput = z.infer<typeof DesenquadrarRepisSchema>;
