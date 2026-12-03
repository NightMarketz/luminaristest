// node --test scripts/baseline-so-encolhe.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BASELINE, CONFIG, REGRA, decidir, entradasDaRegra } from './baseline-so-encolhe.mjs';

const SCRIPT = fileURLToPath(new URL('./baseline-so-encolhe.mjs', import.meta.url));

const u10 = (from, to = 'lib/services/user.service.ts') => ({ type: 'dependency', from, to, rule: { severity: 'error', name: REGRA } });
const outra = { type: 'dependency', from: 'lib/a.ts', to: 'features/b.ts', rule: { severity: 'error', name: 'U2-lib-not-ui' } };
const baseline = (...entradas) => JSON.stringify([outra, ...entradas], null, 2);
const COM_REGRA = `module.exports = { forbidden: [{ name: '${REGRA}' }] };\n`;
const SEM_REGRA = `module.exports = { forbidden: [{ name: 'U1-no-direct-api-client' }] };\n`;

test('conta só as entradas da regra', () => {
  assert.equal(entradasDaRegra(baseline(u10('pages/a.tsx'), u10('pages/b.tsx'))).length, 2);
  assert.equal(entradasDaRegra(baseline()).length, 0);
  assert.throws(() => entradasDaRegra('{}'), /não é um array/);
});

test('igual passa', () => {
  const b = baseline(u10('pages/a.tsx'), u10('pages/b.tsx'));
  const r = decidir({ configBase: COM_REGRA, baselineBase: b, baselineAtual: b });
  assert.equal(r.ok, true);
  assert.match(r.motivo, /2 entradas \(base: 2\)/);
});

test('encolheu passa', () => {
  const r = decidir({
    configBase: COM_REGRA,
    baselineBase: baseline(u10('pages/a.tsx'), u10('pages/b.tsx')),
    baselineAtual: baseline(u10('pages/a.tsx')),
  });
  assert.equal(r.ok, true);
});

test('cresceu falha e nomeia a aresta nova', () => {
  const r = decidir({
    configBase: COM_REGRA,
    baselineBase: baseline(u10('pages/a.tsx')),
    baselineAtual: baseline(u10('pages/a.tsx'), u10('features/x/components/Novo.tsx')),
  });
  assert.equal(r.ok, false);
  assert.match(r.motivo, /cresceu: 1 na base → 2 aqui/);
  assert.match(r.motivo, /\+ features\/x\/components\/Novo\.tsx → lib\/services\/user\.service\.ts/);
  assert.doesNotMatch(r.motivo, /\+ pages\/a\.tsx/);
});

test('entrada de outra regra não conta: só a U10 é travada', () => {
  const r = decidir({
    configBase: COM_REGRA,
    baselineBase: JSON.stringify([u10('pages/a.tsx')]),
    baselineAtual: JSON.stringify([u10('pages/a.tsx'), outra, { ...outra, from: 'lib/c.ts' }]),
  });
  assert.equal(r.ok, true);
});

test('base sem a regra é dispensa (o PR que cria a regra)', () => {
  const r = decidir({ configBase: SEM_REGRA, baselineBase: baseline(), baselineAtual: baseline(u10('pages/a.tsx')) });
  assert.equal(r.ok, true);
  assert.match(r.motivo, /^dispensa: a base ainda não tem a regra/);
  assert.match(r.motivo, /entra com 1 entradas/);
});

test('base ilegível falha, não pula', () => {
  const atual = baseline(u10('pages/a.tsx'));
  assert.equal(decidir({ configBase: null, baselineBase: null, baselineAtual: atual }).ok, false);
  assert.equal(decidir({ configBase: COM_REGRA, baselineBase: null, baselineAtual: atual }).ok, false);
  assert.equal(decidir({ configBase: COM_REGRA, baselineBase: 'não é json', baselineAtual: atual }).ok, false);
});

test('baseline do checkout ilegível falha', () => {
  const r = decidir({ configBase: COM_REGRA, baselineBase: baseline(), baselineAtual: '[' });
  assert.equal(r.ok, false);
  assert.match(r.motivo, /baseline do checkout ilegível/);
});

// CLI num repositório de mentira: a base é um commit, o "PR" é o arquivo no disco.
function repo({ config, entradasBase }) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'baseline-so-encolhe-'));
  const git = (...args) => execFileSync('git', args, { cwd: raiz, stdio: 'pipe' });
  git('init', '-q');
  git('config', 'user.email', 'teste@example.invalid');
  git('config', 'user.name', 'teste');
  git('config', 'commit.gpgsign', 'false');
  fs.mkdirSync(path.join(raiz, 'my-app'));
  fs.writeFileSync(path.join(raiz, CONFIG), config);
  fs.writeFileSync(path.join(raiz, BASELINE), baseline(...entradasBase));
  git('add', '.');
  git('commit', '-q', '-m', 'base');
  return {
    raiz,
    grava: (...entradas) => fs.writeFileSync(path.join(raiz, BASELINE), baseline(...entradas)),
    roda: (ref = 'HEAD', cwd = raiz) => spawnSync(process.execPath, [SCRIPT, '--base', ref], { cwd, encoding: 'utf8' }),
    apaga: () => fs.rmSync(raiz, { recursive: true, force: true }),
  };
}

test('CLI: cresceu → exit 1; igual e menor → exit 0; roda também de dentro de my-app/', () => {
  const r = repo({ config: COM_REGRA, entradasBase: [u10('pages/a.tsx'), u10('pages/b.tsx')] });
  try {
    r.grava(u10('pages/a.tsx'), u10('pages/b.tsx'), u10('pages/c.tsx'));
    const cresceu = r.roda();
    assert.equal(cresceu.status, 1, cresceu.stdout + cresceu.stderr);
    assert.match(cresceu.stderr, /cresceu: 2 na base → 3 aqui/);
    assert.match(cresceu.stderr, /\+ pages\/c\.tsx/);
    assert.equal(r.roda('HEAD', path.join(r.raiz, 'my-app')).status, 1);

    r.grava(u10('pages/a.tsx'), u10('pages/b.tsx'));
    assert.equal(r.roda().status, 0);
    r.grava(u10('pages/a.tsx'));
    const menor = r.roda();
    assert.equal(menor.status, 0);
    assert.match(menor.stdout, /1 entradas \(base: 2\)/);
  } finally {
    r.apaga();
  }
});

test('CLI: base sem a regra → exit 0 com a dispensa impressa', () => {
  const r = repo({ config: SEM_REGRA, entradasBase: [] });
  try {
    r.grava(u10('pages/a.tsx'));
    const saida = r.roda();
    assert.equal(saida.status, 0, saida.stderr);
    assert.match(saida.stdout, /dispensa: a base ainda não tem a regra/);
  } finally {
    r.apaga();
  }
});

test('CLI: ref de base que não existe → exit 1; sem --base → exit 2', () => {
  const r = repo({ config: COM_REGRA, entradasBase: [u10('pages/a.tsx')] });
  try {
    const semBase = r.roda('ref-que-nao-existe');
    assert.equal(semBase.status, 1);
    assert.match(semBase.stderr, /não consegui ler .* na base/);
    assert.equal(spawnSync(process.execPath, [SCRIPT], { cwd: r.raiz, encoding: 'utf8' }).status, 2);
  } finally {
    r.apaga();
  }
});
