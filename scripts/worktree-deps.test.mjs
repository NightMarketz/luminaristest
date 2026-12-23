// L-20261203-053422-fdb0: `git worktree remove` deixa para trás a pasta de worktree com junções. A opção `--remover`
// tira os links sem seguir o destino. Tudo aqui roda em repositório e worktree temporários, criados pelo próprio teste.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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
