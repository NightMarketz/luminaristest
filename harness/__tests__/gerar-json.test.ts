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

test('schemas:check sai 0 sobre o versionado', () => {
  const raiz = fileURLToPath(new URL('..', import.meta.url));
  const r = spawnSync(process.execPath, ['--import', 'tsx', 'schemas/gerar-json.ts', '--check'], { cwd: raiz, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
});
