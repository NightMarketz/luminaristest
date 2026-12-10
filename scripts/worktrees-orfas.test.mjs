// node --test scripts/worktrees-orfas.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT = fileURLToPath(new URL('./worktrees-orfas.mjs', import.meta.url));

function cenario(fn) {
  const raiz = mkdtempSync(join(tmpdir(), 'wt-orfas-'));
  const repo = join(raiz, 'repo');
  const git = (cwd, ...a) => execFileSync('git', ['-C', cwd, '-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...a], { encoding: 'utf8', stdio: 'pipe' });
  try {
    execFileSync('git', ['init', '-q', '-b', 'main', repo]);
    writeFileSync(join(repo, 'a.txt'), 'a\n');
    git(repo, 'add', '-A');
    git(repo, 'commit', '-qm', 'base');
    const wt = (nome) => {
      const dir = join(raiz, nome);
      git(repo, 'worktree', 'add', '-q', '-b', nome, dir);
      return dir;
    };
    const prs = join(raiz, 'prs.json');
    writeFileSync(prs, '[]');
    const roda = (...a) => spawnSync(process.execPath, [SCRIPT, '--alvo', 'main', '--prs', prs, ...a], { cwd: repo, encoding: 'utf8' });
    fn({ raiz, repo, git, wt, roda, prs });
  } finally {
    rmSync(raiz, { recursive: true, force: true });
  }
}

test('sem worktree sobrando o gate passa', () => cenario(({ roda }) => {
  const r = roda('--gate');
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /worktrees: 1 /);
}));

test('órfã, suja e removível são classificadas; o gate sai 1 e o --md diz como resolver sem apagar nada', () => cenario(({ raiz, git, wt, roda }) => {
  const orfa = wt('orfa');
  writeFileSync(join(orfa, 'b.txt'), 'b\n');
  git(orfa, 'add', '-A');
  git(orfa, 'commit', '-qm', 'b');
  writeFileSync(join(wt('suja'), 'a.txt'), 'mudou\n');
  wt('limpa');
  const md = join(raiz, 'w.md');
  const r = roda('--gate', '--md', md, '--orfa-horas', '0', '--suja-horas', '0', '--recente-horas', '0', '--max-seguras', '0');
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /segura-remover 1, orfa-commits 1, suja 1/);
  assert.match(readFileSync(md, 'utf8'), /git worktree remove ".*limpa"/);
  assert.equal(roda('--orfa-horas', '0').status, 0, 'sem --gate só relata');
}));

test('PR aberto protege a worktree; teto total reprova', () => cenario(({ wt, roda, prs }) => {
  wt('com-pr');
  writeFileSync(prs, JSON.stringify([{ number: 7, state: 'OPEN', headRefName: 'com-pr', headRefOid: 'x' }]));
  assert.match(roda().stdout, /pr-aberto 1/);
  assert.equal(roda('--gate', '--max-total', '1').status, 1);
}));

test('erro de medição sai 2', () => cenario(({ roda }) => {
  assert.equal(roda('--gate', '--alvo', 'nao-existe').status, 2);
  assert.equal(roda('--gate', '--max-total', 'x').status, 2);
}));
