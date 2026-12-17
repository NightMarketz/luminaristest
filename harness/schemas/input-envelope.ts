import { z } from 'zod';

/** BRIEF HARNESS §4.3 (C4): o que o motor entrega a uma tentativa. */
export const InputEnvelope = z.object({
  versao: z.literal(1),
  task_id: z.string().regex(/^(L-\d{8}-\d{6}-[0-9a-f]{4}|[A-Z][A-Z0-9-]*)$/), // G4: lacuna ou nó
  no_id: z.string().optional(),
  lacuna_id: z.string().optional(),
  spec_id: z.string(), // caminho do BRIEF
  spec_hash: z.string().regex(/^[0-9a-f]{64}$/),
  role: z.enum(['planejador', 'implementador', 'revisor-independente', 'classificador', 'gardening',
    'migration-planner', 'integration-adapter', 'incident-triage', 'merge-resolver', 'dependency-auditor',
    'testador-e2e']),
  model: z.string(),
  attempt: z.number().int().min(1),
  max_attempts: z.number().int().min(1), // = limits.despachos_max
  base_sha: z.string().regex(/^[0-9a-f]{40}$/),
  allowed_paths: z.array(z.string()).min(1), // do write_set do nó; nunca digitado
  forbidden_paths: z.array(z.string()), // de harness/paths.json
  token_budget: z.number().int().positive(), // do I2
  regras_jit: z.array(z.string()), // caminhos de regra que o papel lê
  autorizacao: z.string().min(1), // citação literal (ORCH-006)
  contexto: z.array(z.object({ caminho: z.string(), faixas: z.array(z.tuple([z.number(), z.number()])).optional() })),
});
export type InputEnvelope = z.infer<typeof InputEnvelope>;
