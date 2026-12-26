import { z } from 'zod';
import { COUNTERPARTY_NAME_MAX_LENGTH, COUNTERPARTY_TYPES, normalizeTaxId } from '../models/Counterparty.model';
import { queryBoolean } from './queryPrimitives';
import { REGIME_CODE_MSG, REGIME_CODE_RE } from '../models/registrationVocabulary';

/**
 * CounterpartyDto — Contraparte (INCR-COUNTERPARTY / A1) request schemas. A counterparty is a
 * classification/identity record: NO money, NO dates, so there is no MAX_CENTS / date-only concern
 * here. Os schemas de CORPO são `.strict()` (campo com typo é 400, não descarte silencioso); os de
 * QUERY não são — ver o levantamento no PR que introduziu o `queryPrimitives`.
 *
 * `type` is the SUPPLIER/CUSTOMER discriminator; `name` is the display value — `.trim()`'d at the
 * edge (BRIEF-W2-A comp. 2/5) so the `.max(COUNTERPARTY_NAME_MAX_LENGTH)` check runs on the TRIMMED
 * value (leading/trailing padding no longer counts toward the limit). The business key moved from
 * `name` to the derived `nameNormalized` (`[userId,unitId,type,nameNormalized]`, enforced at the DB +
 * mapped to a ValidationError in the service) — this DTO does not compute `nameNormalized` itself,
 * that stays a service-layer concern (not duplicated here, per the reuse gate). `taxId` is OPTIONAL,
 * normalized (mask stripped, uppercase; letters of an alphanumeric CNPJ preserved — BE-INCR-CNPJ-ALFA) via the SAME `normalizeTaxId` the model exposes (not re-implemented here) —
 * no checksum, no fixed length (fork F-W2A-4). `ref` is an OPTIONAL scoped link to a DynamicTable row
 * (plain string, not a FK).
 */

/** PAIS-NA-BORDA F5 P5: aqui só a sintaxe; se o regime existe, o serviço confere (400 `REGIME_CONTRAPARTE_DESCONHECIDO`). */
const regimeTributario = z.string().regex(REGIME_CODE_RE, REGIME_CODE_MSG);

/** @openapi
 * components:
 *   schemas:
 *     CreateCounterpartyInput:
 *       type: object
 *       required: [unitId, type, name]
 *       properties:
 *         unitId: { type: string }
 *         type:   { type: string, enum: [SUPPLIER, CUSTOMER], description: "Fornecedor (AP) ou cliente (AR)" }
 *         name:   { type: string, description: "Nome de exibição — a chave de negócio é o nameNormalized derivado (trim + fold de caixa + colapso de espaços)" }
 *         taxId:  { type: string, description: "CPF/CNPJ opcional, normalizado (máscara removida; CPF só-dígitos; CNPJ alfanumérico preservado em maiúsculas — BE-INCR-CNPJ-ALFA) — discriminador informacional, fora da chave de unicidade" }
 *         ref:    { type: string, description: "Ref opcional escopada a uma linha de DynamicTable (não é FK)" }
 *         regimeTributario: { type: string, enum: [SIMPLES, MEI, PRESUMIDO, REAL, ARBITRADO, PF, COOPERATIVA, EXTERIOR], description: "RETENCOES-FONTE item 5 — regime da contraparte para as retenções; PF exige CPF" }
 *         declaracaoOptanteDocumentId: { type: string, description: "SourceDocument da declaração de optante do Simples (mesmo escopo)" }
 */
export const CreateCounterpartySchema = z
  .object({
    unitId: z.string().min(1),
    type: z.enum(COUNTERPARTY_TYPES),
    name: z
      .string()
      .trim()
      .min(1)
      .max(COUNTERPARTY_NAME_MAX_LENGTH),
    taxId: z
      .string()
      .transform((v) => normalizeTaxId(v))
      .optional(),
    ref: z.string().min(1).optional(),
    // RETENCOES-FONTE PR-1 (item 5; F-RET-5 a): a coerência com o taxId (PF ⇒ CPF) roda no serviço, com o taxId normalizado.
    regimeTributario: regimeTributario.optional(),
    declaracaoOptanteDocumentId: z.string().min(1).optional(),
  })
  .strict();

/** @openapi
 * components:
 *   schemas:
 *     SetCounterpartyRegimeInput:
 *       type: object
 *       required: [unitId, regimeTributario]
 *       properties:
 *         unitId: { type: string }
 *         regimeTributario: { type: string, nullable: true, enum: [SIMPLES, MEI, PRESUMIDO, REAL, ARBITRADO, PF, COOPERATIVA, EXTERIOR] }
 *         declaracaoOptanteDocumentId: { type: string, nullable: true }
 */
/**
 * RETENCOES-FONTE PR-1 (item 5) — comando que grava o regime e a declaração de optante de uma contraparte que já existe
 * (as criadas pelo AP/AR não passam pelo POST). `null` limpa. Sem `.partial()` (memória Zod 4): os dois campos vão juntos.
 */
export const SetCounterpartyRegimeSchema = z
  .object({
    unitId: z.string().min(1),
    regimeTributario: regimeTributario.nullable(),
    declaracaoOptanteDocumentId: z.string().min(1).nullable().optional(),
  })
  .strict();

/** @openapi
 * components:
 *   schemas:
 *     ArchiveCounterpartyInput:
 *       type: object
 *       required: [unitId]
 *       properties:
 *         unitId: { type: string }
 */
export const ArchiveCounterpartySchema = z
  .object({
    unitId: z.string().min(1),
  })
  .strict();

/** @openapi
 * components:
 *   schemas:
 *     ListCounterpartiesQuery:
 *       type: object
 *       required: [unitId]
 *       properties:
 *         unitId:          { type: string }
 *         type:            { type: string, enum: [SUPPLIER, CUSTOMER] }
 *         includeArchived: { type: boolean }
 */
export const ListCounterpartiesQuerySchema = z.object({
  unitId: z.string().min(1),
  type: z.enum(COUNTERPARTY_TYPES).optional(),
  // queryBoolean, não z.coerce.boolean(): `?includeArchived=false` devolvia as arquivadas.
  includeArchived: queryBoolean(),
});

/** Query DTO for GET /counterparties/:id — unitId required. */
export const CounterpartyScopeQuerySchema = z.object({
  unitId: z.string().min(1),
});

export type CreateCounterpartyInput = z.infer<typeof CreateCounterpartySchema>;
export type ArchiveCounterpartyInput = z.infer<typeof ArchiveCounterpartySchema>;
export type SetCounterpartyRegimeInput = z.infer<typeof SetCounterpartyRegimeSchema>;
export type ListCounterpartiesQueryInput = z.infer<typeof ListCounterpartiesQuerySchema>;
export type CounterpartyScopeQueryInput = z.infer<typeof CounterpartyScopeQuerySchema>;

/** Type guard for CreateCounterpartyInput. */
export function isCreateCounterpartyInput(obj: unknown): obj is CreateCounterpartyInput {
  return CreateCounterpartySchema.safeParse(obj).success;
}
