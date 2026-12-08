import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { entradasDaRegra } from '../../scripts/baseline-so-encolhe.mjs';
import { comparar, entradasDoRelatorio, julgar, renomesDe, serializar } from './ratchet.mjs';
import { LADOS, REGISTRO, baselineDe, partes } from './regras.mjs';

const RAIZ = fileURLToPath(new URL('../..', import.meta.url));
const NOME = 'server:luminaris/sem-date-now';
const entradas = (...arquivos) => arquivos.map((from, i) => ({ rule: { name: NOME }, from, to: `#${i}`, linha: 1, mensagem: 'm' }));
const texto = (...arquivos) => serializar(entradas(...arquivos));

test('relatório do ESLint vira uma entrada por violação, só da regra pedida, com caminho do repositório', () => {
  const raiz = join(RAIZ, 'x');
  const rel = [{ filePath: join(raiz, 'server', 'src', 'a.ts'), messages: [{ ruleId: 'luminaris/sem-date-now', line: 3, message: 'm' }, { ruleId: 'no-console', line: 4, message: 'n' }] }];
  assert.deepEqual(entradasDoRelatorio(rel, NOME, raiz).map((e) => [e.from, e.to, e.linha]), [['server/src/a.ts', '#1', 3]]);
});

test('violação nova no arquivo reprova; dívida parada e paga passam', () => {
  const base = texto('server/src/a.ts', 'server/src/b.ts');
  assert.equal(julgar({ nome: NOME, atual: entradas('server/src/a.ts', 'server/src/b.ts'), textoBaseline: base }).ok, true);
  const pago = julgar({ nome: NOME, atual: entradas('server/src/a.ts'), textoBaseline: base });
  assert.equal(pago.ok, true);
  assert.match(pago.linhas.join(), /1 já pagas/);
  const novo = julgar({ nome: NOME, atual: entradas('server/src/a.ts', 'server/src/a.ts'), textoBaseline: base });
  assert.equal(novo.ok, false);
  assert.match(novo.linhas.join('\n'), /a\.ts tem 2 violação\(ões\); o baseline permite 1/);
});

test('arquivo renomeado leva a própria dívida', () => {
  const renomes = renomesDe('R100\tserver/src/a.ts\tserver/src/c.ts\nM\tserver/src/b.ts');
  assert.deepEqual(comparar(entradas('server/src/c.ts'), entradas('server/src/a.ts'), renomes).acima, []);
  assert.equal(comparar(entradas('server/src/c.ts'), entradas('server/src/a.ts')).acima.length, 1);
});

test('baseline que cresceu em relação à base reprova mesmo cobrindo o código', () => {
  const r = julgar({
    nome: NOME, atual: entradas('server/src/a.ts', 'server/src/b.ts'), textoBaseline: texto('server/src/a.ts', 'server/src/b.ts'),
    comBase: true, registroBase: `export const REGISTRO = ['${NOME}'];`, baselineBase: texto('server/src/a.ts'),
  });
  assert.equal(r.ok, false);
  assert.match(r.linhas.join(), /só encolhe: 1 na base, 2 aqui/);
});

test('regra que a base ainda não tinha entra com o baseline medido; baseline sumido da base reprova', () => {
  const args = { nome: NOME, atual: entradas('server/src/a.ts'), textoBaseline: texto('server/src/a.ts'), comBase: true, baselineBase: null };
  assert.equal(julgar({ ...args, registroBase: '' }).ok, true);
  assert.equal(julgar({ ...args, registroBase: `['${NOME}']` }).ok, false);
});

test('canário e baseline ilegível reprovam', () => {
  assert.equal(julgar({ nome: NOME, atual: [], textoBaseline: texto('server/src/a.ts') }).ok, false);
  assert.equal(julgar({ nome: NOME, atual: [], textoBaseline: null }).ok, false);
  assert.equal(julgar({ nome: NOME, atual: [], textoBaseline: '[]\n' }).ok, true);
});

test('toda regra registrada tem lado conhecido e baseline versionado legível', () => {
  for (const nome of REGISTRO) {
    assert.ok(LADOS[partes(nome).lado], nome);
    const arquivo = join(RAIZ, baselineDe(nome));
    assert.ok(existsSync(arquivo), baselineDe(nome));
    const texto = readFileSync(arquivo, 'utf8');
    assert.equal(entradasDaRegra(texto, nome).length, JSON.parse(texto).length, `${nome}: baseline com entrada de outra regra`);
  }
});
