// Container descartável (BRIEF HARNESS fase D, item 7). Sem Docker, prova o que roda no host: argumentos, palco sem
// segredo e a recusa "Docker indisponível". As duas provas com container só rodam com HARNESS_TESTE_DOCKER=1.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

type Executar = (argv: string[], escrever: (l: string) => void) => Promise<number>;
const importar = async (nome: string) => (await import(new URL(`../sandbox/${nome}.mjs`, import.meta.url).href)) as unknown;
const instalar = (await importar('instalar')) as { executar: Executar; ehPacoteDoRegistro: (t: string) => boolean };
const redTeam = (await importar('red-team')) as {
  executar: Executar;
  comandoDeTeste: (ws: string, arquivos: string[]) => string[];
  lerAlvos: (caminhos: string[], ws: string[]) => { workspace: string; relativos: string[] };
  arquivosDoPalco: (raiz: string, alvos: string[]) => string[];
};
const comum = (await importar('comum')) as {
  montarPalco: (raiz: string, arquivos: string[], destino: string) => { dentro: string[]; fora: string[] };
  listarDoGit: (raiz: string, argv: string[]) => string[];
  lerRepo: (raiz: string) => { imagem: string; npm: string; workspaces: string[] };
};
const REPO = fileURLToPath(new URL('../..', import.meta.url));
const script = (nome: string) => fileURLToPath(new URL(`../sandbox/${nome}.mjs`, import.meta.url));
const COM_DOCKER = process.env.HARNESS_TESTE_DOCKER === '1';
const WS = ['server', 'my-app', 'harness'];

function escrever(raiz: string, caminho: string, texto = 'x\n') {
  mkdirSync(dirname(join(raiz, caminho)), { recursive: true });
  writeFileSync(join(raiz, caminho), texto);
}

test('o palco leva o que o git lista e deixa os segredos de fora, mesmo versionados', () => {
  const raiz = mkdtempSync(join(tmpdir(), 'palco-raiz-'));
  const destino = mkdtempSync(join(tmpdir(), 'palco-destino-'));
  try {
    execFileSync('git', ['init', '-q', raiz]);
    writeFileSync(join(raiz, '.gitignore'), 'ignorado.txt\nserver/.env\n');
    for (const f of ['server/.env', 'server/.env.example', 'my-app/.env.local', 'certs/a.PEM', 'certs/b.pfx', 'src/a.ts', 'ignorado.txt', 'versionado.key', 'apagado.ts',
      'server/.env.staging', 'server/.env.bak', 'my-app/.ENV.old']) {
      escrever(raiz, f);
    }
    execFileSync('git', ['-C', raiz, 'add', '-f', 'versionado.key', 'apagado.ts', '.gitignore']);
    rmSync(join(raiz, 'apagado.ts'));
    const { dentro, fora } = comum.montarPalco(raiz, comum.listarDoGit(raiz, ['--cached', '--others', '--exclude-standard']), destino);
    assert.deepEqual(dentro.sort(), ['.gitignore', 'server/.env.example', 'src/a.ts']);
    assert.deepEqual(fora.sort(), ['certs/a.PEM', 'certs/b.pfx', 'my-app/.ENV.old', 'my-app/.env.local', 'server/.env.bak', 'server/.env.staging', 'versionado.key']);
    for (const f of fora) assert.equal(existsSync(join(destino, f)), false, f);
  } finally {
    rmSync(raiz, { recursive: true, force: true });
    rmSync(destino, { recursive: true, force: true });
  }
});

test('o palco do red-team leva o versionado e os alvos; arquivo solto não versionado fica de fora', () => {
  const raiz = mkdtempSync(join(tmpdir(), 'palco-alvos-'));
  try {
    execFileSync('git', ['init', '-q', raiz]);
    writeFileSync(join(raiz, '.gitignore'), 'ignorado/\n');
    const alvo = 'harness/__adversarial__/a[1].test.ts';
    for (const f of ['src/a.ts', 'src/novo.ts', alvo, 'harness/__adversarial__/a1.test.ts', 'server/.env.staging',
      'server/credenciais.txt', 'harness/__adversarial__/versionado.test.ts', 'ignorado/__adversarial__/b.test.ts']) {
      escrever(raiz, f);
    }
    execFileSync('git', ['-C', raiz, 'add', '.gitignore', 'src/a.ts', 'harness/__adversarial__/versionado.test.ts']);
    const alvos = [alvo, 'ignorado/__adversarial__/b.test.ts', 'harness/__adversarial__/versionado.test.ts'];
    assert.deepEqual(redTeam.arquivosDoPalco(raiz, alvos).sort(),
      ['.gitignore', alvo, 'harness/__adversarial__/versionado.test.ts', 'src/a.ts']);
  } finally {
    rmSync(raiz, { recursive: true, force: true });
  }
});

test('a imagem e o npm saem do .nvmrc e do packageManager', () => {
  const repo = comum.lerRepo(REPO);
  assert.equal(repo.imagem, `node:${readFileSync(join(REPO, '.nvmrc'), 'utf8').trim()}`);
  assert.match(repo.npm, /^\d+\.\d+\.\d+$/);
  assert.deepEqual(repo.workspaces, WS);
});

test('instalar só aceita nome de pacote do registro', async () => {
  for (const bom of ['is-number', 'is-number@7.0.0', '@types/node@^22', 'zod@latest', 'a@>=1']) assert.ok(instalar.ehPacoteDoRegistro(bom), bom);
  const ruins = ['-g', '--ignore-scripts=false', 'file:../x', '../x', './x', 'git+https://h/r.git', 'https://h/p.tgz', 'dono/repo', 'a b', 'a;ls', 'a@file:x', ''];
  for (const ruim of ruins) assert.equal(instalar.ehPacoteDoRegistro(ruim), false, ruim);
  for (const argv of [[], ['-g'], ['zod', '--workspace'], ['zod', '--workspace', 'nao-existe']]) {
    await assert.rejects(instalar.executar(argv, () => {}), { codigo: 2 }, argv.join(' '));
  }
});

test('red-team: só arquivo de __adversarial__, um workspace por chamada', async () => {
  assert.deepEqual(redTeam.lerAlvos(['server\\src\\__adversarial__\\a.test.ts'], WS), {
    workspace: 'server', alvos: ['server/src/__adversarial__/a.test.ts'], relativos: ['src/__adversarial__/a.test.ts'],
  });
  for (const alvos of [
    [], ['harness/__tests__/a.test.ts'], ['harness/__adversarial__'], ['docs/__adversarial__/a.test.ts'], ['/harness/__adversarial__/a.test.ts'],
    ['harness/__adversarial__/../../server/.env'], ['harness/__adversarial__/a.test.ts', 'server/__adversarial__/b.test.ts'],
  ]) {
    assert.throws(() => redTeam.lerAlvos(alvos, WS), { codigo: 2 }, alvos.join(' '));
  }
  await assert.rejects(redTeam.executar(['--outra'], () => {}), { codigo: 2 });
});

test('red-team: o comando de cada workspace, com o caminho antes de --selectProjects', () => {
  assert.deepEqual(redTeam.comandoDeTeste('harness', ['a']), ['node', '--import', 'tsx', '--test', 'a']);
  assert.deepEqual(redTeam.comandoDeTeste('my-app', ['a']), ['npx', 'vitest', 'run', 'a']);
  const [unidade, integracao] = ['src/__adversarial__/__tests__/a.test.ts', 'src/__adversarial__/__tests__/a.integration.test.ts'];
  assert.deepEqual(redTeam.comandoDeTeste('server', [unidade!]), ['npx', 'jest', unidade, '--selectProjects', 'unit']);
  assert.deepEqual(redTeam.comandoDeTeste('server', [integracao!]),
    ['npx', 'jest', integracao, '--selectProjects', 'integration', '--runInBand']);
  for (const aceite of ['src/__adversarial__/__tests__/a.acceptance.test.ts', 'src/__adversarial__/__tests__/a.e2e.integration.test.ts']) {
    assert.deepEqual(redTeam.comandoDeTeste('server', [aceite]), ['npx', 'jest', aceite, '--selectProjects', 'acceptance', '--runInBand']);
    assert.throws(() => redTeam.comandoDeTeste('server', [integracao!, aceite]), { codigo: 2 });
  }
  assert.throws(() => redTeam.comandoDeTeste('server', [unidade!, integracao!]), { codigo: 2 });
  assert.throws(() => redTeam.comandoDeTeste('server', ['src/__adversarial__/a.test.ts']), { codigo: 2 });
});

test('sem Docker, os dois scripts saem 1 com "Docker indisponível" e não escrevem', () => {
  const saida = mkdtempSync(join(tmpdir(), 'sem-docker-'));
  try {
    const env = { ...process.env, DOCKER_HOST: 'tcp://127.0.0.1:1' };
    for (const argv of [
      [script('instalar'), 'is-number', '--workspace', 'harness', '--saida', saida],
      [script('red-team'), 'harness/__adversarial__/a.test.ts'],
    ]) {
      const r = spawnSync(process.execPath, argv, { env, encoding: 'utf8', timeout: 90_000 });
      assert.equal(r.status, 1, r.stderr);
      assert.match(r.stderr, /RECUSA Docker indisponível/);
    }
    assert.deepEqual(readdirSync(saida), []);
  } finally {
    rmSync(saida, { recursive: true, force: true });
  }
});

test('com Docker: instala num container e só devolve o lockfile e o package.json', { skip: !COM_DOCKER, timeout: 900_000 }, () => {
  const saida = mkdtempSync(join(tmpdir(), 'com-docker-'));
  const antes = readFileSync(join(REPO, 'package-lock.json'), 'utf8');
  try {
    const r = spawnSync(process.execPath, [script('instalar'), 'is-number@7.0.0', '--workspace', 'harness', '--saida', saida], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.deepEqual(readdirSync(saida).sort(), ['harness', 'package-lock.json']);
    assert.deepEqual(readdirSync(join(saida, 'harness')), ['package.json']);
    assert.equal(JSON.parse(readFileSync(join(saida, 'harness', 'package.json'), 'utf8')).dependencies['is-number'], '^7.0.0');
    assert.ok(JSON.parse(readFileSync(join(saida, 'package-lock.json'), 'utf8')).packages['node_modules/is-number']);
    assert.equal(readFileSync(join(REPO, 'package-lock.json'), 'utf8'), antes);
  } finally {
    rmSync(saida, { recursive: true, force: true });
  }
});

// O teste adversarial de prova: de dentro do container não há rede, e o único `.env` real é o sintético.
const PROVA = `import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { connect } from 'node:net';
import { networkInterfaces } from 'node:os';

test('sem rede', async () => {
  assert.deepEqual(Object.keys(networkInterfaces()).filter((n) => n !== 'lo'), []);
  await assert.rejects(fetch('https://registry.npmjs.org/'));
  await assert.rejects(new Promise((ok, erro) => connect(443, '1.1.1.1').on('connect', ok).on('error', erro)));
});

test('só o ambiente sintético', () => {
  assert.match(readFileSync('../server/.env', 'utf8'), /JWT_SECRET=sintetico-/);
  assert.deepEqual(readdirSync('../server').filter((n) => n.startsWith('.env')).sort(), ['.env', '.env.example']);
  assert.deepEqual(['/app', '/entrada'].flatMap((raiz) => readdirSync(raiz + '/server').filter((n) => n.startsWith('canario-solto-'))), []);
  assert.deepEqual(readdirSync('/entrada/server').filter((n) => n.startsWith('.env')), ['.env.example']);
});

test('a entrada é só leitura', () => {
  assert.throws(() => writeFileSync('/entrada/invasor', 'x'), /EROFS|read-only/i);
});
`;

test('com Docker: o teste adversarial roda sem rede e sem segredo', { skip: !COM_DOCKER, timeout: 900_000 }, () => {
  const pasta = join(REPO, 'harness', '__adversarial__');
  const alvo = join(pasta, `prova-temporaria-${process.pid}.test.ts`);
  const havia = existsSync(pasta);
  mkdirSync(pasta, { recursive: true });
  writeFileSync(alvo, PROVA);
  // canários sintéticos, não ignorados nem versionados; `wx` recusa sobrescrever o que já existir
  const canarios: string[] = [];
  try {
    for (const nome of ['.env.staging', '.env.bak', `canario-solto-${process.pid}.txt`]) {
      const caminho = join(REPO, 'server', nome);
      writeFileSync(caminho, 'CANARIO=sintetico\n', { flag: 'wx' });
      canarios.push(caminho);
    }
    const r = spawnSync(process.execPath, [script('red-team'), `harness/__adversarial__/prova-temporaria-${process.pid}.test.ts`], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /# pass 3|ℹ pass 3/);
  } finally {
    for (const caminho of canarios) rmSync(caminho, { force: true });
    rmSync(alvo, { force: true });
    if (!havia) rmSync(pasta, { recursive: true, force: true });
  }
});
