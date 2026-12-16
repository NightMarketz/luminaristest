import { spawnSync } from 'node:child_process';
import { infra } from './erros.ts';

export interface Resultado { status: number; stdout: string; stderr: string }
/** Um programa já escolhido (gh, a caixa, o classe-risco): os testes entregam um de mentira. */
export type Executor = (args: readonly string[]) => Resultado;

/** Sem shell: os argumentos chegam como foram escritos, inclusive a frase do dono. */
export const executor = (programa: string, antes: readonly string[], cwd: string, env: NodeJS.ProcessEnv): Executor =>
  (args) => {
    const r = spawnSync(programa, [...antes, ...args], { cwd, env, encoding: 'utf8', timeout: 120_000, windowsHide: true, maxBuffer: 32 * 1024 * 1024 });
    if (r.error) throw infra(`não rodei ${programa}: ${r.error.message}`);
    if (r.status === null) throw infra(`${programa} foi interrompido (${r.signal})`);
    return { status: r.status, stdout: r.stdout, stderr: r.stderr };
  };

export const primeiraLinha = (texto: string): string => texto.trim().split(/\r?\n/)[0] ?? '';
