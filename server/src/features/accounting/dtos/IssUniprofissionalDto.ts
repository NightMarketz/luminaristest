import { z } from 'zod';
import { isValidDateOnly } from '../models/dates';
import { REQUISITOS_SUP } from '../models/issFixoSup';

/**
 * EFICIENCIA-FISCAL PR-5 (BRIEF itens 28 e 29; ADR §7 `IssUniprofissionalSimulacaoSchema`; F-EF-12 a; lacuna 3 do dono, 28/10) —
 * enquadramento da unidade no ISS fixo da sociedade uniprofissional (SUP) e a simulação do ano. `.strict()`.
 * O enquadramento só existe com documento: inscrição municipal no regime ou decisão judicial (P-EF-8: limitada em SP exige
 * amparo judicial). POST sem PUT: encerrar a vigência = apagar e cadastrar de novo.
 */
const dateOnly = (field: string) => z.string().refine(isValidDateOnly, `${field} deve ser uma data real YYYY-MM-DD`);

export const DOCUMENTOS_SUP = ['INSCRICAO_MUNICIPAL', 'DECISAO_JUDICIAL'] as const;

export const IssUniprofissionalEnquadramentoCreateSchema = z
  .object({
    unitId: z.string().min(1),
    codMun: z.string().regex(/^\d{7}$/, 'codMun = código IBGE de 7 dígitos'),
    subitem: z.string().regex(/^\d{2}\.\d{2}$/, 'subitem = NN.NN da lista de serviços'),
    profissionaisHabilitados: z.number().int().min(1).max(10_000),
    documentoTipo: z.enum(DOCUMENTOS_SUP),
    sourceDocumentId: z.string().min(1),
    vigenteDesde: dateOnly('vigenteDesde'),
    vigenteAte: dateOnly('vigenteAte').nullable().default(null),
  })
  .strict()
  .refine((v) => v.vigenteAte === null || v.vigenteAte >= v.vigenteDesde, { message: 'vigenteAte antes de vigenteDesde', path: ['vigenteAte'] });
export type IssUniprofissionalEnquadramentoInput = z.infer<typeof IssUniprofissionalEnquadramentoCreateSchema>;

export const IssUniprofissionalScopeQuerySchema = z.object({ unitId: z.string().min(1) }).strict();
export const IssUniprofissionalIdParamSchema = z.object({ id: z.string().min(1) }).strict();

/** GET /api/accounting/simulacoes/iss-uniprofissional?unitId=&ano=[&profissionais=&subitem=] — sem eles, usa o enquadramento vigente. */
export const IssUniprofissionalSimulacaoQuerySchema = z
  .object({
    unitId: z.string().min(1),
    ano: z.coerce.number().int().gte(2025).lte(2100),
    profissionais: z.coerce.number().int().min(1).max(10_000).optional(),
    subitem: z.string().regex(/^\d{2}\.\d{2}$/).optional(),
  })
  .strict();
export type IssUniprofissionalSimulacaoQuery = z.infer<typeof IssUniprofissionalSimulacaoQuerySchema>;

const centsStr = z.string().regex(/^-?\d+$/);
export const IssUniprofissionalSimulacaoSchema = z
  .object({
    ano: z.number().int(),
    codMun: z.string(),
    regime: z.string(),
    issFaturamentoCents: centsStr,
    issFixoCents: centsStr.nullable(),
    profissionais: z.number().int().nullable(),
    economiaCents: centsStr.nullable(),
    checklist: z.array(z.object({ requisito: z.enum(REQUISITOS_SUP), atendido: z.boolean().nullable(), fonte: z.string() }).strict()),
    avisos: z.array(z.string()),
    parametrosSha256: z.string(),
  })
  .strict();
export type IssUniprofissionalSimulacaoView = z.infer<typeof IssUniprofissionalSimulacaoSchema>;
