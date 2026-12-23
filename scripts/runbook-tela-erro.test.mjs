import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ARQUIVO_ERROS, registrarErro } from './runbook-tela-erro.mjs';

function gravar(resposta, segredos) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'rb-erro-'));
  try {
    registrarErro(pasta, { metodo: 'POST', url: '/api/chat', status: 400, ...resposta }, segredos);
    const arquivo = path.join(pasta, ARQUIVO_ERROS);
    return fs.existsSync(arquivo) ? fs.readFileSync(arquivo, 'utf8') : '';
  } finally {
    fs.rmSync(pasta, { recursive: true, force: true });
  }
}

test('o corpo de uma resposta 400 fica na pasta de evidência; resposta de sucesso não', () => {
  const texto = gravar({ corpo: '{"error":"campo name obrigatório"}' });
  assert.match(texto, /POST \/api\/chat -> 400/);
  assert.match(texto, /campo name obrigatório/);
  assert.equal(gravar({ status: 201, corpo: '{"ok":true}' }), '');
});

const JWT = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.assinatura';
for (const [nome, resposta] of [
  ['JSON com chaves sensíveis', { corpo: JSON.stringify({ password: 'S3gredo!x', accessToken: 'tok-123456', headers: { authorization: 'Bearer abcdefgh12345', cookie: 'sid=S3gredo!x' }, detalhe: `recebido ${JWT}` }) }],
  ['texto que não é JSON', { corpo: 'Authorization: Bearer abcdefgh12345\nSet-Cookie: sid=S3gredo!x; password=S3gredo!x accessToken="tok-123456' }],
  ['valor conhecido ecoado em campo comum', { corpo: '{"received":"S3gredo!x"}' }],
  ['token na query da URL', { url: '/api/reset?token=tok-123456', corpo: '{}' }],
]) {
  test(`evidência sem senha, token, cookie nem autorização: ${nome}`, () => {
    const texto = gravar(resposta, ['S3gredo!x']);
    assert.match(texto, /<redigido>/);
    for (const segredo of ['S3gredo!x', 'tok-123456', 'abcdefgh12345', JWT]) assert.ok(!texto.includes(segredo), texto);
  });
}

test('corpo grande é cortado, e o segredo na borda do corte não vaza pela metade', () => {
  const corpo = 'x'.repeat(1990) + ' "password":"S3gredo!x-muito-longo" ' + 'y'.repeat(5000);
  const texto = gravar({ corpo });
  assert.ok(texto.length < 2200);
  assert.match(texto, /\(cortado\)/);
  assert.ok(!texto.includes('S3gredo'), texto);
});
