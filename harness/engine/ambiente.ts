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
}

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
  };
}
