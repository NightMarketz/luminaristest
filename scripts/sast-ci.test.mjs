// Passo do SAST no ci.yml (L-20261208-210649-6102): se o semgrep não roda, o job reprova.
// Extrai o `run:` do próprio workflow e o executa com `pipx` e `sleep` falsos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
// No Windows, `bash` solto pode ser o do WSL: usa o do Git.
const GIT_BASH = 'C:/Program Files/Git/bin/bash.exe';
const BASH = process.platform === 'win32' && existsSync(GIT_BASH) ? GIT_BASH : 'bash';

function passoSast() {
  const linhas = readFileSync(join(RAIZ, '.github/workflows/ci.yml'), 'utf8').split(/\r?\n/);
  const job = linhas.indexOf('  sast:');
  const run = linhas.findIndex((l, i) => i > job && l === '        run: |');
  assert.ok(job > 0 && run > job, 'passo do SAST não encontrado no ci.yml');
  const corpo = [];
  for (const l of linhas.slice(run + 1)) {
    if (l.trim() && !l.startsWith(' '.repeat(10))) break;
    corpo.push(l.slice(10));
  }
  return corpo.join('\n');
}

const json = (results, scanned) => JSON.stringify({ results, errors: [], paths: { scanned } });
const LIMPO = json([], ['a.ts']);
const ACHADO = json([{ path: 'a.ts', start: { line: 1 }, check_id: 'regra', extra: { message: 'm' } }], ['a.ts']);

/** Cada tentativa é [código de saída, conteúdo do semgrep.json ou null]; a última se repete. */
function rodar(tentativas) {
  const dir = mkdtempSync(join(tmpdir(), 'sast-ci-'));
  try {
    tentativas.forEach(([rc, saida], i) => {
      writeFileSync(join(dir, `rc${i + 1}`), String(rc));
      if (saida !== null) writeFileSync(join(dir, `out${i + 1}`), saida);
    });
    const falsos = `
sleep() { :; }
timeout() { shift; "$@"; }
pipx() {
  n=$(( $(cat chamadas 2>/dev/null || echo 0) + 1 )); echo $n > chamadas
  [ $n -gt ${tentativas.length} ] && n=${tentativas.length}
  [ -f out$n ] && cp out$n semgrep.json
  return $(cat rc$n)
}
`;
    writeFileSync(join(dir, 'passo.sh'), falsos + passoSast());
    // -e: é como o GitHub roda `shell: bash`.
    const r = spawnSync(BASH, ['--noprofile', '--norc', '-eo', 'pipefail', 'passo.sh'], {
      cwd: dir,
      encoding: 'utf8',
      env: { ...process.env, GITHUB_STEP_SUMMARY: 'resumo.md' },
    });
    return { status: r.status, saida: r.stdout + r.stderr, chamadas: Number(readFileSync(join(dir, 'chamadas'), 'utf8')) };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('SAST: varredura limpa passa na primeira tentativa', () => {
  const r = rodar([[0, LIMPO]]);
  assert.equal(r.status, 0, r.saida);
  assert.equal(r.chamadas, 1);
});

test('SAST: achado reprova e não tenta de novo', () => {
  const r = rodar([[1, ACHADO]]);
  assert.equal(r.status, 1, r.saida);
  assert.match(r.saida, /::error file=a\.ts/);
  assert.equal(r.chamadas, 1);
});

test('SAST: ferramenta que nunca roda reprova depois de 3 tentativas', () => {
  const r = rodar([[2, null]]);
  assert.equal(r.status, 1, r.saida);
  assert.match(r.saida, /::error title=SAST NÃO RODOU/);
  assert.equal(r.chamadas, 3);
});

test('SAST: semgrep.json vazio reprova', () => {
  const r = rodar([[0, '']]);
  assert.equal(r.status, 1, r.saida);
  assert.match(r.saida, /::error title=SAST NÃO RODOU/);
});

test('SAST: falha passageira se recupera na tentativa seguinte', () => {
  const r = rodar([[2, null], [0, LIMPO]]);
  assert.equal(r.status, 0, r.saida);
  assert.equal(r.chamadas, 2);
});

test('SAST: resultado parcial de uma tentativa falha não vale para a seguinte', () => {
  const r = rodar([[2, LIMPO], [0, null]]);
  assert.equal(r.status, 1, r.saida);
});

test('SAST: zero arquivos analisados reprova', () => {
  const r = rodar([[0, json([], [])]]);
  assert.equal(r.status, 1, r.saida);
  assert.match(r.saida, /::error title=SAST vazio/);
});
