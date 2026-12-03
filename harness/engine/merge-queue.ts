import { z } from 'zod';
import { infra } from './erros.ts';
import { type Executor, primeiraLinha } from './processo.ts';

/**
 * `MERGE_QUEUE` (ADR-HARNESS §2.2): o motor OBSERVA o merge feito pelos canais de hoje e nunca mergeia. O `gh` do motor
 * passa por `somenteLeitura`, então um comando que escreva no GitHub não sai daqui nem por engano.
 */
const LEITURAS = new Set(['view', 'checks', 'diff']);

export const somenteLeitura = (gh: Executor): Executor => (args) => {
  if (args[0] !== 'pr' || !LEITURAS.has(args[1] ?? '')) throw infra(`o motor só lê o GitHub; recusado: gh ${args.slice(0, 2).join(' ')}`);
  return gh(args);
};

const Resposta = z.object({ state: z.enum(['OPEN', 'CLOSED', 'MERGED']), headRefOid: z.string().regex(/^[0-9a-f]{40}$/) });

export interface PrLido { numero: number; estado: 'OPEN' | 'CLOSED' | 'MERGED'; head: string }

/** Guarda de `merge_observado` e de `pr_fechado`: o estado do PR, por `gh pr view --json state`. */
export function lerPr(gh: Executor, pr: number): PrLido {
  const r = somenteLeitura(gh)(['pr', 'view', String(pr), '--json', 'state,headRefOid']);
  if (r.status !== 0) throw infra(`gh pr view ${pr} saiu com ${r.status}: ${primeiraLinha(r.stderr)}`);
  let lido: z.infer<typeof Resposta>;
  try {
    lido = Resposta.parse(JSON.parse(r.stdout));
  } catch {
    throw infra(`resposta inesperada do gh pr view ${pr}`);
  }
  return { numero: pr, estado: lido.state, head: lido.headRefOid };
}
