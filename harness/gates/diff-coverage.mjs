#!/usr/bin/env node
// Cobertura das linhas alteradas (E4): 90% nos módulos críticos (harness/criticos.json), 70% no resto do server e 60% no
// my-app. O que fica de fora no front é decidido pelo front-papeis.mjs (BRIEF HARNESS-COBERTURA-FRONT, CF-1.5).
//   node harness/gates/diff-coverage.mjs --base <ref> --server <dir> [--shards <n>] [--my-app <dir>] [--raiz <repo>]
// Os diretórios são os dos coverage-final.json (no CI, os artefatos dos shards). Linha alterada conta quando uma
// instrução começa nela; coberta quando algum shard a executou. A conta é por faixa (soma de todos os arquivos do
// diff), não por arquivo. Arquivo do server alterado que não aparece na cobertura reprova, salvo o que só tem tipos (sem instrução o jest não o lista). Sem --my-app as linhas do
// front são listadas como não medidas e não reprovam (o vitest ainda não gera cobertura); a presença de teste no front é
// cobrada pelo ratchet.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { globToRegex } from '../../scripts/paralelo.mjs';
import { classificarFront } from './front-papeis.mjs';

export const PISOS = { critico: 90, server: 70, 'my-app': 60 };

const FORA = /(^|\/)(__tests__|__mocks__)\/|\.(test|spec)\.[cm]?[jt]sx?$|\.d\.ts$/;
// o mesmo recorte do collectCoverageFrom do jest do server
const SERVER = /^server\/src\/(?!scripts\/|types\/|server\.ts$|app\.ts$).+\.ts$/;

const casaAlgum = (globs) => {
  const res = globs.map(globToRegex);
  return (caminho) => res.some((re) => re.test(caminho));
};

const ehDoFront = (caminho, texto) => classificarFront(caminho, texto)?.medido === true && !caminho.endsWith('.d.ts');

const ladoDe = (caminho, texto) => {
  if (!FORA.test(caminho) && SERVER.test(caminho)) return 'server';
  return ehDoFront(caminho, texto) ? 'my-app' : null;
};

/**
 * `texto` é o do arquivo do front (os predicados de exclusão leem o conteúdo); sem ele, só os globs excluem.
 * @returns {{lado:'server'|'my-app', faixa:keyof typeof PISOS} | null}
 */
export function classificar(caminho, globsCriticos, texto) {
  const lado = ladoDe(caminho, texto);
  return lado && { lado, faixa: casaAlgum(globsCriticos)(caminho) ? 'critico' : lado };
}

/** `git diff --unified=0` → Map(caminho → linhas somadas ou mudadas no lado novo). */
export function linhasAlteradas(diff) {
  const saida = new Map();
  let caminho = null;
  let cabecalho = false;
  for (const linha of diff.split('\n')) {
    if (linha.startsWith('diff --git ')) {
      cabecalho = true;
      caminho = null;
    } else if (cabecalho && linha.startsWith('+++ ')) {
      caminho = linha.startsWith('+++ b/') ? linha.slice(6).replace(/\t?\r?$/, '') : null;
    } else if (linha.startsWith('@@ ')) {
      cabecalho = false;
      const m = /^@@ [^+]*\+(\d+)(?:,(\d+))? @@/.exec(linha);
      const quantas = m[2] === undefined ? 1 : Number(m[2]);
      if (!caminho || quantas === 0) continue;
      const linhas = saida.get(caminho) ?? [];
      for (let i = 0; i < quantas; i++) linhas.push(Number(m[1]) + i);
      saida.set(caminho, linhas);
    }
  }
  return saida;
}

/** Junta coverage-final.json de vários shards: Map(caminho no repo → Map(linha → alguém executou)). */
export function linhasCobertas(relatorios, lado) {
  const marca = `/${lado}/`;
  const saida = new Map();
  for (const relatorio of relatorios) {
    for (const [chave, dado] of Object.entries(relatorio)) {
      const absoluto = String(dado.path ?? chave).replaceAll('\\', '/');
      const corte = absoluto.lastIndexOf(marca);
      if (corte < 0) continue;
      const caminho = absoluto.slice(corte + 1);
      const linhas = saida.get(caminho) ?? new Map();
      for (const [id, pos] of Object.entries(dado.statementMap)) {
        const n = pos.start.line;
        linhas.set(n, linhas.get(n) === true || dado.s[id] > 0);
      }
      saida.set(caminho, linhas);
    }
  }
  return saida;
}

const COMENTARIO_OU_TEXTO = /("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g;

/**
 * Arquivo sem nenhuma instrução depois de tirar os tipos (só interface, type e `import type`). O jest não o põe no
 * coverage-final.json, ainda que um teste o importe, então a ausência dele no relatório não é falta de teste. Na dúvida
 * (sem texto, enum, sintaxe que o strip não aceita, qualquer resto de código) devolve false e a ausência continua reprovando.
 */
export function soTipos(texto) {
  if (typeof texto !== 'string' || typeof stripTypeScriptTypes !== 'function') return false;
  try {
    const js = stripTypeScriptTypes(texto).replace(COMENTARIO_OU_TEXTO, (_, texto) => texto ?? '');
    return js.replace(/\bexport\s*\{\s*\}\s*;?/g, '').trim() === '';
  } catch {
    return false;
  }
}

export function medir({ alteradas, globsCriticos, cobertura, textos = new Map() }) {
  const faixas = Object.fromEntries(Object.keys(PISOS).map((f) => [f, { total: 0, cobertas: 0 }]));
  const faltas = [];
  const semDado = [];
  const semInstrucao = [];
  const naoMedidos = [];
  for (const [caminho, linhas] of alteradas) {
    const classe = classificar(caminho, globsCriticos, textos.get(caminho));
    if (!classe) continue;
    const dados = cobertura[classe.lado];
    if (!dados) {
      naoMedidos.push(caminho);
      continue;
    }
    const doArquivo = dados.get(caminho);
    if (!doArquivo) {
      (classe.lado === 'server' && soTipos(textos.get(caminho)) ? semInstrucao : semDado).push(caminho);
      continue;
    }
    const descobertas = [];
    for (const n of linhas) {
      if (!doArquivo.has(n)) continue;
      faixas[classe.faixa].total++;
      if (doArquivo.get(n)) faixas[classe.faixa].cobertas++;
      else descobertas.push(n);
    }
    if (descobertas.length) faltas.push({ caminho, faixa: classe.faixa, linhas: descobertas });
  }
  return { faixas, faltas, semDado, semInstrucao, naoMedidos };
}

export function julgar({ faixas, faltas, semDado, semInstrucao = [], naoMedidos }) {
  const texto = [];
  let ok = semDado.length === 0;
  const abaixo = new Set();
  for (const [faixa, { total, cobertas }] of Object.entries(faixas)) {
    if (!total) continue;
    const pct = (cobertas / total) * 100;
    const passa = pct >= PISOS[faixa];
    if (!passa) {
      ok = false;
      abaixo.add(faixa);
    }
    texto.push(`${passa ? 'OK  ' : 'FAIL'} ${faixa}: ${cobertas}/${total} linhas alteradas cobertas (${pct.toFixed(1)}%, piso ${PISOS[faixa]}%)`);
  }
  for (const f of faltas.filter((x) => abaixo.has(x.faixa))) texto.push(`  sem teste: ${f.caminho}:${f.linhas.join(',')}`);
  for (const c of semDado) texto.push(`FAIL sem dado de cobertura para arquivo alterado: ${c}`);
  if (semInstrucao.length) texto.push(`OK   só tipos, sem instrução executável (nada a cobrir): ${semInstrucao.join(', ')}`);
  if (naoMedidos.length) texto.push(`PENDENTE (não mede, não reprova): ${naoMedidos.length} arquivo(s) do front sem relatório (a presença de teste é cobrada pelo ratchet; a porcentagem espera a fase CF-2, F-CF-1): ${naoMedidos.join(', ')}`);
  if (!texto.length) texto.push('nenhuma linha executável alterada nas faixas medidas');
  return { ok, texto: texto.join('\n') };
}

function relatoriosDe(dir) {
  return readdirSync(dir, { recursive: true })
    .filter((f) => String(f).endsWith('coverage-final.json'))
    .map((f) => JSON.parse(readFileSync(join(dir, String(f)), 'utf8')));
}

function main(argv) {
  const opcao = (nome) => (argv.includes(nome) ? argv[argv.indexOf(nome) + 1] : undefined);
  const base = opcao('--base');
  const dirServer = opcao('--server');
  if (!base || !dirServer) {
    console.error('uso: node harness/gates/diff-coverage.mjs --base <ref> --server <dir> [--shards <n>] [--my-app <dir>]');
    return 2;
  }
  const raiz = resolve(opcao('--raiz') ?? fileURLToPath(new URL('../..', import.meta.url)));
  const diff = execFileSync(
    'git',
    ['-C', raiz, '-c', 'core.quotepath=false', 'diff', '--unified=0', '--find-renames', '--no-color', '--no-ext-diff', '--src-prefix=a/', '--dst-prefix=b/', `${base}...HEAD`, '--', 'server/src', 'my-app'],
    { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 },
  );
  const { entradas } = JSON.parse(readFileSync(new URL('../criticos.json', import.meta.url), 'utf8'));
  const doServer = relatoriosDe(dirServer);
  const esperados = Number(opcao('--shards') ?? process.env.COVERAGE_SHARDS ?? 7);
  if (doServer.length !== esperados) {
    console.error(`diff-coverage: esperava ${esperados} coverage-final.json do server, achei ${doServer.length}`);
    return 1;
  }
  const dirFront = opcao('--my-app');
  const alteradas = linhasAlteradas(diff);
  const textos = new Map(
    [...alteradas.keys()].filter((c) => existsSync(join(raiz, c))).map((c) => [c, readFileSync(join(raiz, c), 'utf8')]),
  );
  const { ok, texto } = julgar(
    medir({
      alteradas,
      textos,
      globsCriticos: entradas.map((e) => e.glob),
      cobertura: { server: linhasCobertas(doServer, 'server'), 'my-app': dirFront ? linhasCobertas(relatoriosDe(dirFront), 'my-app') : null },
    }),
  );
  (ok ? console.log : console.error)(`diff-coverage (base ${base}):\n${texto}`);
  return ok ? 0 : 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
