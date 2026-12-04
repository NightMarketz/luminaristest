// Prova do piso em ratchet: roda uma cópia do gate de cobertura do server num repositório temporário.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = fileURLToPath(new URL('../..', import.meta.url));
const GATE = ['server', 'scripts', 'coverage-gate.js'].join('/');
const config = (statements) => `module.exports = { coverageThreshold: { global: { statements: ${statements}, branches: 0, functions: 0, lines: 0 } } };\n`;

function montar(pisoDaBase) {
  const repo = mkdtempSync(join(tmpdir(), 'piso-'));
  const gravar = (caminho, texto) => {
    mkdirSync(dirname(join(repo, caminho)), { recursive: true });
    writeFileSync(join(repo, caminho), texto);
  };
  const git = (...a) => execFileSync('git', ['-C', repo, '-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'core.autocrlf=false', ...a], { stdio: 'pipe' });
  gravar(GATE, readFileSync(join(RAIZ, GATE), 'utf8'));
  gravar('server/jest.config.js', config(pisoDaBase));
  // metade das instruções coberta: 50%
  const pos = { start: { line: 1, column: 0 }, end: { line: 1, column: 1 } };
  gravar('shards/a/coverage-final.json', JSON.stringify({ '/x/a.js': { path: '/x/a.js', statementMap: { 0: pos, 1: pos }, fnMap: {}, branchMap: {}, s: { 0: 1, 1: 0 }, f: {}, b: {} } }));
  git('init', '-q');
  git('add', '-A');
  git('commit', '-qm', 'base');
  const rodar = (piso, ...args) => {
    gravar('server/jest.config.js', config(piso));
    return spawnSync(process.execPath, [join(repo, GATE), join(repo, 'shards'), ...args], { encoding: 'utf8', env: { ...process.env, COVERAGE_SHARDS: '1', NODE_PATH: join(RAIZ, 'node_modules') } });
  };
  return { rodar, fim: () => rmSync(repo, { recursive: true, force: true }) };
}

test('piso igual ou maior que o da base e coberto passa, e a folga é anunciada', () => {
  const { rodar, fim } = montar(40);
  const r = rodar(45, '--base', 'HEAD');
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /dá para subir o piso até 50%/);
  fim();
});

test('piso que desce reprova mesmo coberto; sem --base passa', () => {
  const { rodar, fim } = montar(45);
  const r = rodar(40, '--base', 'HEAD');
  assert.equal(r.status, 1);
  assert.match(r.stderr, /o piso de statements desceu: 45% na base, 40% aqui/);
  assert.equal(rodar(40).status, 0);
  fim();
});

test('cobertura abaixo do piso reprova, e base ilegível não é pulada', () => {
  const { rodar, fim } = montar(40);
  assert.equal(rodar(51, '--base', 'HEAD').status, 1);
  assert.notEqual(rodar(40, '--base', 'ref-que-nao-existe').status, 0);
  fim();
});
