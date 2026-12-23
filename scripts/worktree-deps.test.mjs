// L-20261203-053422-fdb0: `git worktree remove` deixa para trás a pasta de worktree com junções. A opção `--remover`
// tira os links sem seguir o destino. Tudo aqui roda em repositório e worktree temporários, criados pelo próprio teste.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'worktree-deps.mjs');
const PASTAS = ['node_modules', 'my-app/node_modules', 'server/node_modules'];

function montar(t) {
  const base = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'wt-remover-')));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const repo = path.join(base, 'repo');
  const wt = path.join(base, 'wt');
  const deposito = path.join(base, 'deposito');
  const git = (...a) => execFileSync('git', ['-C', repo, '-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'core.autocrlf=false', ...a], { encoding: 'utf8' });
  fs.mkdirSync(repo);
  git('init', '-q');
  for (const p of ['my-app', 'server']) {
    fs.mkdirSync(path.join(repo, p));
    fs.writeFileSync(path.join(repo, p, 'a.txt'), 'a');
  }
  fs.writeFileSync(path.join(repo, '.gitignore'), 'node_modules/\n.env\nserver/generated/\n');
  git('add', '.');
  git('commit', '-qm', 'base');
  git('worktree', 'add', '-q', '-b', 'x', wt);
  for (const p of PASTAS) {
    fs.mkdirSync(path.join(deposito, p), { recursive: true });
    fs.writeFileSync(path.join(deposito, p, 'marca'), p);
    fs.symlinkSync(path.join(deposito, p), path.join(wt, p), 'junction');
  }
  fs.mkdirSync(path.join(wt, 'server/generated'));
  fs.writeFileSync(path.join(wt, 'server/generated/cliente.js'), 'gerado');
  const remover = (alvo = wt) => spawnSync(process.execPath, [SCRIPT, '--remover', alvo], { cwd: repo, encoding: 'utf8' });
  const intacto = () => PASTAS.every((p) => fs.readFileSync(path.join(deposito, p, 'marca'), 'utf8') === p);
  const juncoes = () => PASTAS.every((p) => fs.lstatSync(path.join(wt, p), { throwIfNoEntry: false })?.isSymbolicLink());
  return { base, repo, wt, git, remover, intacto, juncoes };
}

test('--remover tira as junções sem tocar o destino, desregistra a worktree e não sobra pasta', (t) => {
  const { wt, git, remover, intacto } = montar(t);
  const r = remover();
  assert.equal(r.status, 0, r.stderr);
  assert.equal(fs.existsSync(wt), false);
  assert.ok(intacto());
  assert.doesNotMatch(git('worktree', 'list'), /\bwt\b.*\[x\]/);
});

for (const [nome, arquivo] of [['arquivo não salvo', 'rascunho.txt'], ['mudança em arquivo versionado', 'server/a.txt'], ['arquivo ignorado fora do esperado', 'server/.env']]) {
  test(`--remover para e não mexe em nada quando há ${nome}`, (t) => {
    const { wt, remover, intacto, juncoes } = montar(t);
    fs.writeFileSync(path.join(wt, arquivo), 'meu');
    const r = remover();
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stderr, new RegExp(path.basename(arquivo).replace('.', '\\.')));
    assert.equal(fs.readFileSync(path.join(wt, arquivo), 'utf8'), 'meu');
    assert.ok(juncoes() && intacto());
  });
}

test('--remover devolve as junções quando o git recusa a remoção (worktree travada)', (t) => {
  const { wt, git, remover, intacto, juncoes } = montar(t);
  git('worktree', 'lock', wt);
  assert.equal(remover().status, 1);
  assert.ok(juncoes() && intacto());
});

test('--remover recusa o checkout principal e pasta que não é worktree', (t) => {
  const { base, repo, remover } = montar(t);
  for (const alvo of [repo, path.join(base, 'deposito')]) {
    assert.equal(remover(alvo).status, 1);
    assert.ok(fs.existsSync(alvo));
  }
});

// ───── `.env` sintético (BRIEF HARNESS fase D, item 9) ─────
// O gerador em si é coberto por harness/__tests__/gerar-sintetico.test.ts. Cada teste roda o worktree-deps de verdade
// numa raiz temporária, com `npm` e `npx` falsos, `node_modules` em pasta própria e conteúdo fictício.

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const GERADOR = 'harness/env/gerar-sintetico.mjs';
const DESTINOS = ['server/.env', 'my-app/.env.local'];
const EXEMPLOS = {
  'server/.env.example': 'PORTA_FICTICIA=1234\nJWT_SECRET=troque\n',
  'my-app/.env.example': 'NEXT_PUBLIC_FICTICIA=abc\n',
};
const PASTAS_WS = ['node_modules', 'my-app/node_modules', 'server/node_modules', 'harness/node_modules'];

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
  for (const p of PASTAS_WS) fs.mkdirSync(path.join(raiz, p), { recursive: true });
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
const ligadas = new Map(${JSON.stringify(PASTAS_WS)}.map((p) => [path.join(process.cwd(), p), path.join(${JSON.stringify(entrada)}, p)]));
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

test('o .worktreeinclude não manda copiar nenhum arquivo', () => {
  const linhas = fs.readFileSync(path.join(REPO, '.worktreeinclude'), 'utf8').split(/\r?\n/);
  assert.deepEqual(linhas.filter((l) => l.trim() && !l.startsWith('#')), []);
});

// ───── `--remover` com o `.env` sintético ─────
// Repositório e worktree temporários; o sintético é criado pelo próprio worktree-deps, rodado dentro da worktree.

function comSintetico(t, { preexistente } = {}) {
  const origem = raizFalsa();
  t.after(() => fs.rmSync(origem, { recursive: true, force: true }));
  const base = novoDir();
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const wt = path.join(base, 'wt');
  const git = (...a) => execFileSync('git', ['-C', origem, '-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'core.autocrlf=false', ...a], { encoding: 'utf8' });
  git('init', '-q');
  escrever(origem, '.gitignore', 'node_modules/\n.env\n.env.local\n*.db\n');
  git('add', '.gitignore', 'package.json', 'package-lock.json', 'server', 'my-app/package.json', 'my-app/.env.example', 'harness', 'scripts');
  git('commit', '-qm', 'base');
  git('worktree', 'add', '-q', '-b', 'x', wt);
  for (const p of PASTAS_WS) fs.mkdirSync(path.join(wt, p), { recursive: true });
  if (preexistente) for (const f of DESTINOS) escrever(wt, f, preexistente);
  const r = rodar(wt);
  assert.equal(r.status, 0, r.saida);
  // as pastas vazias acima só servem para o worktree-deps não instalar nada
  for (const p of PASTAS_WS) fs.rmSync(path.join(wt, p), { recursive: true, force: true });
  const registro = path.join(git('-C', wt, 'rev-parse', '--absolute-git-dir').trim(), 'luminaris-env-sintetico.json');
  const remover = () => spawnSync(process.execPath, [path.join(origem, 'scripts/worktree-deps.mjs'), '--remover', wt], { cwd: origem, encoding: 'utf8' });
  const parou = (nome) => {
    const res = remover();
    assert.equal(res.status, 1, res.stdout);
    assert.ok(res.stderr.includes(nome), res.stderr);
    for (const f of DESTINOS) assert.ok(existe(wt, f), f);
  };
  return { wt, registro, saida: r.saida, remover, parou };
}

test('--remover: sintético com hash igual ao registrado sai junto com a worktree', (t) => {
  const { wt, registro, saida, remover } = comSintetico(t);
  const hashes = Object.values(JSON.parse(fs.readFileSync(registro, 'utf8')));
  assert.equal(hashes.length, 2);
  for (const h of hashes) assert.ok(!saida.includes(h), 'o hash não vai para o log');
  const r = remover();
  assert.equal(r.status, 0, r.stderr);
  assert.equal(fs.existsSync(wt), false);
});

for (const f of DESTINOS) {
  test(`--remover para quando ${f} mudou um byte`, (t) => {
    const { wt, parou } = comSintetico(t);
    fs.appendFileSync(path.join(wt, f), 'x');
    parou(f);
  });
}

for (const [nome, estragar] of [
  ['não há registro', (registro) => fs.rmSync(registro)],
  ['o registro está ilegível', (registro) => fs.writeFileSync(registro, '{quebrado')],
]) {
  test(`--remover para quando ${nome}`, (t) => {
    const { registro, parou } = comSintetico(t);
    estragar(registro);
    parou('server/.env');
  });
}

test('--remover: .env que já existia não ganha registro e para', (t) => {
  const { registro, parou } = comSintetico(t, { preexistente: 'FICTICIO=meu\n' });
  assert.equal(fs.existsSync(registro), false);
  parou('server/.env');
});

test('--remover para quando há um banco local junto do sintético', (t) => {
  const { wt, parou } = comSintetico(t);
  escrever(wt, 'server/prisma/dev.db', 'banco');
  parou('server/prisma/');
});

test('--remover para quando o .env é um link, mesmo com o conteúdo igual', (t) => {
  const { wt, parou } = comSintetico(t);
  const alvo = path.join(novoDir(), 'alvo');
  const env = path.join(wt, 'server/.env');
  fs.renameSync(env, alvo);
  try {
    fs.symlinkSync(alvo, env, 'file');
  } catch (e) {
    if (e.code === 'EPERM') return t.skip('esta máquina não cria link de arquivo');
    throw e;
  }
  parou('server/.env');
});
