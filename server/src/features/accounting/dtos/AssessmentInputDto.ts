import { z } from 'zod';
import { ELIGIBILITY_STATES } from '../models/regimeEligibility';

/**
 * Blocos de resposta do centro para a entrada etiquetada e a elegibilidade (BE-INCR-EFICIENCIA-FISCAL-EMENDA-MONTADOR-UNICO
 * §5.5, item 4 do PR-0). Chaves em inglês (F-PBA-1 a). Centavos saem como string, a convenção das views (`TaxSimulationDto`).
 *
 * PR-0 só exporta os sub-schemas. Cada um é acoplado ao `CenarioRegimeSchema`/`RegimeSimulacaoSchema` do legado BR no PR que o
 * preenche (`EligibilitySchema` no PR-1; `AssumptionSchema` e `EvidenceGradeSchema` no PR-3; `TieOutRowSchema` no PR-4), para a
 * resposta nunca ter campo obrigatório vazio. O legado BR importa daqui (os helpers de centavos são exportados no PR que os
 * usar); este arquivo nunca importa o legado nem `paises/`.
 */
const centsString = z.string().regex(/^\d+$/);
const signedCentsString = z.string().regex(/^-?\d+$/);

/** Uma premissa declarada (`Assumption` do centro, com `assumedValueCents` como string; `null` = não entrou no cálculo). */
export const AssumptionSchema = z
  .object({
    code: z.string().min(1),
    component: z.string().min(1),
    period: z.string().min(1),
    assumedValueCents: centsString.nullable(),
    reason: z.string().min(1),
  })
  .strict();

export const EligibilityReasonSchema = z
  .object({
    code: z.string().min(1),
    legalBasis: z.string().min(1),
    detail: z.string(),
    effectiveFrom: z.iso.date().nullable(),
    state: z.enum(ELIGIBILITY_STATES),
  })
  .strict();

export const EligibilitySchema = z
  .object({
    state: z.enum(ELIGIBILITY_STATES),
    reasons: z.array(EligibilityReasonSchema),
  })
  .strict();

/** Grau de evidência do cenário: aferido contra a apuração confirmada, só fatos, ou com premissas (F-MU-12 a). */
export const EVIDENCE_GRADES = ['TIED_OUT', 'FACTS_ONLY', 'WITH_ASSUMPTIONS'] as const;
export const EvidenceGradeSchema = z.enum(EVIDENCE_GRADES);

export const TIE_OUT_STATES = ['MATCHES', 'DIVERGES', 'NOT_ASSESSED'] as const;
/** Uma linha da aferição do cenário do regime atual contra a apuração confirmada (F-MU-12 a). */
export const TieOutRowSchema = z
  .object({
    period: z.string().min(1),
    component: z.string().min(1),
    simulatedCents: signedCentsString,
    assessedCents: signedCentsString.nullable(),
    differenceCents: signedCentsString.nullable(),
    state: z.enum(TIE_OUT_STATES),
  })
  .strict();
