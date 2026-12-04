import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { z } from 'zod';
import { guarda, infra } from './erros.ts';

/** O que o motor lê do plano: o BRIEF (`spec_id`) e o `write_set` do nó, que o BRIEF pode estreitar. */

export interface Spec { hash: string; texto: string }

/** O hash ignora o fim de linha: o mesmo BRIEF dá o mesmo hash numa worktree com `core.autocrlf` e no CI. */
export function lerSpec(repo: string, specId: string): Spec | undefined {
  let texto: string;
  try {
    texto = readFileSync(resolve(repo, specId), 'utf8').replace(/\r\n/g, '\n');
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw infra(`não li o BRIEF ${specId}: ${(e as Error).message}`);
  }
  return { texto, hash: createHash('sha256').update(texto).digest('hex') };
}

/** Marca de fork sem ratificação (sessao-planejamento). Texto riscado (`~~…~~`) é histórico e não conta. */
export const temForkPendente = (texto: string): boolean =>
  /RATIFICAÇÃO PENDENTE|status:\s*PENDENTE/i.test(texto.replace(/~~[\s\S]*?~~/g, ''));

/** Os `.mjs` de `scripts/` entram por import dinâmico (sem tipos) e com a forma conferida aqui. */
export async function doScript<F>(nome: string, exporta: string): Promise<F> {
  const url = new URL(`../../scripts/${nome}`, import.meta.url).href;
  const modulo = (await import(url)) as Record<string, unknown>;
  if (typeof modulo[exporta] !== 'function') throw infra(`scripts/${nome} não exporta ${exporta}`);
  return modulo[exporta] as F;
}

// `fm: null` é a nota sem frontmatter (README, decisão em prosa): não é nó, como no `buildIndex` do plano.
// Frontmatter quebrado não chega aqui: o `loadVault` estoura.
const Notas = z.array(z.object({ fm: z.record(z.string(), z.unknown()).nullable() }));
const Caminhos = z.array(z.string().min(1));

/** `write_set` do nó `id` em `docs/plano` da worktree. `undefined` = não há nó com esse id. */
export async function writeSetDoNo(repo: string, id: string): Promise<string[] | undefined> {
  const loadVault = await doScript<(vault: string) => unknown>('plano-vault.mjs', 'loadVault');
  let notas: z.infer<typeof Notas>;
  try {
    notas = Notas.parse(loadVault(join(repo, 'docs', 'plano')));
  } catch (e) {
    throw infra(`não li o plano em docs/plano: ${(e as Error).message.split('\n')[0]}`);
  }
  const fm = notas.find((n) => n.fm?.id === id)?.fm;
  if (!fm) return undefined;
  const lido = Caminhos.safeParse(fm.write_set ?? []);
  if (!lido.success) throw infra(`write_set do nó ${id} não é uma lista de caminhos`);
  return lido.data;
}

/**
 * O que o BRIEF declara no frontmatter (`write_set: [...]`, o mesmo formato da nota do nó, lido pelo mesmo parser).
 * `undefined` = o BRIEF não declara e vale o do nó.
 */
async function writeSetDoBrief(spec: Spec): Promise<string[] | undefined> {
  const bloco = /^---\n([\s\S]*?)\n---\n/.exec(spec.texto)?.[1];
  if (!bloco || !/^write_set\s*:/m.test(bloco)) return undefined;
  const parseNote = await doScript<(texto: string) => { fm: Record<string, unknown> }>('plano-vault.mjs', 'parseNote');
  try {
    return Caminhos.min(1).parse(parseNote(spec.texto).fm.write_set);
  } catch (e) {
    throw guarda(`o BRIEF declara um write_set ilegível: ${(e as Error).message.split('\n')[0]}`);
  }
}

const ehGlob = (caminho: string): boolean => /[*?]/.test(caminho);

/** O BRIEF só estreita: cada caminho dele tem de caber no `write_set` do nó. */
export async function writeSetEfetivo(repo: string, noId: string, spec: Spec | undefined): Promise<string[] | undefined> {
  const doNo = await writeSetDoNo(repo, noId);
  const doBrief = spec && (await writeSetDoBrief(spec));
  if (doNo === undefined || doBrief === undefined) return doNo;
  const globToRegex = await doScript<(glob: string) => RegExp>('paralelo.mjs', 'globToRegex');
  // Caminho literal casa pelo glob do nó. Glob do BRIEF só cabe se for igual ou estiver sob um `pasta/**` do nó.
  const cabe = (caminho: string): boolean => doNo.some((g) =>
    g === caminho || (g.endsWith('/**') && caminho.startsWith(g.slice(0, -2))) || (!ehGlob(caminho) && globToRegex(g).test(caminho)));
  const fora = doBrief.filter((c) => c.split('/').includes('..') || !cabe(c));
  if (fora.length > 0) throw guarda(`o BRIEF declara caminho fora do write_set do nó ${noId}: ${fora.join(', ')}`);
  return doBrief;
}
