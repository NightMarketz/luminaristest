import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { appendFileSync, cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { divergencias, ESQUEMAS, gerar, gravar } from '../schemas/registro.ts';

const VERSIONADOS = fileURLToPath(new URL('../schemas/json', import.meta.url));
const copia = (): string => {
  const pasta = mkdtempSync(join(tmpdir(), 'harness-json-'));
  cpSync(VERSIONADOS, pasta, { recursive: true });
  return pasta;
};

test('o versionado está em sincronia com o Zod, um arquivo por esquema', () => {
  assert.deepEqual(divergencias(VERSIONADOS), []);
  assert.equal(gerar().size, Object.keys(ESQUEMAS).length);
});

test('arquivo alterado, ausente ou sobrando é divergência; gravar conserta', () => {
  const pasta = copia();
  appendFileSync(join(pasta, 'estado.schema.json'), ' ');
  rmSync(join(pasta, 'evento.schema.json'));
  writeFileSync(join(pasta, 'velho.schema.json'), '{}');
  assert.deepEqual(divergencias(pasta).sort(), [
    'ausente: evento.schema.json', 'diferente: estado.schema.json', 'sobrando: velho.schema.json',
  ]);
  gravar(pasta);
  assert.deepEqual(divergencias(pasta), []);
});

test('fim de linha CRLF no disco não é divergência', () => {
  const pasta = copia();
  for (const [arquivo, conteudo] of gerar()) writeFileSync(join(pasta, arquivo), conteudo.replace(/\n/g, '\r\n'));
  assert.deepEqual(divergencias(pasta), []);
});

const check = (...pasta: string[]) => spawnSync(
  process.execPath, ['--import', 'tsx', 'schemas/gerar-json.ts', '--check', ...pasta],
  { cwd: fileURLToPath(new URL('..', import.meta.url)), encoding: 'utf8' },
);

test('schemas:check sai 0 sobre o versionado', () => {
  const r = check();
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

for (const [falta, estraga] of [
  ['diferente', (p: string) => appendFileSync(join(p, 'estado.schema.json'), ' ')],
  ['ausente', (p: string) => rmSync(join(p, 'estado.schema.json'))],
  ['sobrando', (p: string) => writeFileSync(join(p, 'velho.schema.json'), '{}')],
] as const) {
  test(`schemas:check sai 1 com arquivo ${falta}`, () => {
    const pasta = copia();
    estraga(pasta);
    const r = check(pasta);
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(r.stderr, new RegExp(`${falta}: `));
  });
}
