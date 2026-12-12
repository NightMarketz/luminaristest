// Lacuna L-20261128-172639-1620: a regra RF-11 da matriz de achados (norma só vale com o texto salvo, com fonte e data)
// passa a ser conferida por script. O MANIFEST de docs/accounting/fontes-oficiais/ tem de:
//   1. listar na tabela "Texto versionado nesta pasta", com fonte e data, todo arquivo versionado da pasta;
//   2. não listar ali arquivo que não está versionado;
//   3. citar o sha256 certo quando cita um arquivo versionado seguido de "sha256 `<64 hex>`" (o hash do conteúdo do
//      git, com fim de linha LF). Foi o que escapou no Res-CGSN-196-2026-Anexos-III-IV.txt (PR #1579).
// Roda no job "Scripts – node --test" do CI (node --test scripts/*.test.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { normaListada, PASTA_NORMAS } from './lacunas.mjs';

const RAIZ = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
const FORA_DA_REGRA = new Set(['MANIFEST.md', 'LEIA-ME.md', '.gitignore']);
const MANIFESTO = readFileSync(join(RAIZ, PASTA_NORMAS, 'MANIFEST.md'), 'utf8');

const versionados = execFileSync('git', ['-C', RAIZ, 'ls-files', '-z', '--', PASTA_NORMAS], { encoding: 'utf8' })
  .split('\0')
  .filter(Boolean)
  .map((p) => p.slice(PASTA_NORMAS.length))
  .filter((nome) => !nome.includes('/') && !FORA_DA_REGRA.has(nome));

function linhasDaTabela() {
  const ini = MANIFESTO.indexOf('## Texto versionado nesta pasta');
  assert.ok(ini >= 0, 'o MANIFEST perdeu a seção "Texto versionado nesta pasta"');
  const fim = MANIFESTO.indexOf('\n## ', ini + 1);
  return MANIFESTO.slice(ini, fim < 0 ? undefined : fim)
    .split(/\r?\n/)
    .map((l) => /^\|\s*`([^`]+)`\s*\|/.exec(l)?.[1])
    .filter(Boolean);
}

// sha256 do conteúdo como o git guarda (texto normalizado para LF pelo .gitattributes).
function sha256Git(nome) {
  const bruto = readFileSync(join(RAIZ, PASTA_NORMAS, nome));
  const ehTexto = !bruto.includes(0);
  const conteudo = ehTexto ? Buffer.from(bruto.toString('latin1').replace(/\r\n/g, '\n'), 'latin1') : bruto;
  return createHash('sha256').update(conteudo).digest('hex');
}

test('a pasta tem texto versionado para conferir', () => {
  assert.ok(versionados.length > 0);
});

test('todo arquivo versionado da pasta está na tabela, com fonte e data (RF-11)', () => {
  const fora = versionados.filter((nome) => !normaListada(`${PASTA_NORMAS}${nome}`, RAIZ));
  assert.deepEqual(fora, [], `fora da tabela "Texto versionado nesta pasta" do MANIFEST (ou sem fonte/data AAAA-MM-DD): ${fora.join(', ')}`);
});

test('toda linha da tabela aponta para um arquivo versionado da pasta', () => {
  const existentes = new Set(versionados);
  const orfas = linhasDaTabela().filter((nome) => !existentes.has(nome));
  assert.deepEqual(orfas, [], `linha do MANIFEST sem arquivo versionado: ${orfas.join(', ')}`);
});

test('o sha256 citado logo depois de um arquivo versionado bate com o conteúdo dele', () => {
  const erros = [];
  let conferidos = 0;
  for (const nome of versionados) {
    const esc = nome.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // "`<arquivo>` (sha256 `<hex>`" ou "`<arquivo>` (versionado, sha256 `<hex>`": até 40 caracteres entre os dois.
    const re = new RegExp(`\`${esc}\`[^\`]{0,40}?sha256 \`([0-9a-f]{64})\``, 'g');
    for (const m of MANIFESTO.matchAll(re)) {
      conferidos += 1;
      const real = sha256Git(nome);
      if (m[1] !== real) erros.push(`${nome}: MANIFEST diz ${m[1]}, o arquivo tem ${real}`);
    }
  }
  assert.deepEqual(erros, []);
  assert.ok(conferidos > 0, 'nenhum sha256 citado foi conferido: o padrão do MANIFEST mudou?');
});
