import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { z } from 'zod';
import { infra } from './erros.ts';

/** O que o motor lê do plano: o BRIEF (`spec_id`) e o `write_set` do nó. */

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

const Notas = z.array(z.object({ fm: z.record(z.string(), z.unknown()) }));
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
  const nota = notas.find((n) => n.fm.id === id);
  if (!nota) return undefined;
  const lido = Caminhos.safeParse(nota.fm.write_set ?? []);
  if (!lido.success) throw infra(`write_set do nó ${id} não é uma lista de caminhos`);
  return lido.data;
}
