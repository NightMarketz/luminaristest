// node --test scripts/worktree-deps.test.mjs
// A chamada do gerador de `.env` sintético pelo worktree-deps (BRIEF HARNESS fase D, item 9; D4 de
// D-2026-12-02-LINHA-DETERMINISTICA). O gerador em si é coberto por harness/__tests__/gerar-sintetico.test.ts. Cada
// teste roda o worktree-deps de verdade numa raiz temporária, com `npm` e `npx` falsos, `node_modules` em pasta própria
// (nenhuma junção é criada) e conteúdo fictício. Só módulos `node:`: o job do CI não instala dependência.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const GERADOR = 'harness/env/gerar-sintetico.mjs';
const DESTINOS = ['server/.env', 'my-app/.env.local'];
const EXEMPLOS = {
  'server/.env.example': 'PORTA_FICTICIA=1234\nJWT_SECRET=troque\n',
  'my-app/.env.example': 'NEXT_PUBLIC_FICTICIA=abc\n',
};
const PASTAS = ['node_modules', 'my-app/node_modules', 'server/node_modules', 'harness/node_modules'];

const novoDir = () => fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'worktree-deps-test-')));
const escrever = (raiz, rel, texto) => {
  fs.mkdirSync(path.dirname(path.join(raiz, rel)), { recursive: true });
  fs.writeFileSync(path.join(raiz, rel), texto);
};
const ler = (raiz, rel) => fs.readFileSync(path.join(raiz, rel), 'utf8');
const existe = (raiz, rel) => fs.existsSync(path.join(raiz, rel));

function raizFalsa({ gerador = true, exemplos = true, destinos = {} } = {}) {
  const raiz = novoDir();
  for (const f of ['package.json', 'package-lock.json', 'server/package.json', 'my-app/package.json', 'harness/package.json']) {
    escrever(raiz, f, '{}\n');
  }
  escrever(raiz, 'server/prisma/schema.prisma', '');
  for (const p of PASTAS) fs.mkdirSync(path.join(raiz, p), { recursive: true });
  for (const f of ['scripts/worktree-deps.mjs', ...(gerador ? [GERADOR] : [])]) {
    escrever(raiz, f, fs.readFileSync(path.join(REPO, f)));
  }
  if (exemplos) for (const [f, texto] of Object.entries(EXEMPLOS)) escrever(raiz, f, texto);
  for (const [f, texto] of Object.entries(destinos)) escrever(raiz, f, texto);
  return raiz;
}

function rodar(raiz, { deposito = novoDir(), preload } = {}) {
  const bin = novoDir();
  for (const nome of ['npm', 'npx']) {
    if (process.platform === 'win32') fs.writeFileSync(path.join(bin, `${nome}.cmd`), '@exit /b 0\r\n');
    else fs.writeFileSync(path.join(bin, nome), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
  }
  const chave = Object.keys(process.env).find((k) => k.toUpperCase() === 'PATH') ?? 'PATH';
  const env = { ...process.env, [chave]: `${bin}${path.delimiter}${process.env[chave]}`, LUMINARIS_DEPS_STORE: deposito };
  const args = [...(preload ? ['--import', pathToFileURL(preload).href] : []), path.join(raiz, 'scripts', 'worktree-deps.mjs')];
  const r = spawnSync(process.execPath, args, { cwd: raiz, env, encoding: 'utf8' });
  return { ...r, saida: `${r.stdout}${r.stderr}` };
}

function assereGerados(raiz, r) {
  assert.equal(r.status, 0, r.saida);
  assert.match(ler(raiz, 'server/.env'), /^PORTA_FICTICIA=1234$/m);
  assert.match(ler(raiz, 'server/.env'), /^JWT_SECRET=sintetico-[0-9a-f]{64}$/m);
  assert.match(ler(raiz, 'my-app/.env.local'), /^NEXT_PUBLIC_FICTICIA=abc$/m);
}

test('faltando os dois .env: gera os dois', () => {
  const raiz = raizFalsa();
  assereGerados(raiz, rodar(raiz));
});

test('faltando os dois .env com as dependências já ligadas: gera os dois', () => {
  const raiz = raizFalsa();
  const deposito = novoDir();
  const primeira = rodar(raiz, { deposito });
  assert.equal(primeira.status, 0, primeira.saida);
  const entrada = path.join(deposito, fs.readdirSync(deposito).find((n) => /^ws-[0-9a-f]{12}$/.test(n)));
  for (const f of DESTINOS) fs.rmSync(path.join(raiz, f), { force: true });
  // Sem criar junção: o preload faz as quatro pastas responderem como já ligadas à entrada do depósito.
  const preload = path.join(novoDir(), 'ja-ligadas.mjs');
  fs.writeFileSync(
    preload,
    `import fs from 'node:fs';
import path from 'node:path';
const { lstatSync, realpathSync } = fs;
const ligadas = new Map(${JSON.stringify(PASTAS)}.map((p) => [path.join(process.cwd(), p), path.join(${JSON.stringify(entrada)}, p)]));
fs.lstatSync = (p, o) => (ligadas.has(p) ? { isSymbolicLink: () => true } : lstatSync(p, o));
fs.realpathSync = (p, o) => ligadas.get(p) ?? realpathSync(p, o);
`,
  );
  const r = rodar(raiz, { deposito, preload });
  assert.match(r.stdout, /workspace: já aponta para/, r.saida);
  assereGerados(raiz, r);
});

test('os dois .env existem: bytes intactos e o gerador não é chamado', () => {
  const destinos = { 'server/.env': 'FICTICIO=server\r\n', 'my-app/.env.local': 'FICTICIO=my-app' };
  const raiz = raizFalsa({ destinos });
  const r = rodar(raiz);
  assert.equal(r.status, 0, r.saida);
  for (const [f, texto] of Object.entries(destinos)) assert.equal(ler(raiz, f), texto);
  assert.doesNotMatch(r.saida, /^gerado:|RECUSA|AVISO: \.env/m);
});

for (const [presente, ausente] of [DESTINOS, [...DESTINOS].reverse()]) {
  test(`só ${presente} existe: nada é tocado e não falha`, () => {
    const raiz = raizFalsa({ destinos: { [presente]: 'FICTICIO=1\n' } });
    const r = rodar(raiz);
    assert.equal(r.status, 0, r.saida);
    assert.equal(ler(raiz, presente), 'FICTICIO=1\n');
    assert.equal(existe(raiz, ausente), false);
    assert.doesNotMatch(r.saida, /^gerado:|RECUSA/m);
  });
}

test('gerador ausente: não falha e nada é criado', () => {
  const raiz = raizFalsa({ gerador: false });
  const r = rodar(raiz);
  assert.equal(r.status, 0, r.saida);
  assert.doesNotMatch(r.saida, /AVISO: \.env/);
  for (const f of DESTINOS) assert.equal(existe(raiz, f), false);
});

test('gerador recusa (exemplo ausente): uma linha de aviso, e o exit code é o das dependências', () => {
  const raiz = raizFalsa({ exemplos: false });
  const r = rodar(raiz);
  assert.equal(r.status, 0, r.saida);
  assert.equal(r.stdout.split(/\r?\n/).filter((l) => /^AVISO: \.env sintético/.test(l)).length, 1, r.saida);
  for (const f of DESTINOS) assert.equal(existe(raiz, f), false);
});
