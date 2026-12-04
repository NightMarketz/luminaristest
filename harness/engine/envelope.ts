import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { EstadoTarefa } from '../schemas/estado-tarefa.ts';
import { InputEnvelope } from '../schemas/input-envelope.ts';
import { Paths } from '../schemas/paths.ts';
import type { Ambiente } from './ambiente.ts';
import { guarda, infra } from './erros.ts';
import { lerSpec, writeSetEfetivo } from './no.ts';
import { primeiraLinha } from './processo.ts';
import { lerLimites, noDaTarefa } from './transicao.ts';

/** `InputEnvelope` (BRIEF §4.3): o que o motor entrega à tentativa de construção. Nada aqui é digitado por quem chama. */

const PAPEL = 'implementador';
const REGRA_DO_PAPEL = `.claude/agents/${PAPEL}.md`;
/** O teto de tokens nasce na fase I (percentil do I2). Até lá o campo diz "sem teto". */
export const SEM_ORCAMENTO = Number.MAX_SAFE_INTEGER;

function modeloDoPapel(repo: string): string {
  let texto: string;
  try {
    texto = readFileSync(join(repo, REGRA_DO_PAPEL), 'utf8').replace(/\r\n/g, '\n');
  } catch (e) {
    throw infra(`não li ${REGRA_DO_PAPEL}: ${(e as Error).message}`);
  }
  const modelo = /^model:\s*(\S+)\s*$/m.exec(/^---\n([\s\S]*?)\n---/.exec(texto)?.[1] ?? '')?.[1];
  if (!modelo) throw infra(`${REGRA_DO_PAPEL} não declara model no frontmatter`);
  return modelo;
}

/** O que a tentativa não lê nem escreve: o bloco de segredo e o `proibido` do papel, de `harness/paths.json` (D1, D5). */
export function caminhosProibidos(): string[] {
  const paths = Paths.parse(JSON.parse(readFileSync(new URL('../paths.json', import.meta.url), 'utf8')));
  return [...paths.segredo, ...(paths.papeis[PAPEL]?.proibido ?? [])];
}

function cabecaDaWorktree(amb: Ambiente): string {
  const r = amb.git(['rev-parse', 'HEAD']);
  if (r.status !== 0) throw infra(`git rev-parse HEAD saiu com ${r.status}: ${primeiraLinha(r.stderr)}`);
  return r.stdout.trim();
}

/** A tentativa a que o envelope se refere: a que o próximo `despacho` abre, ou a que está em construção. */
function tentativaDespachavel(tarefa: EstadoTarefa, teto: number): number {
  if (tarefa.estado === 'BUILDING') return tarefa.attempt;
  if (tarefa.estado !== 'PLAN_APPROVED' && tarefa.estado !== 'FAST_TRACK_HOTFIX') {
    throw guarda(`${tarefa.task_id} não é despachável em ${tarefa.estado}`);
  }
  if (tarefa.attempt + 1 > teto) throw guarda(`${tarefa.task_id} não é despachável: teto de ${teto} tentativas`);
  return tarefa.attempt + 1;
}

export async function montarEnvelope(amb: Ambiente, tarefa: EstadoTarefa): Promise<InputEnvelope> {
  const limites = lerLimites();
  const attempt = tentativaDespachavel(tarefa, limites.despachos_max);
  const spec = lerSpec(amb.repo, tarefa.spec_id);
  if (!spec) throw guarda(`BRIEF não encontrado em ${tarefa.spec_id}`);
  if (tarefa.spec_hash !== undefined && spec.hash !== tarefa.spec_hash) throw guarda('o BRIEF mudou desde que foi travado');
  const noId = noDaTarefa(amb, tarefa);
  const permitidos = noId ? await writeSetEfetivo(amb.repo, noId, spec) : undefined;
  if (!permitidos?.length) throw guarda(`${tarefa.task_id} sem nó com write_set`);
  return InputEnvelope.parse({
    versao: 1,
    task_id: tarefa.task_id,
    no_id: noId,
    lacuna_id: tarefa.tipo === 'lacuna' ? tarefa.task_id : undefined,
    spec_id: tarefa.spec_id,
    spec_hash: spec.hash,
    role: PAPEL,
    model: modeloDoPapel(amb.repo),
    attempt,
    max_attempts: limites.despachos_max,
    base_sha: cabecaDaWorktree(amb),
    allowed_paths: permitidos,
    forbidden_paths: caminhosProibidos(),
    token_budget: SEM_ORCAMENTO,
    regras_jit: [REGRA_DO_PAPEL],
    autorizacao: tarefa.autorizacao,
    contexto: [{ caminho: tarefa.spec_id }],
  } satisfies InputEnvelope);
}
