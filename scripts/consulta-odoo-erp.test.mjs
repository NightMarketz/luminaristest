// Guarda do leitor da skill consulta-odoo. Sem rede: a árvore vem do cache semeado e o `fetch` é trocado.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ERP = fileURLToPath(new URL('../.claude/skills/consulta-odoo/scripts/erp.mjs', import.meta.url));
const SHA = 'deadbeefdeadbeef';
const BARRA = String.fromCharCode(92);

const rodar = (args, status = 200) => {
  const stub = `globalThis.fetch = async () => new Response('conteudo', { status: ${status} });`;
  return spawnSync(process.execPath, ['--import', `data:text/javascript,${encodeURIComponent(stub)}`, ERP, ...args], {
    encoding: 'utf8',
  });
};

function caixa(t, caminhos) {
  const raiz = mkdtempSync(join(tmpdir(), 'erp-'));
  t.after(() => rmSync(raiz, { recursive: true, force: true }));
  const dir = join(raiz, 'dentro');
  const pasta = join(dir, 'odoo@deadbee');
  mkdirSync(pasta, { recursive: true });
  writeFileSync(join(pasta, '_arvore.txt'), caminhos.join('\n'));
  return { raiz, dir, pasta };
}

const escrever = (t, nome, linhas) => {
  const { raiz } = caixa(t, []);
  const arquivo = join(raiz, nome);
  writeFileSync(arquivo, linhas.join('\n'));
  return arquivo;
};

for (const hostil of [['addons', '..', '..', '..', 'FORA.py'].join(BARRA), 'addons/x:fluxo.py', '..']) {
  test(`árvore com caminho hostil não grava nada: ${JSON.stringify(hostil)}`, (t) => {
    const { raiz, dir, pasta } = caixa(t, [hostil]);
    const r = rodar(['varrer', 'odoo/odoo', SHA, dir, '.', 'x']);
    assert.equal(r.status, 2, r.stderr);
    assert.deepEqual(readdirSync(raiz), ['dentro']);
    assert.deepEqual(readdirSync(dir), ['odoo@deadbee']);
    assert.deepEqual(readdirSync(pasta), ['_arvore.txt']);
  });
}

test('caminho hostil pedido na linha de comando é recusado', (t) => {
  const { dir, pasta } = caixa(t, ['a.py']);
  const r = rodar(['baixar', 'odoo/odoo', SHA, dir, ['..', 'FORA.py'].join(BARRA)]);
  assert.equal(r.status, 1, r.stderr);
  assert.deepEqual(readdirSync(pasta), ['_arvore.txt']);
});

test('repositório fora da lista e sha inválido são recusados antes de criar pasta', (t) => {
  const { dir } = caixa(t, ['a.py']);
  assert.equal(rodar(['arvore', 'alguem/outro', SHA, dir, '.']).status, 1);
  assert.equal(rodar(['arvore', 'odoo/odoo', '../..', dir, '.']).status, 1);
  assert.deepEqual(readdirSync(dir), ['odoo@deadbee']);
});

test('varredura completa grava dentro da pasta e sai com 0', (t) => {
  const { dir, pasta } = caixa(t, ['addons/a/b.py']);
  const r = rodar(['varrer', 'odoo/odoo', SHA, dir, '.', 'conteudo']);
  assert.equal(r.status, 0, r.stderr);
  assert.ok(existsSync(join(pasta, 'addons__a__b.py')));
  assert.match(r.stdout, /varridos 1\/1 /);
});

test('arquivo que não baixa torna a busca incompleta, sem sobra parcial', (t) => {
  const { dir, pasta } = caixa(t, ['a.py']);
  const r = rodar(['varrer', 'odoo/odoo', SHA, dir, '.', 'x'], 404);
  assert.equal(r.status, 2, r.stderr);
  assert.deepEqual(readdirSync(pasta), ['_arvore.txt']);
});

test('varredura sem nenhum arquivo não vale como prova', (t) => {
  const { dir } = caixa(t, ['a.py']);
  assert.equal(rodar(['varrer', 'odoo/odoo', SHA, dir, 'nada-casa', 'x']).status, 2);
});

test('metodo devolve a definição Python inteira, e não a chamada', (t) => {
  const arquivo = escrever(t, 'm.py', ['x.cancelar()', '@api', 'def cancelar(self):', '    return 1', 'fim = 2']);
  const r = rodar(['metodo', arquivo, 'cancelar']);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout.trim(), ['2:@api', '3:def cancelar(self):', '4:    return 1', '--'].join('\n'));
});

test('metodo acha o corpo em JavaScript; nome sem definição sai com 2', (t) => {
  const arquivo = escrever(t, 'm.js', ['this.pagar(1);', 'async pagar(valor) {', '  return valor;', '}', 'resto();']);
  assert.equal(rodar(['metodo', arquivo, 'pagar']).stdout.trim(), ['2:async pagar(valor) {', '3:  return valor;', '4:}', '--'].join('\n'));
  assert.equal(rodar(['metodo', arquivo, 'resto']).status, 2);
});

test('trecho recusa intervalo inválido', (t) => {
  const arquivo = escrever(t, 't.txt', ['um', 'dois']);
  assert.equal(rodar(['trecho', arquivo, 'abc', '5']).status, 1);
  assert.equal(rodar(['trecho', arquivo, '2', '1']).status, 1);
  assert.equal(rodar(['trecho', arquivo, '2', '2']).stdout.trim(), '2:dois');
});
