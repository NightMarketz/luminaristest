import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolverConflitos } from './consolidar-docs.mjs';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'consolidar-docs.mjs');

test('1 união: base vazia → mantém os dois lados sem repetir linha igual', () => {
  const t = ['a', '<<<<<<< acumulado', 'x', 'comum', '||||||| base', '=======', 'comum', 'y', '>>>>>>> pr', 'z'].join('\n');
  const r = resolverConflitos(t);
  assert.equal(r.texto, ['a', 'x', 'comum', 'y', 'z'].join('\n'));
  assert.deepEqual(r.auto, [{ tipo: 'uniao' }]);
  assert.equal(r.pendentes, 0);
});

test('2 VERSAO: os dois lados subiram → max + 1', () => {
  const t = ['<<<<<<< acumulado', 'export const VERSAO = 7;', '||||||| base', 'export const VERSAO = 6;', '=======', 'export const VERSAO = 9;', '>>>>>>> pr'].join('\n');
  const r = resolverConflitos(t);
  assert.equal(r.texto, 'export const VERSAO = 10;');
  assert.deepEqual(r.auto, [{ tipo: 'versao' }]);
});

test('3 semântico: os dois reescreveram a mesma linha → pendente com marcadores', () => {
  const t = ['<<<<<<< acumulado', 'regra A', '||||||| base', 'regra', '=======', 'regra B', '>>>>>>> pr'].join('\n');
  const r = resolverConflitos(t);
  assert.equal(r.texto, t);
  assert.equal(r.pendentes, 1);
  assert.deepEqual(r.auto, []);
});

function repo() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'consolidar-teste-'));
  const g = (...a) => execFileSync('git', a, { cwd: dir, encoding: 'utf8' }).trim();
  g('init', '-q', '-b', 'main');
  g('config', 'user.email', 't@t'); g('config', 'user.name', 't'); g('config', 'core.autocrlf', 'false');
  const w = (f, s) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), s); };
  return { dir, g, w };
}

test('4 integração: 2 ramos (append no mesmo bloco + VERSAO) → LIMPO, sem tocar refs/HEAD', () => {
  const { dir, g, w } = repo();
  w('docs/log.md', '# Log\n\n- inicial\n');
  w('v.mjs', 'export const VERSAO = 3;\n');
  g('add', '.'); g('commit', '-qm', 'base');
  g('checkout', '-qb', 'a'); w('docs/log.md', '# Log\n\n- inicial\n- item A\n'); w('v.mjs', 'export const VERSAO = 4;\n'); g('commit', '-qam', 'a');
  g('checkout', '-q', 'main');
  g('checkout', '-qb', 'b'); w('docs/log.md', '# Log\n\n- inicial\n- item B\n'); w('v.mjs', 'export const VERSAO = 4;\n'); g('commit', '-qam', 'b');
  g('checkout', '-q', 'main');
  const antes = [g('rev-parse', 'HEAD'), g('for-each-ref'), g('status', '--porcelain')];
  const out = path.join(os.tmpdir(), `consolidar-out-${process.pid}-4`);
  const r = spawnSync('node', [SCRIPT, '--refs', 'a,b', '--base', 'main', '--out', out], { cwd: dir, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.equal(fs.readFileSync(path.join(out, 'docs/log.md'), 'utf8'), '# Log\n\n- inicial\n- item A\n- item B\n');
  assert.equal(fs.readFileSync(path.join(out, 'v.mjs'), 'utf8'), 'export const VERSAO = 5;\n');
  assert.match(fs.readFileSync(path.join(out, 'RELATORIO.md'), 'utf8'), /Estado: LIMPO/);
  assert.deepEqual([g('rev-parse', 'HEAD'), g('for-each-ref'), g('status', '--porcelain')], antes);
  fs.rmSync(out, { recursive: true, force: true }); fs.rmSync(dir, { recursive: true, force: true });
});

test('5 integração: conflito semântico → PENDENTE, exit 1, marcadores no arquivo', () => {
  const { dir, g, w } = repo();
  w('regra.md', 'cabeçalho\nprazo: 48h\nrodapé\n');
  g('add', '.'); g('commit', '-qm', 'base');
  g('checkout', '-qb', 'a'); w('regra.md', 'cabeçalho\nprazo: 24h\nrodapé\n'); g('commit', '-qam', 'a');
  g('checkout', '-q', 'main');
  g('checkout', '-qb', 'b'); w('regra.md', 'cabeçalho\nprazo: 72h\nrodapé\n'); g('commit', '-qam', 'b');
  g('checkout', '-q', 'main');
  const out = path.join(os.tmpdir(), `consolidar-out-${process.pid}-5`);
  const r = spawnSync('node', [SCRIPT, '--refs', 'a,b', '--base', 'main', '--out', out], { cwd: dir, encoding: 'utf8' });
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(fs.readFileSync(path.join(out, 'regra.md'), 'utf8'), /<<<<<<< acumulado[\s\S]*prazo: 24h[\s\S]*prazo: 72h/);
  const rel = fs.readFileSync(path.join(out, 'RELATORIO.md'), 'utf8');
  assert.match(rel, /Estado: PENDENTE/);
  assert.match(rel, /\| b \| `regra.md` \| 0 \| 0 \| 1 \|/);
  fs.rmSync(out, { recursive: true, force: true }); fs.rmSync(dir, { recursive: true, force: true });
});

test('6 arquivo com pendente não recebe os PRs seguintes por cima dos marcadores', () => {
  const { dir, g, w } = repo();
  w('regra.md', 'cabeçalho\nprazo: 48h\nrodapé\n');
  g('add', '.'); g('commit', '-qm', 'base');
  for (const [r, v] of [['a', '24h'], ['b', '72h'], ['c', '96h']]) {
    g('checkout', '-qb', r); w('regra.md', `cabeçalho\nprazo: ${v}\nrodapé\n`); g('commit', '-qam', r); g('checkout', '-q', 'main');
  }
  const out = path.join(os.tmpdir(), `consolidar-out-${process.pid}-6`);
  const r = spawnSync('node', [SCRIPT, '--refs', 'a,b,c', '--base', 'main', '--out', out], { cwd: dir, encoding: 'utf8' });
  assert.equal(r.status, 1, r.stdout + r.stderr);
  const txt = fs.readFileSync(path.join(out, 'regra.md'), 'utf8');
  assert.equal((txt.match(/<<<<<<< /g) || []).length, 1);
  assert.match(fs.readFileSync(path.join(out, 'RELATORIO.md'), 'utf8'), /\| c \| `regra.md` \| 0 \| 0 \| 0 \| não juntado: pendente anterior em b \|/);
  fs.rmSync(out, { recursive: true, force: true }); fs.rmSync(dir, { recursive: true, force: true });
});
