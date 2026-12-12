// node --test scripts/ci-escopo.test.mjs
// Casos T-1 a T-13 de docs/operating-manual/F3-DOC-ONLY-FAIL-CLOSED-brief.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { decidirEscopo } from './ci-escopo.mjs';

const SCRIPT = fileURLToPath(new URL('./ci-escopo.mjs', import.meta.url));
// Monta a saída de `git diff --no-renames --name-status -z`: registros `status\0caminho\0`.
const z = (...pares) => pares.map(([s, p]) => (p === undefined ? `${s}\0` : `${s}\0${p}\0`)).join('');

test('T-1: só Markdown comum é code=false', () => {
  assert.equal(decidirEscopo(z(['M', 'docs/x.md'], ['A', 'README.md'])).code, false);
});

test('T-2: Markdown mais código é code=true', () => {
  assert.equal(decidirEscopo(z(['M', 'docs/x.md'], ['M', 'server/src/a.ts'])).code, true);
});

test('T-3: rename de código para .md (visto como A + D com --no-renames) é code=true', () => {
  assert.equal(decidirEscopo(z(['A', 'docs/a.md'], ['D', 'server/src/a.ts'])).code, true);
});

test('T-4: apagar Markdown é code=false', () => {
  assert.equal(decidirEscopo(z(['D', 'docs/velho.md'])).code, false);
});

test('T-5: saída vazia é code=true', () => {
  assert.equal(decidirEscopo('').code, true);
});

test('T-6: status R (alguém removeu --no-renames) é code=true', () => {
  assert.equal(decidirEscopo('R100\0a.md\0b.md\0').code, true);
  for (const s of ['C100', 'T', 'U', 'X', 'Z', 'AM', '']) {
    assert.equal(decidirEscopo(z([s, 'docs/a.md'])).code, true, `status ${JSON.stringify(s)}`);
  }
});

test('T-7: registro sem caminho e número ímpar de campos são code=true', () => {
  assert.equal(decidirEscopo('M\0').code, true);
  assert.equal(decidirEscopo(z(['M', 'docs/a.md'], ['M'])).code, true);
  assert.equal(decidirEscopo('M\0\0').code, true, 'caminho vazio');
  assert.equal(decidirEscopo(undefined).code, true);
  assert.equal(decidirEscopo(null).code, true);
  assert.equal(decidirEscopo(42).code, true);
});

test('T-9: a spec do gate C5 é code=true', () => {
  assert.equal(decidirEscopo(z(['M', 'docs/architecture/lint-layer-gate.md'])).code, true);
});

test('T-10: extensão fora de ".md" minúsculo é code=true', () => {
  for (const p of ['docs/nota.MD', 'docs/a.md.txt', 'docs/accounting/fontes-oficiais/x.txt']) {
    assert.equal(decidirEscopo(z(['M', p])).code, true, p);
  }
});

test('T-11: caminho com espaço e acento é code=false', () => {
  assert.equal(decidirEscopo(z(['A', 'docs/com espaço e ç.md'])).code, false);
});

test('T-12: quebra de linha no nome vale 1 registro (prova o -z)', () => {
  assert.equal(decidirEscopo(z(['A', 'docs/linha1\nlinha2.md'])).code, false);
  // um nome com quebra de linha que termina em .md mas esconde código no meio da "linha": 1 registro, é .md
  assert.equal(decidirEscopo(z(['A', 'server/src/a.ts\nx.md'])).code, false);
});

function git(cwd, ...args) {
  return execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', '-c', 'commit.gpgsign=false', ...args], {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

test('T-8: CLI com base inexistente imprime code=true e sai com 0', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ci-escopo-t8-'));
  try {
    git(dir, 'init', '-q');
    const r = spawnSync(process.execPath, [SCRIPT, 'base-que-nao-existe', 'HEAD'], { cwd: dir, encoding: 'utf8' });
    assert.equal(r.status, 0);
    assert.equal(r.stdout.trim(), 'code=true');
    assert.match(r.stderr, /ci-escopo/);
    const semArgs = spawnSync(process.execPath, [SCRIPT], { cwd: dir, encoding: 'utf8' });
    assert.equal(semArgs.status, 0);
    assert.equal(semArgs.stdout.trim(), 'code=true');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('T-13: CLI num repositório temporário com o rename real de T-3 imprime code=true', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ci-escopo-t13-'));
  try {
    git(dir, 'init', '-q');
    fs.mkdirSync(path.join(dir, 'server/src'), { recursive: true });
    fs.mkdirSync(path.join(dir, 'docs'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'server/src/a.ts'), 'export const a = 1;\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'base');
    git(dir, 'mv', 'server/src/a.ts', 'docs/a.md');
    git(dir, 'commit', '-q', '-m', 'rename');
    const r = spawnSync(process.execPath, [SCRIPT, 'HEAD^1', 'HEAD'], { cwd: dir, encoding: 'utf8' });
    assert.equal(r.status, 0);
    assert.equal(r.stdout.trim(), 'code=true');
    // Só Markdown de verdade nesse mesmo repositório continua code=false.
    fs.writeFileSync(path.join(dir, 'docs/b.md'), '# b\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'doc');
    const d = spawnSync(process.execPath, [SCRIPT, 'HEAD^1', 'HEAD'], { cwd: dir, encoding: 'utf8' });
    assert.equal(d.status, 0);
    assert.equal(d.stdout.trim(), 'code=false');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// Escolha do implementador (a sabotagem "tirar --no-renames" do BRIEF não deixa T-13 vermelho: sem a flag o git
// devolve `R100`, que o detector já trata como code=true). Esta guarda trava a flag pelo comando que o git recebe.
test('T-13b: o CLI chama o git com --no-renames, --name-status e -z', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ci-escopo-t13b-'));
  try {
    git(dir, 'init', '-q');
    fs.writeFileSync(path.join(dir, 'a.md'), '# a\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'um');
    fs.writeFileSync(path.join(dir, 'a.md'), '# b\n');
    git(dir, 'commit', '-q', '-am', 'dois');
    const trace = path.join(dir, '.git', 'trace.txt');
    const r = spawnSync(process.execPath, [SCRIPT, 'HEAD^1', 'HEAD'], {
      cwd: dir,
      encoding: 'utf8',
      env: { ...process.env, GIT_TRACE: trace },
    });
    assert.equal(r.status, 0);
    const texto = fs.readFileSync(trace, 'utf8');
    const chamada = texto.split('\n').find((l) => /built-in: git .*diff/.test(l));
    assert.ok(chamada, `chamada do git não achada no trace: ${texto}`);
    for (const parte of ['--no-renames', '--name-status', '-z']) {
      assert.ok(chamada.includes(parte), `falta ${parte} em: ${chamada}`);
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
