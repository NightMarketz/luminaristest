// Ambiente sintético (BRIEF HARNESS fase D, item 6). Tudo roda em pasta temporária: a worktree pode ter `.env` real.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const url = new URL('../env/gerar-sintetico.mjs', import.meta.url);
const { executar, sintetizar } = (await import(url.href)) as {
  executar: (argv: string[], escrever: (l: string) => void) => number;
  sintetizar: (exemplo: string) => string;
};
const REPO = fileURLToPath(new URL('../..', import.meta.url));

/** Árvore temporária só com os dois exemplos versionados. */
function arvore(): string {
  const raiz = mkdtempSync(join(tmpdir(), 'sintetico-'));
  for (const pasta of ['server', 'my-app']) {
    mkdirSync(join(raiz, pasta));
    copyFileSync(join(REPO, pasta, '.env.example'), join(raiz, pasta, '.env.example'));
  }
  return raiz;
}

function rodar(argv: string[]) {
  const linhas: string[] = [];
  const codigo = executar(argv, (l) => linhas.push(l));
  return { codigo, saida: linhas.join('\n') };
}

const pares = (texto: string): Map<string, string> =>
  new Map([...texto.matchAll(/^([A-Z][A-Z0-9_]*)=(.*)$/gm)].map((m) => [m[1]!, m[2]!]));
const ler = (raiz: string, caminho: string) => readFileSync(join(raiz, caminho), 'utf8');

test('gera os dois arquivos com as chaves do exemplo e segredos de teste', () => {
  const raiz = arvore();
  try {
    const r = rodar(['--raiz', raiz]);
    assert.equal(r.codigo, 0, r.saida);
    for (const [exemplo, destino] of [['server/.env.example', 'server/.env'], ['my-app/.env.example', 'my-app/.env.local']] as const) {
      // a chave comentada no exemplo do server sai ativa no sintético
      const doExemplo = ler(raiz, exemplo).replace(/^# (SEED_ACCOUNTING_PASSWORD=)$/m, '$1');
      assert.deepEqual([...pares(ler(raiz, destino)).keys()], [...pares(doExemplo).keys()]);
    }
    const server = pares(ler(raiz, 'server/.env'));
    const modelo = pares(ler(raiz, 'server/.env.example'));
    assert.match(server.get('JWT_SECRET')!, /^sintetico-[0-9a-f]{64}$/);
    assert.equal(server.get('OPENAI_API_KEY'), 'ci-dummy-openai-key');
    assert.notEqual(server.get('SEED_ADMIN_PASSWORD'), modelo.get('SEED_ADMIN_PASSWORD'));
    const senha = server.get('SEED_ACCOUNTING_PASSWORD')!;
    assert.match(senha, /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{6,}$/);
    assert.notEqual(senha, server.get('SEED_ADMIN_PASSWORD'));
    assert.equal(server.get('DATABASE_URL'), 'file:./prisma/dev.db');
    assert.equal(server.get('ALERT_WEBHOOK_URL'), '');
    assert.equal(pares(ler(raiz, 'my-app/.env.local')).get('NEXT_PUBLIC_API_BASE_URL'), 'http://localhost:3001/api');
    // vazia de propósito: com a pública absoluta, o servidor do Next usa a pública
    assert.equal(pares(ler(raiz, 'my-app/.env.local')).get('API_INTERNAL_BASE_URL'), '');
    for (const valor of server.values()) assert.doesNotMatch(valor, /#/);
  } finally {
    rmSync(raiz, { recursive: true, force: true });
  }
});

test('cada geração sorteia o segredo', () => {
  const exemplo = 'JWT_SECRET=troque\nSEED_ADMIN_PASSWORD=troque\n';
  assert.notEqual(sintetizar(exemplo), sintetizar(exemplo));
});

test('comentário de fim de linha sai; valor entre aspas e "#" colado ao valor ficam', () => {
  const p = pares(sintetizar('A=1 # nota\r\nB="x # y"\r\nC=cor#1\r\nD= # só nota\r\n# E=comentada\r\n'));
  assert.deepEqual([...p], [['A', '1'], ['B', '"x # y"'], ['C', 'cor#1'], ['D', '']]);
});

test('destino existente: recusa, não escreve nada e não mostra o conteúdo', () => {
  for (const ocupado of ['server/.env', 'my-app/.env.local']) {
    const raiz = arvore();
    try {
      writeFileSync(join(raiz, ocupado), 'SEGREDO=nao-pode-aparecer\n');
      const r = rodar(['--raiz', raiz]);
      assert.equal(r.codigo, 1);
      assert.match(r.saida, /RECUSA já existe/);
      assert.ok(r.saida.includes(ocupado));
      assert.doesNotMatch(r.saida, /nao-pode-aparecer/);
      assert.equal(ler(raiz, ocupado), 'SEGREDO=nao-pode-aparecer\n');
      const outro = ocupado === 'server/.env' ? 'my-app/.env.local' : 'server/.env';
      assert.equal(existsSync(join(raiz, outro)), false);
    } finally {
      rmSync(raiz, { recursive: true, force: true });
    }
  }
});

test('--forcar sobrescreve', () => {
  const raiz = arvore();
  try {
    writeFileSync(join(raiz, 'server', '.env'), 'ANTIGO=1\n');
    assert.equal(rodar(['--raiz', raiz, '--forcar']).codigo, 0);
    assert.equal(pares(ler(raiz, 'server/.env')).has('ANTIGO'), false);
    assert.ok(existsSync(join(raiz, 'my-app', '.env.local')));
  } finally {
    rmSync(raiz, { recursive: true, force: true });
  }
});

test('exemplo ausente: sai 1 sem escrever; uso errado sai 2', () => {
  const raiz = arvore();
  try {
    rmSync(join(raiz, 'my-app', '.env.example'));
    assert.equal(rodar(['--raiz', raiz]).codigo, 1);
    assert.equal(existsSync(join(raiz, 'server', '.env')), false);
    for (const argv of [['--outra'], ['--raiz'], ['--raiz', '--forcar'], ['solto']]) assert.equal(rodar(argv).codigo, 2, argv.join(' '));
  } finally {
    rmSync(raiz, { recursive: true, force: true });
  }
});

test('como processo: 0 gera, a repetição sai 1', () => {
  const raiz = arvore();
  try {
    const rodada = () => spawnSync(process.execPath, [fileURLToPath(url), '--raiz', raiz], { encoding: 'utf8' });
    assert.equal(rodada().status, 0);
    const segunda = rodada();
    assert.equal(segunda.status, 1);
    assert.match(segunda.stdout, /RECUSA já existe: server\/\.env, my-app\/\.env\.local/);
  } finally {
    rmSync(raiz, { recursive: true, force: true });
  }
});
