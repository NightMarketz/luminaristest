import { z } from 'zod';

/** Estados da tarefa (ADR-HARNESS §2.4). Finais: `DONE` e `CANCELLED`. */
export const Estado = z.enum([
  'INTAKE', 'SPEC_LOCKED', 'PLAN_APPROVED', 'BUILDING', 'STATIC_GATES', 'RED_TEAM', 'MERGE_QUEUE', 'E2E_LOCAL',
  'EVIDENCE_READY', 'HUMAN_SIGNOFF', 'DONE', 'BLOCKED_AMBIGUITY', 'CIRCUIT_BREAKER_TRIPPED', 'FAST_TRACK_HOTFIX',
  'CANCELLED',
]);
export type Estado = z.infer<typeof Estado>;
