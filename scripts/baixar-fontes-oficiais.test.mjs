// L-20261128-185203-e24b: rodar o baixador não pode apagar o que foi escrito à mão no MANIFEST.md (a tabela "Texto
// versionado nesta pasta" sustenta a recusa de norma do lacunas.mjs). Roda numa CÓPIA e sem rede: o arquivo da fonte já
// existe na cópia, então o script só o lê.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PASTA = 'docs/accounting/fontes-oficiais';
const REAL = fs.readFileSync(path.join(RAIZ, PASTA, 'MANIFEST.md'), 'utf8').replace(/\r\n/g, '\n');
const sha12 = (t) => createHash('sha256').update(t).digest('hex').slice(0, 12);

function rodar(id, arquivo, conteudo, manifesto = REAL) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fontes-'));
  try {
    const pasta = path.join(dir, PASTA);
    fs.mkdirSync(pasta, { recursive: true });
    fs.writeFileSync(path.join(pasta, 'MANIFEST.md'), manifesto);
    fs.writeFileSync(path.join(pasta, arquivo), conteudo);
    execFileSync(process.execPath, [path.join(RAIZ, 'scripts/baixar-fontes-oficiais.mjs'), `--so=${id}`], { cwd: dir });
    return fs.readFileSync(path.join(pasta, 'MANIFEST.md'), 'utf8');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
const linhaDe = (texto, id) => texto.split('\n').find((l) => l.startsWith(`| ${id} |`));
const semLinha = (texto, id) => texto.split('\n').filter((l) => !l.startsWith(`| ${id} |`));

test('--so=<id> muda só a linha daquela fonte: o resto do MANIFEST, inclusive o escrito à mão, fica', () => {
  const depois = rodar('lc-116-2003', 'LC-116-2003.html', 'texto novo');
  assert.ok(depois.includes('## Texto versionado nesta pasta'));
  assert.deepEqual(semLinha(depois, 'lc-116-2003'), semLinha(REAL, 'lc-116-2003'));
  const linha = linhaDe(depois, 'lc-116-2003');
  assert.ok(linha.includes(`| 10 | \`${sha12('texto novo')}\` |`), linha);
  assert.ok(linha.startsWith(linhaDe(REAL, 'lc-116-2003').split(' | ').slice(0, 3).join(' | ')), linha);
});

test('linha com errata escrita à mão troca bytes e sha e mantém a errata', () => {
  const depois = rodar('in-1700-2017', 'IN-RFB-1700-2017.json', '{"outrosSegmentos":[]}');
  assert.match(linhaDe(depois, 'in-1700-2017'), new RegExp(`\`${sha12('{"outrosSegmentos":[]}')}\` \\*\\*\\[ERRATA 10/10`));
  assert.deepEqual(semLinha(depois, 'in-1700-2017'), semLinha(REAL, 'in-1700-2017'));
});

test('fonte que ainda não está no manifesto entra na tabela e nas URLs, sem mexer no resto', () => {
  const semFonte = semLinha(REAL, 'lc-116-2003').filter((l) => !l.startsWith('- **lc-116-2003**')).join('\n');
  const depois = rodar('lc-116-2003', 'LC-116-2003.html', 'x', semFonte);
  const linhas = depois.split('\n');
  assert.ok(linhas.indexOf(linhaDe(depois, 'lc-116-2003')) < linhas.indexOf('## Texto versionado nesta pasta'));
  const url = linhas.findIndex((l) => l.startsWith('- **lc-116-2003** — <'));
  assert.ok(url > linhas.indexOf('## URLs de origem') && url < linhas.indexOf('## Anexos binários dos atos da RFB'));
  const novas = linhas.filter((l) => !l.startsWith('| lc-116-2003 |') && !l.startsWith('- **lc-116-2003**'));
  assert.deepEqual(novas, semFonte.split('\n'));
});
