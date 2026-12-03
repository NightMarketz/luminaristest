// Roda o passo `diff` do job `changes` (extraído do ci.yml) num repo git temporário, como num push na main.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const yml = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const bloco = yml.split('      - id: diff\n')[1].split('        run: |\n')[1].split('\n  # ')[0];
const passo = bloco.split('\n').map((l) => l.slice(10)).join('\n');
// No Windows, `bash` do PATH pode ser o do WSL: usa o do Git.
const gitBash = join(process.env.ProgramFiles ?? '', 'Git', 'bin', 'bash.exe');
const bash = process.platform === 'win32' && existsSync(gitBash) ? gitBash : 'bash';

function roda(commits, { before, evento = 'push' } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'ci-changes-'));
  const git = (...a) => execFileSync('git', a, { cwd: dir, encoding: 'utf8' }).trim();
  const commit = (arquivos) => {
    for (const f of arquivos) {
      mkdirSync(dirname(join(dir, f)), { recursive: true });
      writeFileSync(join(dir, f), `${Math.random()}\n`);
    }
    git('add', '-A');
    git('-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', 'commit', '-qm', 'c', '--allow-empty');
    return git('rev-parse', 'HEAD');
  };
  try {
    git('init', '-q');
    const base = commit(['LEIAME.md']);
    git('remote', 'add', 'origin', '.');
    git('config', 'uploadpack.allowAnySHA1InWant', 'true');
    for (const c of commits) commit(c);
    writeFileSync(join(dir, '.git', 'event.json'), JSON.stringify({ before: before ?? base }));
    const saida = join(dir, '.git', 'out');
    writeFileSync(join(dir, '.git', 'passo.sh'), passo);
    execFileSync(bash, ['.git/passo.sh'], {
      cwd: dir,
      stdio: 'pipe',
      env: { ...process.env, GITHUB_EVENT_NAME: evento, GITHUB_EVENT_PATH: join(dir, '.git', 'event.json'), GITHUB_OUTPUT: saida },
    });
    return readFileSync(saida, 'utf8').trim();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('arquivos do #1512 caem no caminho leve', () => {
  assert.equal(roda([['docs/plano/nos/HARNESS.md', 'scripts/classe-risco.mjs', 'scripts/classe-risco.test.mjs']]), 'code=false');
});

test('arquivo de server, script usado pelo build e desconhecido rodam tudo', () => {
  for (const f of ['server/src/app.ts', 'scripts/heavy-slot.cjs', 'scripts/test-scope-guard.cjs', 'scripts/novo.mjs',
    '.github/workflows/ci.yml', 'docs/architecture/lint-layer-gate.md', 'package-lock.json']) {
    assert.equal(roda([['scripts/lacunas.mjs', f]]), 'code=true', f);
  }
});

test('o push conta o intervalo inteiro, não só o último commit', () => {
  assert.equal(roda([['server/src/app.ts'], ['docs/x.md']]), 'code=true');
});

test('diff vazio, base ausente ou indisponível e evento desconhecido rodam tudo', () => {
  assert.equal(roda([[]]), 'code=true');
  for (const before of ['', '0'.repeat(40), 'a'.repeat(40)]) assert.equal(roda([['docs/x.md']], { before }), 'code=true', before);
  assert.equal(roda([['docs/x.md']], { evento: 'workflow_dispatch' }), 'code=true');
});
