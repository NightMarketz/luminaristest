import type { EstadoTarefa } from '../schemas/estado-tarefa.ts';
import type { Ambiente } from './ambiente.ts';
import { arquivosDoDiff } from './diff.ts';
import { escopoDaTarefa } from './envelope.ts';
import { guarda, infra } from './erros.ts';
import { somenteLeitura } from './merge-queue.ts';
import { primeiraLinha } from './processo.ts';
import { noDaTarefa } from './tarefa.ts';

/** O gate de escopo no `STATIC_GATES` (BRIEF fase D, item 3): o diff do PR cabe no que a tarefa pode escrever. */

type Avaliar = (arquivos: readonly string[], escopo: { allowed_paths: string[]; forbidden_paths: string[] }) => string[];

/** O gate é `.mjs` (o CI e a sessão o rodam com `node`), por isso entra por import dinâmico. */
async function avaliador(): Promise<Avaliar> {
  const modulo = (await import(new URL('../gates/escopo.mjs', import.meta.url).href)) as { avaliarEscopo?: unknown };
  if (typeof modulo.avaliarEscopo !== 'function') throw infra('harness/gates/escopo.mjs não exporta avaliarEscopo');
  return modulo.avaliarEscopo as Avaliar;
}

export async function conferirEscopo(amb: Ambiente, tarefa: EstadoTarefa): Promise<void> {
  const escopo = await escopoDaTarefa(amb, tarefa.task_id, tarefa.spec_id, noDaTarefa(amb, tarefa), tarefa.spec_hash);
  const r = somenteLeitura(amb.gh)(['pr', 'diff', String(tarefa.pr)]);
  if (r.status !== 0) throw infra(`gh pr diff ${tarefa.pr} saiu com ${r.status}: ${primeiraLinha(r.stderr)}`);
  const fora = (await avaliador())(arquivosDoDiff(r.stdout) ?? [], escopo);
  if (fora.length > 0) {
    const resto = fora.length > 5 ? ` (e mais ${fora.length - 5})` : '';
    throw guarda(`gate de escopo: ${fora.slice(0, 5).join('; ')}${resto}`);
  }
}
