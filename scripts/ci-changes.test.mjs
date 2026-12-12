// O passo `diff` do job `changes` do ci.yml, rodado de verdade num repo git temporário, como num PR.
// A decisão `code=` mora em scripts/ci-escopo.mjs (casos finos em ci-escopo.test.mjs); aqui se trava a
// fiação dela no ci.yml e a regra própria `harness=`, ambas de falha fechada.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const yml = readFileSync(join(RAIZ, '.github/workflows/ci.yml'), 'utf8').replace(/\r\n/g, '\n');
const bloco = yml.split('      - id: diff\n')[1].split('        run: |\n')[1].split('\n  # ')[0];
const passo = bloco.split('\n').map((l) => l.slice(10)).join('\n');
// No Windows, `bash` do PATH pode ser o do WSL: usa o do Git.
const gitBash = join(process.env.ProgramFiles ?? '', 'Git', 'bin', 'bash.exe');
const bash = process.platform === 'win32' && existsSync(gitBash) ? gitBash : 'bash';

function roda(arquivos, { evento = 'pull_request', mover } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'ci-changes-'));
  const git = (...a) => execFileSync('git', a, { cwd: dir, encoding: 'utf8', stdio: 'pipe' });
  const grava = (f, texto) => {
    mkdirSync(dirname(join(dir, f)), { recursive: true });
    writeFileSync(join(dir, f), texto);
  };
  const commit = () => {
    git('add', '-A');
    git('-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', 'commit', '-qm', 'c', '--allow-empty');
  };
  try {
    git('init', '-q');
    grava('LEIAME.md', 'base\n');
    if (mover) grava(mover[0], 'conteudo que muda de lugar\n');
    commit();
    for (const f of arquivos) grava(f, 'novo\n');
    if (mover) {
      mkdirSync(dirname(join(dir, mover[1])), { recursive: true });
      renameSync(join(dir, mover[0]), join(dir, mover[1]));
    }
    commit();
    // O passo chama o detector do repo; fica fora dos commits, então não entra no diff.
    mkdirSync(join(dir, 'scripts'), { recursive: true });
    copyFileSync(join(RAIZ, 'scripts', 'ci-escopo.mjs'), join(dir, 'scripts', 'ci-escopo.mjs'));
    const saida = join(dir, '.git', 'out');
    writeFileSync(join(dir, '.git', 'passo.sh'), passo);
    execFileSync(bash, ['.git/passo.sh'], { cwd: dir, stdio: 'pipe', env: { ...process.env, GITHUB_EVENT_NAME: evento, GITHUB_OUTPUT: saida } });
    return Object.fromEntries(readFileSync(saida, 'utf8').trim().split('\n').map((l) => l.split('=')));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('só Markdown pula o produto e o harness', () => {
  assert.deepEqual(roda(['docs/plano/nos/HARNESS.md', 'README.md']), { harness: 'false', code: 'false' });
});

test('harness e os scripts que leem harness/ rodam o job do harness e o produto', () => {
  for (const f of ['harness/engine/no.ts', 'harness/limits.json', 'scripts/lacunas.mjs', 'scripts/heavy-slot.cjs',
    'scripts/classe-risco.mjs', 'scripts/paralelo.mjs']) {
    assert.deepEqual(roda([f]), { harness: 'true', code: 'true' }, f);
  }
});

test('produto sem harness roda o produto e pula o harness', () => {
  assert.deepEqual(roda(['server/src/app.ts']), { harness: 'false', code: 'true' });
});

test('Markdown que roda tudo: spec do gate C5', () => {
  assert.equal(roda(['docs/architecture/lint-layer-gate.md']).code, 'true');
  assert.equal(roda(['docs/x.md', 'docs/accounting/fontes-oficiais/x.txt']).code, 'true');
});

test('mover arquivo do produto para dentro do harness roda tudo', () => {
  assert.deepEqual(roda([], { mover: ['server/src/x.ts', 'harness/x.ts'] }), { harness: 'true', code: 'true' });
});

test('diff vazio e push rodam tudo', () => {
  assert.deepEqual(roda([]), { harness: 'true', code: 'true' });
  assert.deepEqual(roda(['docs/x.md'], { evento: 'push' }), { harness: 'true', code: 'true' });
});
