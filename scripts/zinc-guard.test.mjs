// Prova do zinc-guard (job `zinc-guard` do ci.yml): o filtro das linhas ADICIONADAS não pode descartar conteúdo
// legítimo. O bug era `grep -v '^\+\+\+'`: em BRE do GNU grep `\+` é "um ou mais", então descartava TODA linha
// adicionada e o job passava sempre. O cabeçalho de arquivo do diff é `+++ b/<caminho>` (ou `+++ /dev/null`).
// Rodar: node --test scripts/zinc-guard.test.mjs

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = join(ROOT, 'scripts', 'zinc-guard.sh');

function git(dir, ...args) {
  const r = spawnSync(
    'git',
    ['-C', dir, '-c', 'core.autocrlf=false', '-c', 'user.name=teste', '-c', 'user.email=teste@example.com', ...args],
    { encoding: 'utf8' },
  );
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout;
}

function writeFiles(dir, files) {
  for (const [rel, content] of Object.entries(files)) {
    const abs = join(dir, rel);
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, content);
  }
}

/** Cria um repo com um commit base e um commit de mudança; roda o guard entre os dois. */
function guardOn(baseFiles, headFiles) {
  const dir = mkdtempSync(join(tmpdir(), 'luminaris-zinc-guard-'));
  try {
    git(dir, 'init', '-q');
    writeFiles(dir, baseFiles);
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'base');
    writeFiles(dir, headFiles);
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'head');
    const r = spawnSync('bash', [SCRIPT, 'HEAD~1', 'HEAD'], { cwd: dir, encoding: 'utf8' });
    assert.equal(r.status, 0, `guard saiu com erro: ${r.stderr}`);
    return r.stdout.split('\n').filter(Boolean);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const BASE_TSX = { 'my-app/features/a.tsx': 'export const A = 1;\n' };

test('zinc-guard: zinc- novo numa linha adicionada é achado', () => {
  const found = guardOn(BASE_TSX, {
    'my-app/features/a.tsx': "export const A = 1;\nexport const B = 'bg-zinc-900';\n",
  });
  assert.equal(found.length, 1, `achados: ${JSON.stringify(found)}`);
  assert.match(found[0], /bg-zinc-900/);
});

test('zinc-guard: linha adicionada cujo conteúdo começa com "++" também é achada', () => {
  // No diff vira `+++ bg-zinc-900`: parece cabeçalho de arquivo para um filtro frouxo.
  const found = guardOn(BASE_TSX, {
    'my-app/features/a.tsx': 'export const A = 1;\n++ bg-zinc-900\n',
  });
  assert.equal(found.length, 1, `achados: ${JSON.stringify(found)}`);
});

test('zinc-guard: nome de arquivo com zinc- no cabeçalho do diff não conta como linha', () => {
  const found = guardOn(BASE_TSX, {
    'my-app/features/zinc-visual.tsx': 'export const X = 1;\n',
  });
  assert.deepEqual(found, []);
});

test('zinc-guard: linha removida com zinc- não conta (só o que entra)', () => {
  const found = guardOn(
    { 'my-app/features/a.tsx': "export const A = 'bg-zinc-900';\n" },
    { 'my-app/features/a.tsx': 'export const A = 1;\n' },
  );
  assert.deepEqual(found, []);
});

test('zinc-guard: mudança sem zinc- passa (controle)', () => {
  const found = guardOn(BASE_TSX, {
    'my-app/features/a.tsx': 'export const A = 1;\nexport const B = "neutral-900";\n',
  });
  assert.deepEqual(found, []);
});

test('zinc-guard: cor em hex nova numa tela é achado; token, comentário com #PR, hex-ok, teste e lib não', () => {
  const found = guardOn(BASE_TSX, {
    'my-app/features/a.tsx': [
      'export const A = 1;',
      "export const B = '#fff';",
      'export const C = "bg-[#0a0a0a]";',
      '// ver #908 e a âncora #123',
      "export const D = '#123456'; // hex-ok: cor da marca do cliente",
      "export const E = 'text-neutral-900';",
      '',
    ].join('\n'),
    'my-app/features/__tests__/a.test.tsx': "export const F = '#fff';\n",
    'my-app/lib/cores.ts': "export const G = '#fff';\n",
  });
  assert.equal(found.length, 2, `achados: ${JSON.stringify(found)}`);
});
