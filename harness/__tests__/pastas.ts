/** Pastas temporárias dos testes: nada é gravado no `.git` de verdade. */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after } from 'node:test';

const pastas: string[] = [];
after(() => pastas.forEach((p) => rmSync(p, { recursive: true, force: true })));

export function pastaNova(): string {
  pastas.push(mkdtempSync(join(tmpdir(), 'harness-')));
  return pastas.at(-1) as string;
}

export function escrever(pasta: string, caminho: string, conteudo: string): string {
  const arquivo = join(pasta, caminho);
  mkdirSync(dirname(arquivo), { recursive: true });
  writeFileSync(arquivo, conteudo);
  return arquivo;
}
