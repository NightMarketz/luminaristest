import { z } from 'zod';
import { DUE_STATUSES, OCCURRENCE_STATES } from '../models/complianceCycle';
import { isValidDateOnly } from '../../platform/public/dates';

/**
 * BE-INCR-CICLO-FISCAL PR-1 (nó CICLO-FISCAL, BRIEF item 11) — a leitura do calendário de obrigações da PJ. Chaves em inglês
 * e códigos de país como texto (F-PBA-1 a). `unitId` só resolve escopo e policy, como nas rotas vizinhas da PJ: a lista é
 * da PJ inteira.
 */
export const TaxObligationListQuerySchema = z
  .object({
    unitId: z.string().min(1),
    year: z.coerce.number().int().min(2025).max(2100),
    state: z.enum(OCCURRENCE_STATES).optional(),
    until: z.string().refine(isValidDateOnly, 'until deve ser uma data real YYYY-MM-DD').optional(), // dueDate <= until
  })
  .strict();
export type TaxObligationListQuery = z.infer<typeof TaxObligationListQuerySchema>;

const Cents = z.string().regex(/^-?\d+$/);

/** O código é do centro ou do país; cada lado declara os seus, e o DTO não os enumera. */
export const PrerequisiteSchema = z.object({ code: z.string().min(1).max(64), detail: z.string().max(500) }).strict();

export const OccurrencePreviewSchema = z
  .object({
    taxes: z.record(z.string(), z.object({ baseCents: Cents.nullable(), dueCents: Cents, payableCents: Cents }).strict()),
    parametersSha256: z.string().length(64),
    notices: z.array(z.object({ code: z.string(), detail: z.string(), blocking: z.boolean() }).strict()),
    calculatedAt: z.string().datetime(),
  })
  .strict();

export const TaxObligationViewSchema = z
  .object({
    id: z.string(),
    obligation: z.string(),
    period: z.string(),
    dueDate: z.string(),
    dueRule: z.string(),
    dueSource: z.string(),
    state: z.enum(OCCURRENCE_STATES),
    dueStatus: z.enum(DUE_STATUSES).nullable(), // null em estado final
    businessDaysToDue: z.number().int(),
    prerequisites: z.array(PrerequisiteSchema),
    preview: OccurrencePreviewSchema.nullable(),
    sourceType: z.string().nullable(),
    sourceId: z.string().nullable(),
    notice: z.string().nullable(),
    marked: z.boolean(), // uma pessoa a marcou, e pode desfazer
    informedInput: z.record(z.string(), z.unknown()).nullable(), // o que a pessoa informou para o cálculo
  })
  .strict();
export type TaxObligationView = z.infer<typeof TaxObligationViewSchema>;

/** Item 13 — o corpo de reprocessar e de desfazer a marcação: `unitId` resolve escopo e policy. */
export const TaxObligationScopeSchema = z.object({ unitId: z.string().min(1) }).strict();

/** Nó AGENDA-FISCAL, PR-1 — o que a passada da empresa fez. `failures` 1 = alguma etapa falhou, e a passada seguinte a refaz. */
export const ComplianceCycleRunResultSchema = z
  .object({
    materialized: z.number().int(),
    previews: z.number().int(),
    awaiting: z.number().int(),
    confirmed: z.number().int(),
    completed: z.number().int(),
    files: z.number().int(),
    unchanged: z.number().int(),
    failures: z.number().int(),
  })
  .strict();
export type ComplianceCycleRunResult = z.infer<typeof ComplianceCycleRunResultSchema>;

/** Item 14 — a pessoa marca o que cumpriu fora do sistema (entregue ou pago) ou dispensa a obrigação com motivo. */
export const TaxObligationMarkSchema = z
  .object({
    unitId: z.string().min(1),
    state: z.enum(['COMPLETED', 'WAIVED']),
    kind: z.enum(['FILED', 'PAID', 'WAIVED']),
    receipt: z.string().trim().min(1).max(120).optional(),
    reason: z.string().trim().min(1).max(500).optional(),
  })
  .strict()
  .superRefine((v, ctx) => {
    const issue = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message });
    if ((v.state === 'WAIVED') !== (v.kind === 'WAIVED')) issue('kind', 'kind WAIVED vai com state WAIVED; FILED e PAID vão com COMPLETED.');
    if (v.state === 'WAIVED' && !v.reason) issue('reason', 'Informe o motivo da dispensa da obrigação.');
    if (v.state !== 'WAIVED' && v.reason !== undefined) issue('reason', 'O motivo só cabe na dispensa.');
    if (v.kind !== 'FILED' && v.receipt !== undefined) issue('receipt', 'O recibo só cabe na entrega (FILED).');
  });
export type TaxObligationMark = z.infer<typeof TaxObligationMarkSchema>;

/** Item 15 — `input` é conferido pelo tratador do país, com o schema da prévia da família; o centro só exige um objeto. */
export const TaxObligationInputSchema = z.object({ unitId: z.string().min(1), input: z.record(z.string(), z.unknown()) }).strict();
