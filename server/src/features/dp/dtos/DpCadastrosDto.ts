/**
 * DTOs dos cadastros de estrutura do DP — BE-INCR-DP-F0-F1 item 35 (PR-3): `/api/dp/lotacoes`, `/cargos`, `/jornadas`,
 * `/sindicatos`, `/convencoes` e `/convencoes/:id/parametros`. `.strict()`; o `unitId` resolve o escopo pelo
 * `AccountingScopeResolver` (como `/api/dp/modules`). Os updates são `.partial()` de schemas SEM `.default()` (memória
 * zod4-partial-aplica-default-reseta-campo): campo ausente no PATCH nunca é reescrito.
 */
import { z } from 'zod';
import { isValidCnpj } from '../../../lib/cnpj';
import { MAX_CENTS } from '../../accounting/models/money';
import { CCT_CHAVES, CCT_REGIMES, PISO_ESTADUAL_RESPOSTAS, TP_JORNADA_CODIGOS } from '../models/cadastros';
import { DIAS_SEMANA } from '../models/escala';
import { DateOnlySchema } from '../models/vigencia';

const unitId = z.string().min(1);
const naoVazio = (o: Record<string, unknown>) => Object.keys(o).some((k) => k !== 'unitId' && o[k] !== undefined);
const vigenciaOk = (v: { vigenteDesde?: string; vigenteAte?: string | null }) =>
  !v.vigenteDesde || !v.vigenteAte || v.vigenteAte >= v.vigenteDesde;
const admissaoOk = (v: { admitidoDesde?: string | null; admitidoAte?: string | null }) =>
  !v.admitidoDesde || !v.admitidoAte || v.admitidoAte >= v.admitidoDesde;

/**
 * Lista paginada do DP (FE-INCR-DP PR-0 item 0.1); `limit` com teto (item 35). `q` = nome, matrícula ou código, nunca CPF.
 * O teto de `page` existe para página absurda dar 400 aqui, e não estouro de inteiro no banco.
 */
export const DpListQuerySchema = z
  .object({
    unitId,
    q: z.string().trim().min(1).max(120).optional(),
    page: z.coerce.number().int().min(1).max(1_000_000).default(1),
    limit: z.coerce.number().int().min(1).max(200).default(50),
  })
  .strict();
/** Item 0.2 — a lista de vínculos filtra por trabalhador. */
export const DpVinculoListQuerySchema = DpListQuerySchema.extend({ trabalhadorId: z.string().cuid().optional() });
/** O que a lista usa da query; o `unitId` já virou escopo no controller. */
export type DpListQuery = Omit<z.infer<typeof DpListQuerySchema>, 'unitId'>;
export type DpVinculoListQuery = Omit<z.infer<typeof DpVinculoListQuerySchema>, 'unitId'>;

export const DpParametroIdParamSchema = z.object({ id: z.string().cuid(), parametroId: z.string().cuid() }).strict();

// ── Item 28 — lotação ────────────────────────────────────────────────────────────────────────────────────────────────
const lotacao = {
  codigo: z.string().trim().min(1).max(30), // codLotacao "C 1 1-30" [D09]
  descricao: z.string().trim().min(1).max(200),
};
export const CreateLotacaoSchema = z.object({ unitId, ...lotacao }).strict();
export const UpdateLotacaoSchema = z.object({ unitId, ...lotacao }).partial({ codigo: true, descricao: true }).strict().refine(naoVazio, 'nada a alterar');
export type CreateLotacaoInput = z.infer<typeof CreateLotacaoSchema>;
export type UpdateLotacaoInput = z.infer<typeof UpdateLotacaoSchema>;

// ── Item 29 — cargo ──────────────────────────────────────────────────────────────────────────────────────────────────
const cargo = {
  nome: z.string().trim().min(1).max(120),
  cbo: z.string().regex(/^\d{6}$/, 'CBO = 6 dígitos'), // CBOCargo "C 1 6" [D09]
  // BE-INCR-DP-CONVENCAO §2.1 item 8: resposta do contador sobre o piso estadual, sempre com a fonte.
  pisoEstadualResposta: z.enum(PISO_ESTADUAL_RESPOSTAS).nullable().optional(),
  pisoEstadualFonte: z.string().trim().min(3).max(500).nullable().optional(),
};
/** Resposta e fonte vão juntas: as duas preenchidas, as duas nulas ou as duas ausentes. */
const pisoEstadualOk = (c: { pisoEstadualResposta?: string | null; pisoEstadualFonte?: string | null }) =>
  typeof c.pisoEstadualResposta === typeof c.pisoEstadualFonte && (c.pisoEstadualResposta === null) === (c.pisoEstadualFonte === null);
const PISO_ESTADUAL_MSG = 'pisoEstadualResposta e pisoEstadualFonte vão juntas';
export const CreateCargoSchema = z.object({ unitId, ...cargo }).strict().refine(pisoEstadualOk, PISO_ESTADUAL_MSG);
export const UpdateCargoSchema = z
  .object({ unitId, ...cargo })
  .partial({ nome: true, cbo: true })
  .strict()
  .refine(naoVazio, 'nada a alterar')
  .refine(pisoEstadualOk, PISO_ESTADUAL_MSG);
export type CreateCargoInput = z.infer<typeof CreateCargoSchema>;
export type UpdateCargoInput = z.infer<typeof UpdateCargoSchema>;

// ── Item 30 — jornada ────────────────────────────────────────────────────────────────────────────────────────────────
// BE-INCR-DP-F2 item 68: a escala (diasTrabalho + minutosPorDia) define a jornada; `minutosSemanais` é derivado e, quando
// informado, conferido no serviço (diferente ⇒ 400 DP_ESCALA_IRREGULAR).
const jornada = {
  nome: z.string().trim().min(1).max(120),
  minutosSemanais: z.number().int().positive().max(7 * 24 * 60),
  tipoJornada: z.enum(TP_JORNADA_CODIGOS), // tpJornada do S-2200 [D09]
  descricao: z.string().trim().min(1).max(999).nullable(), // dscJorn "C 1 1-999" [D09]
  diasTrabalho: z
    .array(z.enum(DIAS_SEMANA))
    .min(1)
    .max(7)
    .refine((d) => new Set(d).size === d.length, 'diasTrabalho sem repetição'),
  minutosPorDia: z.number().int().positive().max(24 * 60),
  // BE-INCR-DP-F2 PR-4 (dono, chat, 2026-11-07: "Campo novo na jornada"): `tmpParc` do S-2200 (CLT art. 58-A).
  tempoParcial: z.boolean(),
};
export const CreateJornadaSchema = z
  .object({ unitId, ...jornada, minutosSemanais: jornada.minutosSemanais.optional(), descricao: jornada.descricao.optional(), tempoParcial: jornada.tempoParcial.optional() })
  .strict();
export const UpdateJornadaSchema = z
  .object({ unitId, ...jornada })
  .partial({ nome: true, minutosSemanais: true, tipoJornada: true, descricao: true, diasTrabalho: true, minutosPorDia: true, tempoParcial: true })
  .strict()
  .refine(naoVazio, 'nada a alterar');
export type CreateJornadaInput = z.infer<typeof CreateJornadaSchema>;
export type UpdateJornadaInput = z.infer<typeof UpdateJornadaSchema>;

// ── Item 31 — sindicato ──────────────────────────────────────────────────────────────────────────────────────────────
const sindicato = {
  cnpj: z.string().refine(isValidCnpj, 'CNPJ inválido (14 posições com DV)'),
  nome: z.string().trim().min(1).max(200),
};
export const CreateSindicatoSchema = z.object({ unitId, ...sindicato }).strict();
export const UpdateSindicatoSchema = z.object({ unitId, ...sindicato }).partial({ cnpj: true, nome: true }).strict().refine(naoVazio, 'nada a alterar');
export type CreateSindicatoInput = z.infer<typeof CreateSindicatoSchema>;
export type UpdateSindicatoInput = z.infer<typeof UpdateSindicatoSchema>;

// ── Item 32 — convenção coletiva ─────────────────────────────────────────────────────────────────────────────────────
const convencao = {
  identificacao: z.string().trim().min(1).max(200),
  vigenteDesde: DateOnlySchema,
  vigenteAte: DateOnlySchema.nullable(),
  fonte: z.string().trim().min(3).max(500),
  // BE-INCR-DP-CONVENCAO §2.1 item 1. As duas respostas são obrigatórias e não têm valor pressuposto.
  temTabelaDeJornada: z.boolean(),
  exigeTermoRt: z.boolean(),
  sindicatoPatronalId: z.string().cuid().nullable().optional(),
  dataBaseMes: z.number().int().min(1).max(12).nullable().optional(),
};
export const CreateConvencaoSchema = z
  .object({ unitId, sindicatoId: z.string().cuid(), ...convencao, vigenteAte: convencao.vigenteAte.optional() })
  .strict()
  .refine(vigenciaOk, 'vigenteAte < vigenteDesde');
export const UpdateConvencaoSchema = z
  .object({ unitId, ...convencao })
  .partial({ identificacao: true, vigenteDesde: true, vigenteAte: true, fonte: true, temTabelaDeJornada: true, exigeTermoRt: true })
  .strict()
  .refine(naoVazio, 'nada a alterar')
  .refine(vigenciaOk, 'vigenteAte < vigenteDesde');
export type CreateConvencaoInput = z.infer<typeof CreateConvencaoSchema>;
export type UpdateConvencaoInput = z.infer<typeof UpdateConvencaoSchema>;

// ── Item 33 — parâmetro da convenção ─────────────────────────────────────────────────────────────────────────────────
const parametro = {
  valorInt: z.coerce.bigint().positive().max(BigInt(MAX_CENTS)), // PISO_SALARIAL_CENTS: centavos (teto do 400)
  clausula: z.string().trim().min(1).max(4000),
  vigenteDesde: DateOnlySchema,
  // BE-INCR-DP-CONVENCAO §2.1 itens 4 e 7: fim e função obrigatórios (a única chave é o piso).
  vigenteAte: DateOnlySchema,
  funcao: z.string().trim().min(1).max(500),
  admitidoDesde: DateOnlySchema.nullable().optional(),
  admitidoAte: DateOnlySchema.nullable().optional(),
  instrumento: z.string().trim().min(1).max(200).nullable().optional(),
};
export const CreateConvencaoParametroSchema = z
  .object({
    unitId,
    chave: z.enum(CCT_CHAVES),
    discriminador: z.string().cuid(), // PISO_SALARIAL_CENTS: cargoId (item 33)
    regime: z.enum(CCT_REGIMES), // sem valor pressuposto; não muda por PATCH
    ...parametro,
  })
  .strict()
  .refine(vigenciaOk, 'vigenteAte < vigenteDesde')
  .refine(admissaoOk, 'admitidoAte < admitidoDesde');
export const UpdateConvencaoParametroSchema = z
  .object({ unitId, ...parametro })
  .partial({ valorInt: true, clausula: true, vigenteDesde: true, vigenteAte: true, funcao: true })
  .strict()
  .refine(naoVazio, 'nada a alterar')
  .refine(vigenciaOk, 'vigenteAte < vigenteDesde')
  .refine(admissaoOk, 'admitidoAte < admitidoDesde');
export type CreateConvencaoParametroInput = z.infer<typeof CreateConvencaoParametroSchema>;
export type UpdateConvencaoParametroInput = z.infer<typeof UpdateConvencaoParametroSchema>;
