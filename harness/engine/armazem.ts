import { execFileSync } from 'node:child_process';
import { linkSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { ZodType } from 'zod';
import { mascararDadosPessoais } from '../../server/src/lib/pii/mascara.ts';
import { EstadoTarefa } from '../schemas/estado-tarefa.ts';
import { InputEnvelope } from '../schemas/input-envelope.ts';
import { type ErroDoMotor, infra, uso } from './erros.ts';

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

/** No Windows, renomear por cima de um arquivo aberto por outro programa, lê-lo ou apagá-lo falha por instantes. */
function insistir<T>(fn: () => T): T {
  for (let vez = 1; ; vez++) {
    try {
      return fn();
    } catch (e) {
      if (vez >= 20 || !['EPERM', 'EACCES', 'EBUSY'].includes(codigoDe(e) ?? '')) throw e;
      pausa(50);
    }
  }
}

const apagar = (caminho: string): void => insistir(() => rmSync(caminho, { force: true }));

export interface Preparado { publicar(): void; descartar(): void }

/**
 * Escreve em temporário; `publicar` faz o `rename`: quem lê vê o arquivo antigo ou o novo, nunca a metade. Se escrever ou
 * renomear falha, o antigo fica e o temporário sai. O `flush` (fsync) vem antes do `rename`: sem ele, uma queda de energia
 * podia deixar o nome novo apontando para um arquivo vazio. A pasta não é sincronizada: o Windows não deixa.
 */
export function prepararTexto(caminho: string, texto: string): Preparado {
  const temporario = `${caminho}.${process.pid}.tmp`;
  const descartar = (): void => {
    try {
      apagar(temporario);
    } catch { /* o temporário que sobra não é lido por ninguém; não pode esconder o erro de quem chamou */ }
  };
  const tentar = (passo: () => void): void => {
    try {
      passo();
    } catch (e) {
      descartar();
      throw infra(`não gravei ${caminho}: ${(e as Error).message}`);
    }
  };
  tentar(() => {
    mkdirSync(dirname(caminho), { recursive: true });
    writeFileSync(temporario, texto, { flush: true });
  });
  return { publicar: () => tentar(() => insistir(() => renameSync(temporario, caminho))), descartar };
}

export const prepararGravacao = (caminho: string, conteudo: unknown): Preparado =>
  prepararTexto(caminho, `${JSON.stringify(conteudo, null, 2)}\n`);

/** A `autorizacao` é citação do dono, o único texto livre do estado: vai sem dado pessoal (J3). */
export const prepararEstado = (raiz: string, tarefa: EstadoTarefa): Preparado =>
  prepararGravacao(arquivoDoEstado(raiz, tarefa.task_id),
    EstadoTarefa.parse({ ...tarefa, autorizacao: mascararDadosPessoais(tarefa.autorizacao) }));

export function gravarEstado(raiz: string, tarefa: EstadoTarefa): void {
  prepararEstado(raiz, tarefa).publicar();
}

// --- trava (o desenho do scripts/heavy-slot.cjs: criação exclusiva + PID) ---

const IDADE_MAXIMA_MS = 6 * 60 * 60_000; // PID reaproveitado pelo Windows
const ILEGIVEL_MS = 2000;

interface Dono { pid: number; desde: number }

function vivo(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return codigoDe(e) === 'EPERM';
  }
}

/** `undefined` = não há trava; `null` = há, e o conteúdo é ilegível. */
function abrirTrava(caminho: string): Dono | null | undefined {
  try {
    return JSON.parse(readFileSync(caminho, 'utf8')) as Dono;
  } catch (e) {
    if (e instanceof SyntaxError) return null;
    if (codigoDe(e) === 'ENOENT') return undefined;
    throw e;
  }
}

/** Como `abrirTrava`, e a que não deu para ler também é `undefined`. */
function lerTrava(caminho: string): Dono | null | undefined {
  try {
    return abrirTrava(caminho);
  } catch {
    return undefined;
  }
}

const venceu = (dono: Dono): boolean => Date.now() - dono.desde > IDADE_MAXIMA_MS;

/** Trava ausente ou que não deu para ler não é órfã: quem a tratasse assim apagaria a de quem chegou no meio. */
function orfa(caminho: string): boolean {
  const dono = lerTrava(caminho);
  if (dono === undefined) return false;
  if (dono === null) return Date.now() - (statSync(caminho, { throwIfNoEntry: false })?.mtimeMs ?? Infinity) >= ILEGIVEL_MS;
  return !vivo(dono.pid) || venceu(dono);
}

/** A trava já nasce com o dono escrito (`link` de um temporário, que falha se ela existir): nunca é vista vazia. */
function criar(caminho: string): Dono | undefined {
  const dono: Dono = { pid: process.pid, desde: Date.now() };
  const temporario = `${caminho}.${process.pid}.tmp`;
  try {
    writeFileSync(temporario, JSON.stringify(dono));
    linkSync(temporario, caminho);
    return dono;
  } catch (e) {
    if (codigoDe(e) === 'EEXIST') return undefined;
    throw infra(`não criei a trava ${caminho}: ${(e as Error).message}`);
  } finally {
    rmSync(temporario, { force: true });
  }
}

/** Só apaga a própria trava. Vencida, ela pode estar sendo retomada agora: fica para quem a retomar. */
function soltar(caminho: string, dono: Dono): void {
  insistir(() => {
    const atual = abrirTrava(caminho); // a cada tentativa: entre uma e outra a trava pode ter trocado de dono
    if (atual?.pid === dono.pid && atual.desde === dono.desde && !venceu(dono)) rmSync(caminho, { force: true });
  });
}

/** Solta todas, mesmo que uma falhe, e devolve a primeira falha. A que sobrar é órfã quando este processo acabar. */
function soltarTodas(travas: readonly (() => void)[]): ErroDoMotor | undefined {
  let falha: ErroDoMotor | undefined;
  for (const solta of travas) {
    try {
      solta();
    } catch (e) {
      falha ??= infra(`o trabalho terminou, mas não soltei a trava: ${(e as Error).message}`);
    }
  }
  return falha;
}

/**
 * Trava órfã só é apagada por quem tem `<trava>.retomada`, e depois de conferir de novo: até lá ninguém mais a tira do
 * lugar. A `.retomada` é uma trava igual às outras: a de um processo morto também é retomada, e a de um vivo nunca.
 */
function retomar(caminho: string): Dono | undefined {
  const soltarVez = ocupar(`${caminho}.retomada`);
  try {
    if (!soltarVez || !orfa(caminho)) return undefined;
    apagar(caminho);
    return criar(caminho);
  } finally {
    if (soltarVez) soltarTodas([soltarVez]); // se falhar, a trava que acabou de ser criada continua valendo
  }
}

/** Pega a trava e devolve como soltá-la; `undefined` = é de outro. */
function ocupar(caminho: string): (() => void) | undefined {
  const dono = criar(caminho) ?? (orfa(caminho) ? retomar(caminho) : undefined);
  return dono && (() => soltar(caminho, dono));
}

function pegar(raiz: string, id: string): () => void {
  const caminho = arquivoDaTrava(raiz, id);
  mkdirSync(dirname(caminho), { recursive: true });
  const solta = ocupar(caminho);
  if (!solta) throw infra(`tarefa ${id} está travada por outra execução (PID ${lerTrava(caminho)?.pid ?? '?'})`);
  return solta;
}

/** Roda `fn` com a trava de cada tarefa, pegas em ordem de id. Trava ocupada: erro de infra (saída 1), nada é gravado. */
export async function comTrava<T>(raiz: string, ids: readonly string[], fn: () => T | Promise<T>): Promise<T> {
  const travas: (() => void)[] = [];
  let valor: T;
  try {
    for (const id of [...new Set(ids)].sort()) travas.push(pegar(raiz, id));
    valor = await fn();
  } catch (e) {
    soltarTodas(travas); // quem chamou precisa do erro do trabalho, não do da trava
    throw e;
  }
  const falha = soltarTodas(travas);
  if (falha) throw falha;
  return valor;
}

/**
 * Trava de um arquivo que várias tarefas escrevem (a fila do dono, a trilha). Ao contrário da de tarefa, espera a vez: quem a
 * segura só lê e grava um texto. Pode ser pega dentro de `comTrava`; nunca pegue outra trava dentro dela.
 */
export function naVez<T>(arquivo: string, fn: () => T, esperaMs = 10_000): T {
  const caminho = `${arquivo}.lock`;
  mkdirSync(dirname(caminho), { recursive: true });
  const fim = Date.now() + esperaMs;
  let solta = ocupar(caminho);
  while (!solta) {
    if (Date.now() >= fim) throw infra(`${arquivo} está ocupado há ${esperaMs} ms (PID ${lerTrava(caminho)?.pid ?? '?'})`);
    pausa(10);
    solta = ocupar(caminho);
  }
  let valor: T;
  try {
    valor = fn();
  } catch (e) {
    soltarTodas([solta]);
    throw e;
  }
  const falha = soltarTodas([solta]);
  if (falha) throw falha;
  return valor;
}
