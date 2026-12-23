import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { doScript } from '../engine/no.ts';
import { Paths } from '../schemas/paths.ts';

const bruto = JSON.parse(readFileSync(new URL('../paths.json', import.meta.url), 'utf8')) as unknown;
const paths = Paths.parse(bruto);
const globToRegex = await doScript<(glob: string) => RegExp>('paralelo.mjs', 'globToRegex');
const casa = (globs: readonly string[], caminho: string): boolean => globs.some((g) => globToRegex(g).test(caminho));
const segredo = (caminho: string): boolean => casa(paths.segredo, caminho) && !casa(paths.segredo_liberado, caminho);

test('paths.json passa no esquema', () => {
  assert.equal(paths.versao, 1);
  assert.equal(Paths.safeParse({ ...(bruto as object), campo_a_mais: 1 }).success, false);
  assert.equal(Paths.safeParse({ ...(bruto as object), papeis: { fantasma: {} } }).success, false);
});

test('o bloqueio lista os arquivos de segredo do D1, na raiz e em subpasta', () => {
  const variantes = ['.env', '.env.local', '.env.development', '.env.development.local', '.env.test',
    '.env.test.local', '.env.production', '.env.production.local', 'a1.pfx', 'a1.p12', 'cadeia.pem', 'a1.key',
    'ac.crt', 'ac.cer', '.env.staging', '.env.bak', '.env.old', '.env.production.bak', '.envrc'];
  for (const nome of variantes) {
    assert.ok(segredo(nome), nome);
    assert.ok(segredo(`server/certificados/${nome}`), `server/certificados/${nome}`);
  }
});

test('o .env.example e arquivo de nome parecido ficam liberados', () => {
  for (const nome of ['.env.example', 'server/.env.example', 'my-app/.env.example', 'server/src/env.ts',
    'docs/process.env']) {
    assert.equal(segredo(nome), false, nome);
  }
});

test('os papéis do D5 têm entrada e o planejador não tem shell', () => {
  for (const papel of ['implementador', 'revisor-independente', 'planejador', 'dependency-auditor'] as const) {
    assert.ok(paths.papeis[papel], papel);
  }
  assert.deepEqual(paths.papeis.planejador?.shell, []);
  assert.ok(paths.papeis['revisor-independente']?.escrita.includes('**/__adversarial__/**'));
});
