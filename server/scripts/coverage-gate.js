/* eslint-disable */
// Gate de cobertura do CI. Os testes rodam em 7 shards (unit 3 + integration 4); o
// `coverageThreshold` do Jest, aplicado por shard, mediria cada fatia contra o código inteiro
// e reprovaria sempre. Aqui junta os `coverage-final.json` de todos os shards e aplica o
// MESMO `coverageThreshold.global` do jest.config.js — o piso continua tendo uma fonte só.
// O piso é ratchet: com `--base <ref>`, piso menor que o do jest.config.js da base reprova, e a base ilegível
// também. Ele sobe até o inteiro do valor medido; a saída avisa quando dá para subir.
// Uso: node scripts/coverage-gate.js <dir-com-os-json> [--base <ref>]
const fs = require('fs');
const path = require('path');
const Module = require('module');
const { execFileSync } = require('child_process');
const libCoverage = require('istanbul-lib-coverage');

const dir = process.argv[2];
const comBase = process.argv.includes('--base');
const base = comBase ? process.argv[process.argv.indexOf('--base') + 1] : undefined;
if (!dir || (comBase && !base)) {
  console.error('uso: node scripts/coverage-gate.js <dir> [--base <ref>]');
  process.exit(2);
}

/** coverageThreshold.global do jest.config.js como ele está no ref. Lança se não der para ler. */
function pisoDaBase(ref) {
  const raiz = path.join(__dirname, '..');
  const texto = execFileSync('git', ['-C', raiz, 'show', `${ref}:./jest.config.js`], { encoding: 'utf8' });
  const arquivo = path.join(raiz, 'jest.config.js');
  const modulo = new Module(arquivo, module);
  modulo.filename = arquivo;
  modulo.paths = Module._nodeModulePaths(raiz);
  modulo._compile(texto, arquivo);
  return modulo.exports.coverageThreshold.global;
}
const files = [];
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name === 'coverage-final.json') files.push(p);
  }
})(dir);
// 7 shards esperados; menos que isso = shard sem artefato, e o número sairia baixo por falta de dado.
const EXPECTED = Number(process.env.COVERAGE_SHARDS || 7);
if (files.length !== EXPECTED) {
  console.error(`::error::esperava ${EXPECTED} coverage-final.json, achei ${files.length}`);
  process.exit(1);
}

const map = libCoverage.createCoverageMap({});
for (const f of files) map.merge(JSON.parse(fs.readFileSync(f, 'utf8')));
const summary = map.getCoverageSummary();

const threshold = require('../jest.config.js').coverageThreshold.global;
const anterior = base ? pisoDaBase(base) : null;
let failed = false;
let caiu = false;
for (const key of ['statements', 'branches', 'functions', 'lines']) {
  const pct = summary[key].pct;
  const min = threshold[key];
  const ok = pct >= min;
  if (!ok) failed = true;
  const folga = Math.floor(pct) > min ? ` — dá para subir o piso até ${Math.floor(pct)}%` : '';
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${key.padEnd(10)} ${pct.toFixed(2)}% (piso ${min}%)${ok ? folga : ''}`);
  if (anterior && !(min >= anterior[key])) {
    caiu = true;
    console.error(`::error::o piso de ${key} desceu: ${anterior[key]}% na base, ${min}% aqui. Ele só sobe.`);
  }
}
if (failed) {
  console.error('::error::cobertura abaixo do piso de server/jest.config.js coverageThreshold.global');
}
if (failed || caiu) process.exit(1);
