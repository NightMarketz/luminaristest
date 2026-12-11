// node --test scripts/fila-docs.test.mjs
// Critérios 1–4 do DoR de docs/plano/nos/GOV-FILA-DOCS.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { avaliar, formatar } from './fila-docs.mjs';

const AGORA = new Date('2026-12-09T12:00:00Z');
const pr = (number, files, { isDraft = false, createdAt = '2026-12-09T00:00:00Z' } = {}) => ({
  number,
  isDraft,
  createdAt,
  files: files.map((p) => ({ path: p })),
});
const linha = (res, arquivo) => res.find((l) => l.arquivo === arquivo);

test('1: dois PRs fora de draft no mesmo arquivo quente → CHEIO com os dois números', () => {
  const res = avaliar([pr(10, ['CLAUDE.md']), pr(11, ['CLAUDE.md', 'x.ts'])], AGORA);
  const l = linha(res, 'CLAUDE.md');
  assert.equal(l.cheio, true);
  assert.deepEqual(l.abertos.map((p) => p.number), [10, 11]);
  assert.match(formatar(res), /^CHEIO 2\/1 CLAUDE\.md · #10 #11$/m);
});

test('1b: um PR só → OK', () => {
  const l = linha(avaliar([pr(10, ['CLAUDE.md'])], AGORA), 'CLAUDE.md');
  assert.equal(l.cheio, false);
});

test('1c: vaga tomada por um PR → a saída diz OCUPADO, não OK', () => {
  const txt = formatar(avaliar([pr(10, ['CLAUDE.md'])], AGORA));
  assert.match(txt, /^OCUPADO 1\/1 CLAUDE\.md · #10$/m);
  assert.match(txt, /^OK +0\/1 /m);
});

test('2: PR com mais de 48 h → VELHO; com 47 h não', () => {
  const res = avaliar(
    [pr(20, ['.claude/prompts/maestro.md'], { createdAt: '2026-12-07T11:00:00Z' }), pr(21, ['CLAUDE.md'], { createdAt: '2026-12-07T13:00:00Z' })],
    AGORA,
  );
  assert.deepEqual(linha(res, '.claude/prompts/maestro.md').velhos, [20]);
  assert.deepEqual(linha(res, 'CLAUDE.md').velhos, []);
  assert.match(formatar(res), /#20\(VELHO\) · VELHO/);
});

test('3: draft não conta para o WIP', () => {
  const l = linha(avaliar([pr(30, ['CLAUDE.md']), pr(31, ['CLAUDE.md'], { isDraft: true })], AGORA), 'CLAUDE.md');
  assert.equal(l.cheio, false);
  assert.deepEqual(l.abertos.map((p) => p.number), [30]);
});

test('3b: arquivo fora da lista quente não aparece; caminho é exato', () => {
  const res = avaliar([pr(40, ['docs/CLAUDE.md', 'server/x.ts'])], AGORA);
  assert.equal(linha(res, 'CLAUDE.md').abertos.length, 0);
  assert.equal(res.some((l) => l.arquivo === 'server/x.ts'), false);
});

test('3c: só conta PRs da mesma base; PR para integration/* não ocupa a vaga da main', () => {
  const prs = [pr(60, ['CLAUDE.md']), { ...pr(61, ['CLAUDE.md']), baseRefName: 'integration/x' }, { ...pr(62, ['CLAUDE.md']), baseRefName: 'main' }];
  assert.deepEqual(linha(avaliar(prs, AGORA), 'CLAUDE.md').abertos.map((p) => p.number), [60, 62]);
  assert.deepEqual(linha(avaliar(prs, AGORA, undefined, 'integration/x'), 'CLAUDE.md').abertos.map((p) => p.number), [61]);
});

test('4: CLI com --entrada só lê e não escreve no disco', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fila-docs-'));
  const arq = path.join(dir, 'prs.json');
  fs.writeFileSync(arq, JSON.stringify([pr(50, ['CLAUDE.md']), pr(51, ['CLAUDE.md'])]));
  const antes = fs.readdirSync(dir);
  const r = spawnSync(process.execPath, [fileURLToPath(new URL('./fila-docs.mjs', import.meta.url)), '--entrada', arq], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /CHEIO 2\/1 CLAUDE\.md/);
  assert.deepEqual(fs.readdirSync(dir), antes);
  fs.rmSync(dir, { recursive: true });
});

test('4b: --json devolve JSON parseável com cheio e velhos por arquivo', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fila-docs-'));
  const arq = path.join(dir, 'prs.json');
  fs.writeFileSync(arq, JSON.stringify([pr(50, ['CLAUDE.md']), pr(51, ['CLAUDE.md'])]));
  const r = spawnSync(process.execPath, [fileURLToPath(new URL('./fila-docs.mjs', import.meta.url)), '--entrada', arq, '--json'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const saida = JSON.parse(r.stdout);
  assert.equal(saida.base, 'main');
  const l = saida.linhas.find((x) => x.arquivo === 'CLAUDE.md');
  assert.equal(l.cheio, true);
  assert.deepEqual(l.abertos.map((p) => p.number), [50, 51]);
  fs.rmSync(dir, { recursive: true });
});
