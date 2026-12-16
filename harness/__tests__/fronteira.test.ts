// BRIEF HARNESS C-11: o harness não importa server/ nem my-app/, e nenhum dos dois importa o harness. A única exceção é
// nomeada (F-HAR-9): a máscara de PII, módulo puro. É teste, e não config nova de dependency-cruiser na raiz.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
const EXCECAO = 'server/src/lib/pii/mascara';
const IGNORADAS = new Set(['node_modules', '.next', 'out', 'dist', 'coverage', 'generated']);
const IMPORTA = /(?:\bfrom\s*|\bimport\s*\(\s*|\brequire\s*\(\s*|\bimport\s+)(['"])([^'"\n]+)\1/g;

const dentro = (caminho: string, pasta: string): boolean => caminho === pasta || caminho.startsWith(`${pasta}/`);

/** Especificadores de `conteudo` (arquivo relativo à raiz) que cruzam a fronteira. */
function violacoes(arquivo: string, conteudo: string): string[] {
  const doHarness = dentro(arquivo, 'harness');
  return [...conteudo.matchAll(IMPORTA)].map((m) => m[2] ?? '').filter((alvo) => {
    const caminho = alvo.startsWith('.')
      ? relative(REPO, resolve(REPO, dirname(arquivo), alvo)).split(sep).join('/')
      : alvo;
    if (!doHarness) return dentro(caminho, 'harness') || dentro(caminho, 'luminaris-harness');
    if (caminho.replace(/\.[cm]?[jt]s$/, '') === EXCECAO) return false;
    return ['server', 'my-app', 'luminaris-server', 'luminaris'].some((pasta) => dentro(caminho, pasta));
  });
}

function fontes(pasta: string): string[] {
  return readdirSync(join(REPO, pasta), { withFileTypes: true }).flatMap((e) => {
    const caminho = `${pasta}/${e.name}`;
    if (e.isDirectory()) return IGNORADAS.has(e.name) ? [] : fontes(caminho);
    return /\.[cm]?[jt]sx?$/.test(e.name) ? [caminho] : [];
  });
}

function cruzamentos(pasta: string): { arquivos: number; achados: string[] } {
  const arquivos = fontes(pasta);
  return {
    arquivos: arquivos.length,
    achados: arquivos.flatMap((a) => violacoes(a, readFileSync(join(REPO, a), 'utf8')).map((alvo) => `${a} → ${alvo}`)),
  };
}

// Mínimo por pasta: a fundação (C-1) tem três arquivos em harness/; os dois lados do produto têm centenas.
for (const [pasta, minimo] of [['harness', 3], ['server/src', 100], ['my-app', 100]] as const) {
  test(`${pasta}: nenhum import cruza a fronteira do harness`, () => {
    const { arquivos, achados } = cruzamentos(pasta);
    assert.ok(arquivos >= minimo, `varredura vazia em ${pasta}`);
    assert.deepEqual(achados, []);
  });
}

test('a varredura acusa cada forma de import, nos dois sentidos, e libera só a máscara de PII', () => {
  const de = (alvo: string): string => `import x from '${alvo}';`;
  const formas = (alvo: string): string[] => [de(alvo), `await import('${alvo}')`, `require("${alvo}")`, `import '${alvo}'`];
  for (const texto of formas('../../server/src/lib/factory')) assert.equal(violacoes('harness/schemas/x.ts', texto).length, 1, texto);
  assert.equal(violacoes('harness/x.ts', de('../my-app/lib/y')).length, 1);
  assert.equal(violacoes('harness/x.ts', de('luminaris-server')).length, 1);
  assert.equal(violacoes('harness/x.ts', de('../server/src/lib/pii/mascara.ts')).length, 0);
  assert.equal(violacoes('harness/x.ts', de('../server/src/lib/pii/outro')).length, 1);
  assert.equal(violacoes('server/src/lib/x.ts', de('../../../harness/schemas/estado')).length, 1);
  assert.equal(violacoes('my-app/lib/x.ts', de('luminaris-harness')).length, 1);
  assert.equal(violacoes('my-app/lib/x.ts', de('./harness')).length, 0);
  assert.equal(violacoes('harness/x.ts', de('./schemas/estado.ts')).length, 0);
});
