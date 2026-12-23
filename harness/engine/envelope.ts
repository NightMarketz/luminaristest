import { readFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import type { EstadoTarefa } from '../schemas/estado-tarefa.ts';
import { InputEnvelope } from '../schemas/input-envelope.ts';
import { Paths } from '../schemas/paths.ts';
import type { Ambiente } from './ambiente.ts';
import { prepararGravacao } from './armazem.ts';
import { noDaTarefa } from './caixa.ts';
import { lerLimites } from './contexto.ts';
import { guarda, infra } from './erros.ts';
import { lerSpec, writeSetEfetivo } from './no.ts';
import { primeiraLinha } from './processo.ts';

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
  const modelo = /^model:[ \t]*(\S+)[ \t]*$/m.exec(/^---\n([\s\S]*?)\n---/.exec(texto)?.[1] ?? '')?.[1];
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

/** O que a tarefa pode escrever: o `write_set` do nó, estreitado pelo BRIEF. É a base do envelope e do gate de escopo. */
export async function escopoDaTarefa(amb: Ambiente, taskId: string, specId: string, noId: string | undefined, travado?: string) {
  const spec = lerSpec(amb.repo, specId);
  if (!spec) throw guarda(`BRIEF não encontrado em ${specId}`);
  if (travado !== undefined && spec.hash !== travado) throw guarda('o BRIEF mudou desde que foi travado');
  const permitidos = noId ? await writeSetEfetivo(amb.repo, noId, spec) : undefined;
  if (!permitidos?.length) throw guarda(`${taskId} sem nó com write_set`);
  return { spec_hash: spec.hash, allowed_paths: permitidos, forbidden_paths: caminhosProibidos() };
}

/**
 * Remontagem sem estado (fase D, item 3): o CI não tem o estado do motor, e o corpo do PR leva `task_id` e `spec_id`.
 * Sai só o que o gate de escopo compara; papel, modelo e tentativa não se deduzem do PR. `amb.repo` é a árvore da base,
 * para o PR não alargar o próprio escopo.
 */
export async function remontarEnvelope(amb: Ambiente, taskId: string, specId: string, baseSha: string) {
  if (!InputEnvelope.shape.task_id.safeParse(taskId).success) throw guarda(`task_id inválido: ${taskId}`);
  if (!InputEnvelope.shape.base_sha.safeParse(baseSha).success) throw guarda('o --base tem de ser um SHA de 40 hexadecimais');
  if (isAbsolute(specId) || specId.startsWith('-') || specId.split(/[\\/]/).includes('..')) {
    throw guarda(`spec_id tem de ser um caminho relativo dentro do repositório: ${specId}`);
  }
  if (taskId.startsWith('L-')) throw guarda(`${taskId} é lacuna: o nó dela mora na caixa, que não existe fora da máquina do motor`);
  const escopo = await escopoDaTarefa(amb, taskId, specId, taskId);
  return { versao: 1 as const, task_id: taskId, spec_id: specId, base_sha: baseSha, ...escopo };
}

/**
 * A `task_id` do envelope já gravado, pela leitura do próprio hook. `undefined` = não há envelope que o hook aceite
 * (ausente ou ilegível), e gravar é o conserto.
 */
async function tarefaDoEnvelopeGravado(repo: string): Promise<{ task_id: unknown } | undefined> {
  const hook = (await import(new URL('../hooks/pre-tool-use.mjs', import.meta.url).href)) as { lerEnvelope?: unknown };
  if (typeof hook.lerEnvelope !== 'function') throw infra('harness/hooks/pre-tool-use.mjs não exporta lerEnvelope');
  const lido = (hook.lerEnvelope as (raiz: string) => { task_id?: unknown; invalido?: unknown } | null)(repo);
  return lido && !lido.invalido ? { task_id: lido.task_id } : undefined;
}

/**
 * Recusa (guarda, código 3) quando alguma variável de `TROCAM_A_ORIGEM` está definida; a regra e os limites estão no
 * comentário de `gravarEnvelope`, que a chama antes de ler ou gravar.
 */
export function exigirOrigemPadrao(trocadas: readonly string[]): void {
  if (trocadas.length) {
    throw guarda(`envelope --gravar só grava com estado, caixa e repositório do lugar padrão da worktree; `
      + `definida(s): ${trocadas.join(', ')}. Rode sem ela(s); nada foi lido nem gravado`);
  }
}

/**
 * Grava o envelope na raiz da worktree em que o comando rodou, onde o hook de pré-uso o lê. Quem pede é a própria sessão,
 * como 1º passo (L-20261204-010224-649b, opção a): o `despacho` roda antes de a worktree dela existir. Por isso não troca
 * o envelope de outra `task_id`: a sessão não alarga o próprio escopo pedindo o de outra tarefa. A guarda depende do hook,
 * que não deixa a sessão apagar o arquivo; trocar de tarefa é apagá-lo de fora e gravar de novo.
 *
 * Só grava com estado, caixa e repositório do lugar padrão da worktree (L-20261204-032637-ca0c): com qualquer variável
 * de `TROCAM_A_ORIGEM` definida, recusa (guarda, código 3) antes de ler ou gravar. Recusa qualquer valor, não só pasta
 * de fora da worktree: um script põe estado forjado numa pasta temporária tão bem quanto numa de dentro. Nenhum
 * chamador legítimo roda o `--gravar` real com elas (o maestro roda sem; os testes montam o `Ambiente` em memória).
 * Limites (não fecha): um script ainda grava ou apaga `.harness/entrada.json` direto, forja o estado no lugar padrão
 * (`<git-common-dir>/harness`), importa o motor e monta o `Ambiente` à mão, ou põe um `git` falso na frente do `PATH`
 * (o motor chama `git` pelo nome). A proteção de verdade é a regra fora do alcance da sessão (L-20261204-171020-3cdc).
 */
export async function gravarEnvelope(amb: Ambiente, envelope: InputEnvelope): Promise<string> {
  exigirOrigemPadrao(amb.origemTrocada);
  const destino = join(amb.repo, '.harness', 'entrada.json');
  const atual = await tarefaDoEnvelopeGravado(amb.repo);
  if (atual && atual.task_id !== envelope.task_id) {
    const outra = typeof atual.task_id === 'string' ? atual.task_id : '(sem task_id)';
    throw guarda(`${destino} é o envelope de ${outra}: --gravar não troca o envelope de outra task_id. `
      + 'Pare e reporte; quem despachou apaga o arquivo, de fora da sessão, e grava de novo');
  }
  const gravacao = prepararGravacao(destino, envelope);
  try {
    gravacao.publicar();
  } catch (e) {
    gravacao.descartar();
    throw infra(`não gravei ${destino}: ${(e as Error).message}`);
  }
  return destino;
}

export async function montarEnvelope(amb: Ambiente, tarefa: EstadoTarefa): Promise<InputEnvelope> {
  const limites = lerLimites();
  const attempt = tentativaDespachavel(tarefa, limites.despachos_max);
  const noId = noDaTarefa(amb, tarefa);
  const escopo = await escopoDaTarefa(amb, tarefa.task_id, tarefa.spec_id, noId, tarefa.spec_hash);
  return InputEnvelope.parse({
    versao: 1,
    task_id: tarefa.task_id,
    no_id: noId,
    lacuna_id: tarefa.tipo === 'lacuna' ? tarefa.task_id : undefined,
    spec_id: tarefa.spec_id,
    ...escopo,
    role: PAPEL,
    model: modeloDoPapel(amb.repo),
    attempt,
    max_attempts: limites.despachos_max,
    base_sha: cabecaDaWorktree(amb),
    token_budget: SEM_ORCAMENTO,
    regras_jit: [REGRA_DO_PAPEL],
    autorizacao: tarefa.autorizacao,
    contexto: [{ caminho: tarefa.spec_id }],
  } satisfies InputEnvelope);
}
