// A regra do job `changes` do ci.yml: roda o passo `diff` num repo git temporário, como num PR, e trava a
// lista liberada contra o que o produto lê.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const yml = readFileSync(join(RAIZ, '.github/workflows/ci.yml'), 'utf8').replace(/\r\n/g, '\n');
const bloco = yml.split('      - id: diff\n')[1].split('        run: |\n')[1].split('\n  # ')[0];
const passo = bloco.split('\n').map((l) => l.slice(10)).join('\n');
// No Windows, `bash` do PATH pode ser o do WSL: usa o do Git.
const gitBash = join(process.env.ProgramFiles ?? '', 'Git', 'bin', 'bash.exe');
const bash = process.platform === 'win32' && existsSync(gitBash) ? gitBash : 'bash';

const liberados = [...new Set(passo.match(/scripts\/[\w./-]+\.(?:mjs|cjs|js|sh)(?=[|)])/g))];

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
    const saida = join(dir, '.git', 'out');
    writeFileSync(join(dir, '.git', 'passo.sh'), passo);
    execFileSync(bash, ['.git/passo.sh'], { cwd: dir, stdio: 'pipe', env: { ...process.env, GITHUB_EVENT_NAME: evento, GITHUB_OUTPUT: saida } });
    return Object.fromEntries(readFileSync(saida, 'utf8').trim().split('\n').map((l) => l.split('=')));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('harness, Markdown e script de processo pulam o produto', () => {
  const r = roda(['harness/engine/no.ts', 'docs/plano/nos/HARNESS.md', 'scripts/lacunas.mjs']);
  assert.deepEqual(r, { harness: 'true', code: 'false' });
});

test('produto, CI, script lido pelo produto e desconhecido rodam tudo', () => {
  for (const f of ['server/src/app.ts', 'my-app/.env.example', '.github/workflows/ci.yml', 'package-lock.json', 'harness/package.json',
    'scripts/test-scope-guard.cjs', 'scripts/gen-simples-anexos.mjs', 'scripts/novo.mjs', 'docs/architecture/lint-layer-gate.md',
    'docs/accounting/fontes-oficiais/x.txt', 'docs/accounting/fontes-oficiais/x.md', 'harness/limits.json', 'docker-compose.yml',
    'pesquisas-legais/brief-pes4-f0-f1/docs/D09_index-html.html', 'pesquisas-legais/brief-pes4-f0-f1/relatorio.md',
    '.claude/settings.json']) {
    assert.equal(roda(['harness/cli.ts', f]).code, 'true', f);
  }
});

test('dossiês, skills e testes de processo pulam o produto', () => {
  const r = roda(['pesquisas-legais/ecf-y600/docs/D01.html', 'pesquisas-legais/x/coleta.py', '.claude/skills/consulta-odoo/scripts/erp.mjs',
    '.claude/skills-archive/x/evals/evals.json', 'scripts/consulta-odoo-erp.test.mjs', 'scripts/seeds-trava-producao.test.mjs']);
  assert.deepEqual(r, { harness: 'false', code: 'false' });
});

test('mover arquivo do produto para dentro do harness roda tudo', () => {
  assert.equal(roda([], { mover: ['server/src/x.ts', 'harness/x.ts'] }).code, 'true');
});

test('diff vazio e push rodam tudo', () => {
  assert.equal(roda([]).code, 'true');
  assert.equal(roda(['harness/cli.ts'], { evento: 'push' }).code, 'true');
});

test('arquivo do harness lido por script não liberado roda tudo', () => {
  const scripts = execFileSync('git', ['ls-files', '--', 'scripts'], { cwd: RAIZ, encoding: 'utf8' }).split(/\r?\n/)
    .filter((s) => /\.[cm]?js$/.test(s) && !/\.test\./.test(s) && !liberados.includes(s));
  const lidos = new Set();
  for (const s of scripts) {
    const texto = readFileSync(join(RAIZ, s), 'utf8');
    for (const [, f] of texto.matchAll(/['"`]harness['"`],\s*['"`]([\w.-]+\.\w+)['"`]/g)) lidos.add(`harness/${f}`);
    for (const [f] of texto.matchAll(/harness\/[\w./-]+\.\w+/g)) lidos.add(f);
  }
  assert.ok(lidos.has('harness/limits.json'), 'o heavy-slot lê harness/limits.json');
  for (const f of lidos) assert.equal(roda([f]).code, 'true', f);
});

test('nada liberado é citado pelo produto, pelos jobs pesados ou importado por script não liberado', () => {
  assert.ok(liberados.length > 10, 'lista liberada não foi lida do ci.yml');
  const ls = (...p) => execFileSync('git', ['ls-files', '-z', '--', ...p], { cwd: RAIZ, encoding: 'utf8' }).split('\0').filter(Boolean);
  const ler = (f) => readFileSync(join(RAIZ, f), 'utf8');
  const jobsPesados = yml.slice(yml.indexOf('\n  server-static:'), yml.indexOf('\n  skill-governance:'));
  const produto = ls('server', 'my-app', 'turbo.json', 'docker-compose.yml', 'package.json')
    .filter((f) => /\.([cm]?[jt]sx?|json|ya?ml|sh|py)$|Dockerfile$/.test(f))
    .map((f) => [f, ler(f)]);
  produto.push(['ci.yml (jobs pesados)', jobsPesados]);
  // Linha inteira de comentário cita sem ler.
  const semComentario = (texto) => texto.split(/\r?\n/).filter((l) => !/^\s*(\/\/|\/?\*|#)/.test(l)).join('\n');
  // Scripts não liberados que o produto chama, e o que eles importam: também contam como produto.
  const chamados = new Set(ls('scripts').filter((s) => !liberados.includes(s) && /\.[cm]?js$/.test(s) && !/\.test\./.test(s)
    && produto.some(([, texto]) => semComentario(texto).includes(posix.basename(s)))));
  for (const s of chamados) {
    for (const [, alvo] of ler(s).matchAll(/(?:from\s+|require\(\s*|import\(\s*)['"](\.{1,2}\/[^'"]+)['"]/g)) {
      const caminho = posix.join(posix.dirname(s), alvo);
      if (existsSync(join(RAIZ, caminho))) chamados.add(caminho);
    }
  }
  assert.ok(chamados.has('scripts/heavy-slot.cjs'));
  const achados = [];
  for (const [f, texto] of [...produto, ...[...chamados].map((s) => [s, ler(s)])]) {
    const codigo = semComentario(texto);
    if (/pesquisas-legais(?!\/brief-pes4-f0-f1\/)/.test(codigo)) achados.push(`${f} cita pesquisas-legais/ fora de brief-pes4-f0-f1`);
    if (/\.claude(['"`]\s*,\s*['"`]|\/)skills/.test(codigo)) achados.push(`${f} cita .claude/skills`);
  }
  for (const [f, texto] of produto) {
    for (const s of liberados) if (semComentario(texto).includes(posix.basename(s))) achados.push(`${f} cita ${s}`);
    // O package.json da raiz cita `harness` só como workspace.
    if (f !== 'package.json' && /(\.\.\/|['"`])harness(\/|['"`])/.test(texto)) achados.push(`${f} cita harness/`);
  }
  for (const f of ls('scripts').filter((s) => !liberados.includes(s) && /\.[cm]?js$/.test(s))) {
    for (const [, alvo] of ler(f).matchAll(/(?:from\s+|require\(\s*|import\(\s*)['"](\.{1,2}\/[^'"]+)['"]/g)) {
      const caminho = posix.join(posix.dirname(f), alvo);
      if (liberados.includes(caminho) || caminho.startsWith('harness/')) achados.push(`${f} importa ${caminho}`);
    }
  }
  assert.deepEqual(achados, []);
});
