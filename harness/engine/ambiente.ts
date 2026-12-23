import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gitComum, raizDoHarness } from './armazem.ts';
import { infra } from './erros.ts';
import { type Executor, executor, primeiraLinha } from './processo.ts';

/** Tudo que o motor toca fora da memória. Os testes montam um com pastas temporárias e programas de mentira. */
export interface Ambiente {
  repo: string; // raiz da worktree em que o comando rodou; `spec_id`, o plano e a evidência são relativos a ela
  raiz: string; // estado e trilha
  turno: string; // fila do dono
  agora(): Date;
  git: Executor;
  gh: Executor;
  classeRisco: Executor;
  caixa: Executor;
  saida(linha: string): void;
  erro(linha: string): void;
  /** Os nomes de `TROCAM_A_ORIGEM` definidos quando o ambiente foi lido; vazio = tudo do lugar padrão da worktree. */
  origemTrocada: readonly string[];
}

/**
 * Variáveis que trocam de onde vêm o estado (`raiz`), a caixa (`scripts/lacunas.mjs`), a fila do dono (`turno`) ou o
 * repositório (`repo`, e o git-common-dir de onde saem os três primeiros). Medido no git 2.56: `GIT_DIR` e
 * `GIT_COMMON_DIR` trocam o git-common-dir (o `GIT_DIR` também o HEAD) e `GIT_WORK_TREE` troca o `--show-toplevel`;
 * `core.worktree` por `GIT_CONFIG_*`, `GIT_CEILING_DIRECTORIES`, `GIT_NAMESPACE`, `GIT_OBJECT_DIRECTORY` e
 * `GIT_INDEX_FILE` não trocaram nenhum dos três. `PATH` com um `git` falso na frente troca tudo e não está aqui:
 * o motor chama `git` pelo nome (limite em `gravarEnvelope`).
 */
export const TROCAM_A_ORIGEM = [
  'LUMINARIS_HARNESS_DIR', 'LUMINARIS_LACUNAS_DIR', 'LUMINARIS_TURNO_DIR', 'GIT_DIR', 'GIT_COMMON_DIR', 'GIT_WORK_TREE',
] as const;

/** Definida conta, mesmo vazia. Pelo acesso à propriedade, que no Windows ignora maiúscula como o próprio processo. */
export const origemTrocada = (env: NodeJS.ProcessEnv): string[] => TROCAM_A_ORIGEM.filter((nome) => env[nome] !== undefined);

/** Os scripts chamados são os da mesma árvore do motor; nenhuma variável de ambiente troca o programa executado. */
const doMotor = (script: string): string => fileURLToPath(new URL(`../../scripts/${script}`, import.meta.url));

export function ambienteReal(cwd: string, env: NodeJS.ProcessEnv): Ambiente {
  const topo = executor('git', [], cwd, env)(['rev-parse', '--show-toplevel']);
  if (topo.status !== 0) throw infra(`fora de um repositório git: ${primeiraLinha(topo.stderr)}`);
  const repo = topo.stdout.trim();
  const turno = env.LUMINARIS_TURNO_DIR
    || (env.LUMINARIS_HARNESS_DIR ? join(env.LUMINARIS_HARNESS_DIR, '..', 'turno') : join(gitComum(repo), 'turno'));
  return {
    repo,
    raiz: raizDoHarness(env, repo),
    turno,
    agora: () => new Date(),
    git: executor('git', [], repo, env),
    gh: executor('gh', [], repo, env),
    classeRisco: executor(process.execPath, [doMotor('classe-risco.mjs')], repo, env),
    caixa: executor(process.execPath, [doMotor('lacunas.mjs')], repo, env),
    saida: (linha) => void process.stdout.write(`${linha}\n`),
    erro: (linha) => void process.stderr.write(`${linha}\n`),
    origemTrocada: origemTrocada(env),
  };
}
