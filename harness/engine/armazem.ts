import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { ZodType } from 'zod';
import { EstadoTarefa } from '../schemas/estado-tarefa.ts';
import { InputEnvelope } from '../schemas/input-envelope.ts';
import { infra, uso } from './erros.ts';

/**
 * Onde o motor grava (ADR §2.5): `<git-common-dir>/harness/`, fora do git e igual para todas as worktrees.
 * `LUMINARIS_HARNESS_DIR` troca o lugar (testes; mesmo papel do `LUMINARIS_LACUNAS_DIR` da caixa).
 */
export function gitComum(cwd: string): string {
  try {
    return execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd, encoding: 'utf8' }).trim();
  } catch (e) {
    throw infra(`não achei o git-common-dir a partir de ${cwd}: ${(e as Error).message.split('\n')[0]}`);
  }
}

export const raizDoHarness = (env: NodeJS.ProcessEnv, cwd: string): string =>
  env.LUMINARIS_HARNESS_DIR || join(gitComum(cwd), 'harness');

/** G4: lacuna ou nó. A mesma regra do `InputEnvelope`; também impede id que saia da pasta. */
export function idValido(id: string): string {
  if (!InputEnvelope.shape.task_id.safeParse(id).success) throw uso(`task_id inválido: ${id}`);
  return id;
}

export const arquivoDoEstado = (raiz: string, id: string): string => join(raiz, 'estado', `${idValido(id)}.json`);
export const arquivoDaTrava = (raiz: string, id: string): string => join(raiz, 'estado', `${idValido(id)}.lock`);

const codigoDe = (e: unknown): string | undefined => (e as NodeJS.ErrnoException).code;

/**
 * Lê um arquivo gravado pelo motor (ADR §2.3): `versao` maior que a do leitor é recusa de infra. Não há versão anterior
 * à 1, então hoje não há migração. `undefined` = o arquivo não existe.
 */
export function lerGravado<T>(caminho: string, esquema: ZodType<T>): { bruto: Record<string, unknown>; dado: T } | undefined {
  let texto: string;
  try {
    texto = readFileSync(caminho, 'utf8');
  } catch (e) {
    if (codigoDe(e) === 'ENOENT') return undefined;
    throw infra(`não li ${caminho}: ${(e as Error).message}`);
  }
  let bruto: Record<string, unknown>;
  try {
    bruto = JSON.parse(texto) as Record<string, unknown>;
  } catch {
    throw infra(`JSON ilegível em ${caminho}`);
  }
  const versao = bruto?.versao;
  if (typeof versao === 'number' && versao > 1) throw infra(`versao ${versao} em ${caminho} é maior que a deste motor (1)`);
  const lido = esquema.safeParse(bruto);
  if (!lido.success) {
    const falha = lido.error.issues[0];
    throw infra(`${caminho} fora do contrato: ${falha?.path.join('.') || '(raiz)'}: ${falha?.message}`);
  }
  return { bruto, dado: lido.data };
}

export const lerEstado = (raiz: string, id: string): EstadoTarefa | undefined =>
  lerGravado(arquivoDoEstado(raiz, id), EstadoTarefa)?.dado;

export function listarEstados(raiz: string): EstadoTarefa[] {
  let nomes: string[];
  try {
    nomes = readdirSync(join(raiz, 'estado'));
  } catch (e) {
    if (codigoDe(e) === 'ENOENT') return [];
    throw infra(`não li a pasta de estado: ${(e as Error).message}`);
  }
  return nomes.filter((n) => n.endsWith('.json')).sort().flatMap((n) => lerEstado(raiz, n.slice(0, -'.json'.length)) ?? []);
}

const pausa = (ms: number): void => void Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

/** No Windows o `rename` por cima de um arquivo aberto por um leitor falha por instantes. */
function renomear(de: string, para: string): void {
  for (let vez = 1; ; vez++) {
    try {
      renameSync(de, para);
      return;
    } catch (e) {
      if (vez >= 20 || !['EPERM', 'EACCES', 'EBUSY'].includes(codigoDe(e) ?? '')) throw e;
      pausa(50);
    }
  }
}

export interface Preparado { publicar(): void; descartar(): void }

/** Escreve em temporário; `publicar` faz o `rename`. Entre os dois o `cli` acrescenta a linha da trilha. */
export function prepararGravacao(caminho: string, conteudo: unknown): Preparado {
  const temporario = `${caminho}.${process.pid}.tmp`;
  mkdirSync(dirname(caminho), { recursive: true });
  writeFileSync(temporario, `${JSON.stringify(conteudo, null, 2)}\n`);
  return {
    publicar: () => renomear(temporario, caminho),
    descartar: () => rmSync(temporario, { force: true }),
  };
}

export const prepararEstado = (raiz: string, tarefa: EstadoTarefa): Preparado =>
  prepararGravacao(arquivoDoEstado(raiz, tarefa.task_id), EstadoTarefa.parse(tarefa));

export function gravarEstado(raiz: string, tarefa: EstadoTarefa): void {
  prepararEstado(raiz, tarefa).publicar();
}

// --- trava (o desenho do scripts/heavy-slot.cjs: `wx` + PID) ---

const IDADE_MAXIMA_MS = 6 * 60 * 60_000; // PID reaproveitado pelo Windows
const ESCREVENDO_MS = 2000;
const RETOMADA_MS = 30_000;

interface Dono { pid: number; desde: number }

function vivo(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return codigoDe(e) === 'EPERM';
  }
}

function lerTrava(caminho: string): Dono | null {
  try {
    return JSON.parse(readFileSync(caminho, 'utf8')) as Dono;
  } catch {
    return null; // sumiu ou ainda está sendo escrita
  }
}

const idadeMs = (caminho: string): number => Date.now() - (statSync(caminho, { throwIfNoEntry: false })?.mtimeMs ?? 0);

function orfa(caminho: string): boolean {
  const dono = lerTrava(caminho);
  if (dono === null) return idadeMs(caminho) >= ESCREVENDO_MS;
  return !vivo(dono.pid) || Date.now() - dono.desde > IDADE_MAXIMA_MS;
}

function criar(caminho: string): boolean {
  try {
    writeFileSync(caminho, JSON.stringify({ pid: process.pid, desde: Date.now() } satisfies Dono), { flag: 'wx' });
    return true;
  } catch (e) {
    if (codigoDe(e) === 'EEXIST') return false;
    throw infra(`não criei a trava ${caminho}: ${(e as Error).message}`);
  }
}

/** Só quem cria `<trava>.retomada` apaga uma trava órfã; assim dois retomadores não apagam a trava um do outro. */
function retomar(caminho: string): boolean {
  const vez = `${caminho}.retomada`;
  if (!criar(vez)) {
    if (idadeMs(vez) > RETOMADA_MS) rmSync(vez, { force: true }); // quem retomava morreu no meio; a próxima execução pega
    return false;
  }
  try {
    if (!orfa(caminho)) return false;
    rmSync(caminho, { force: true });
    return criar(caminho);
  } finally {
    rmSync(vez, { force: true });
  }
}

function pegar(raiz: string, id: string): () => void {
  const caminho = arquivoDaTrava(raiz, id);
  mkdirSync(dirname(caminho), { recursive: true });
  if (!criar(caminho) && !(orfa(caminho) && retomar(caminho))) {
    throw infra(`tarefa ${id} está travada por outra execução (PID ${lerTrava(caminho)?.pid ?? '?'})`);
  }
  return () => rmSync(caminho, { force: true });
}

/** Roda `fn` com a trava de cada tarefa, pegas em ordem de id. Trava ocupada: erro de infra (saída 1), nada é gravado. */
export async function comTrava<T>(raiz: string, ids: readonly string[], fn: () => T | Promise<T>): Promise<T> {
  const soltar: (() => void)[] = [];
  try {
    for (const id of [...new Set(ids)].sort()) soltar.push(pegar(raiz, id));
    return await fn();
  } finally {
    for (const s of soltar) s();
  }
}
