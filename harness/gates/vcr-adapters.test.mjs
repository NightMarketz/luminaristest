import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ehAdapter, faltas } from './vcr-adapters.mjs';

const GATE = fileURLToPath(new URL('./vcr-adapters.mjs', import.meta.url));
const ADAPTER = 'server/src/features/x/Cliente.ts';
const chamada = "import { outboundFetch } from '../../lib/outboundHttp';\nexport const c = () => outboundFetch('http://x');\n";

test('adapter é quem chama para fora; constante, tipo, comentário e método chamado fetch não são', () => {
  assert.equal(ehAdapter(ADAPTER, chamada), true);
  assert.equal(ehAdapter(ADAPTER, "import OpenAI from 'openai';"), true);
  assert.equal(ehAdapter(ADAPTER, "import { request } from 'node:https';"), true);
  assert.equal(ehAdapter(ADAPTER, "export const r = () => fetch('http://x');"), true);
  assert.equal(ehAdapter(ADAPTER, "import type OpenAI from 'openai';"), false);
  assert.equal(ehAdapter(ADAPTER, "import { SEFAZ_MS } from '../../lib/outboundHttp';"), false);
  assert.equal(ehAdapter(ADAPTER, "// fetch('http://x')\nclass A { async fetch() { return this.fetch(); } }"), false);
  assert.equal(ehAdapter('server/src/features/x/__tests__/Cliente.test.ts', chamada), false);
});

const TESTE = 'server/src/features/x/__tests__/Cliente.test.ts';
const GRAVACAO = 'server/src/features/x/__tests__/__cassettes__/ok.json';
const completo = [
  "import { c } from '../Cliente';",
  "import gravado from './__cassettes__/ok.json';",
  "it('[falha:timeout] devolve erro', () => {});",
  "it('[falha:5xx] devolve erro', () => {});",
  "it.each([1])('[falha:truncada] corpo %s', () => {});",
].join('\n');

test('o teste precisa importar o adapter, ler gravação existente e ter os três casos de falha', () => {
  const ver = (texto, gravacoes = [GRAVACAO]) => faltas(ADAPTER, new Map([[TESTE, texto]]), new Set(gravacoes));
  assert.deepEqual(ver(completo), []);
  assert.match(ver(completo, [])[0], /gravação/);
  assert.deepEqual(ver(completo.replace("it('[falha:5xx]", "// it('[falha:5xx]")), ['falta caso com [falha:5xx] no título']);
  assert.match(ver("it('outro', () => {});")[0], /nenhum teste importa Cliente/);
});

test('ponta a ponta: adapter somado sem teste reprova; mudança só de comentário não cobra', () => {
  const repo = mkdtempSync(join(tmpdir(), 'vcr-'));
  const gravar = (caminho, texto) => {
    mkdirSync(dirname(join(repo, caminho)), { recursive: true });
    writeFileSync(join(repo, caminho), texto);
  };
  const git = (...a) => execFileSync('git', ['-C', repo, '-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'core.autocrlf=false', ...a], { stdio: 'pipe' });
  const commit = (m) => (git('add', '-A'), git('commit', '-qm', m));
  const rodar = () => spawnSync(process.execPath, [GATE, '--base', 'HEAD~1', '--raiz', repo], { encoding: 'utf8' });
  git('init', '-q');
  gravar('server/src/a.ts', 'export const a = 1;\n');
  commit('base');
  gravar(ADAPTER, chamada);
  commit('adapter');
  assert.equal(rodar().status, 1);
  gravar(ADAPTER, `// nota\n${chamada}`);
  commit('comentário');
  assert.match(rodar().stdout, /nenhum adapter/);
  gravar(ADAPTER, `${chamada}export const d = 2;\n`);
  gravar(TESTE, completo);
  gravar(GRAVACAO, '{}');
  commit('com teste');
  assert.equal(rodar().status, 0);
  rmSync(repo, { recursive: true, force: true });
});
