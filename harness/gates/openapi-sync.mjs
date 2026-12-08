#!/usr/bin/env node
// openapi.json em sincronia com o gerador (E3, codegen), em ratchet: a deriva que já existia fica no baseline e só
// deriva nova reprova. Compara por operação e por schema, sem depender de ordem de chave nem de fim de linha.
//   node harness/gates/openapi-sync.mjs [--base <ref>]
//   node harness/gates/openapi-sync.mjs --atualizar     regrava o baseline (crescer só por PR vermelho)
// Conserta-se regenerando o arquivo: cd server && npm run docs:generate.
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = fileURLToPath(new URL('../..', import.meta.url));
const BASELINE = 'harness/gates/baselines/openapi.deriva.json';

const canonico = (v) => {
  if (Array.isArray(v)) return `[${v.map(canonico).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonico(v[k])}`).join(',')}}`;
  return JSON.stringify(typeof v === 'string' ? v.replaceAll('\r', '') : v) ?? 'null';
};
const marca = (texto) => createHash('sha1').update(texto).digest('hex').slice(0, 12);

/** Map(operação ou schema → forma canônica). */
export function itens(spec) {
  const saida = new Map();
  for (const [caminho, operacoes] of Object.entries(spec.paths ?? {})) {
    for (const [metodo, corpo] of Object.entries(operacoes)) saida.set(`${metodo} ${caminho}`, canonico(corpo));
  }
  for (const [nome, corpo] of Object.entries(spec.components?.schemas ?? {})) saida.set(`schema ${nome}`, canonico(corpo));
  return saida;
}

/** O que o gerador produz e o arquivo versionado não tem igual. A marca faz item já em deriva, se mudar de novo, contar. */
export function deriva(gerado, versionado) {
  const novo = itens(gerado);
  const velho = itens(versionado);
  const saida = [];
  for (const [nome, forma] of novo) {
    if (!velho.has(nome)) saida.push(`falta ${nome} @${marca(forma)}`);
    else if (velho.get(nome) !== forma) saida.push(`difere ${nome} @${marca(forma)}`);
  }
  for (const nome of velho.keys()) if (!novo.has(nome)) saida.push(`sobra ${nome}`);
  return saida.sort();
}

export function julgar({ atual, baseline, baselineDaBase }) {
  const conhecidas = new Set(baseline);
  const novas = atual.filter((e) => !conhecidas.has(e));
  const naBase = baselineDaBase ? new Set(baselineDaBase) : null;
  const cresceu = naBase ? baseline.filter((e) => !naBase.has(e)) : [];
  const texto = [`deriva do openapi.json: ${atual.length} no código, ${baseline.length} no baseline`];
  for (const e of novas) texto.push(`FAIL deriva nova: ${e}`);
  for (const e of cresceu) texto.push(`FAIL o baseline cresceu em relação à base: ${e}`);
  if (novas.length) texto.push('Regenere o contrato (cd server && npm run docs:generate) e commite server/public/openapi.json.');
  return { ok: !novas.length && !cresceu.length, texto: texto.join('\n') };
}

/** Roda o gerador do server num processo próprio, no diretório dele: o harness não importa o produto. */
function gerarSpec() {
  const programa = "const { options } = require('./scripts/generate-openapi.js'); process.stdout.write(JSON.stringify(require('swagger-jsdoc')(options)));";
  const r = spawnSync(process.execPath, ['-e', programa], { cwd: join(RAIZ, 'server'), encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(`o gerador do openapi falhou: ${r.stderr}`);
  const spec = JSON.parse(r.stdout);
  if (!Object.keys(spec.paths ?? {}).length) throw new Error('o gerador do openapi não devolveu nenhum caminho');
  return spec;
}

function baselineNo(ref) {
  const git = (...a) => execFileSync('git', ['-C', RAIZ, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 });
  git('rev-parse', '--verify', `${ref}^{commit}`);
  if (!git('ls-tree', '--name-only', ref, '--', BASELINE).trim()) return null;
  return JSON.parse(git('show', `${ref}:${BASELINE}`)).entradas;
}

function main(argv) {
  const base = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : undefined;
  if (argv.includes('--base') && !base) {
    console.error('uso: node harness/gates/openapi-sync.mjs [--base <ref>] [--atualizar]');
    return 2;
  }
  const versionado = JSON.parse(readFileSync(join(RAIZ, 'server/public/openapi.json'), 'utf8'));
  const atual = deriva(gerarSpec(), versionado);
  const arquivo = join(RAIZ, BASELINE);
  if (argv.includes('--atualizar')) {
    writeFileSync(arquivo, `${JSON.stringify({ geradoPor: 'harness/gates/openapi-sync.mjs --atualizar', entradas: atual }, null, 2)}\n`);
    console.log(`${atual.length} derivas gravadas em ${BASELINE}`);
    return 0;
  }
  const { entradas } = JSON.parse(readFileSync(arquivo, 'utf8'));
  const { ok, texto } = julgar({ atual, baseline: entradas, baselineDaBase: base ? baselineNo(base) : null });
  (ok ? console.log : console.error)(texto);
  return ok ? 0 : 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
