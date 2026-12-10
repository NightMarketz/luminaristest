#!/usr/bin/env node
// Teste novo rodado 3 vezes (E3, contra flaky), com a mesma semente e o mesmo relógio.
//   node harness/gates/teste-novo-3x.mjs --base <ref>            roda os arquivos de teste somados desde a base
//   node harness/gates/teste-novo-3x.mjs --base <ref> --listar   só diz o que rodaria (formato de GITHUB_OUTPUT)
//   node harness/gates/teste-novo-3x.mjs --arquivos <a> <b>…     roda arquivos nomeados
// Semente: ordem sorteada com SEMENTE no jest e no vitest. Relógio: só o Date é falso, começa em RELOGIO e anda
// (timers continuam reais), no unit do server e no front. Integração e aceite do server levam só a semente (o banco tem relógio
// próprio) e os testes node (harness/ e scripts/) só as 3 rodadas (o runner não sorteia nem falsifica relógio).
import { execFileSync, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { existsSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const RODADAS = 3;
export const SEMENTE = 20261204;
export const RELOGIO = '2026-06-15T15:00:00.000Z';

const RAIZ = fileURLToPath(new URL('../..', import.meta.url));

/** Projeto do jest do server que acha o arquivo: espelha os `testMatch` de `server/jest.config.js`. */
export function projetoDoServer(arquivo) {
  if (/\.(acceptance|e2e\.integration)\.test\.ts$/.test(arquivo)) return 'acceptance';
  return arquivo.endsWith('.integration.test.ts') ? 'integration' : 'unit';
}

/** Separa os arquivos de teste pelo runner que os executa. */
export function agrupar(arquivos) {
  const grupos = { unit: [], integration: [], acceptance: [], front: [], node: [], fora: [] };
  for (const a of arquivos) {
    if (!/\.(test|spec)\.[cm]?[jt]sx?$/.test(a)) continue;
    if (/^server\/src\/.*__tests__\/.*\.(test|spec)\.ts$/.test(a)) {
      grupos[projetoDoServer(a)].push(a);
    } else if (/^my-app\/(?!e2e\/).*\.(test|spec)\.tsx?$/.test(a)) grupos.front.push(a);
    else if (/^(harness|scripts)\/.*\.test\.(mjs|ts)$/.test(a)) grupos.node.push(a);
    else grupos.fora.push(a);
  }
  return grupos;
}

function somados(base) {
  return execFileSync('git', ['-C', RAIZ, '-c', 'core.quotepath=false', 'diff', '--name-only', '--find-renames', '--diff-filter=A', `${base}...HEAD`], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
    .split('\n')
    .filter(Boolean);
}

const barra = (caminho) => caminho.replaceAll('\\', '/');
// resolvido a partir do pacote: o vitest do my-app mora em my-app/node_modules
const binario = (pasta, pacote, arquivo) => join(dirname(createRequire(join(RAIZ, pasta, 'package.json')).resolve(`${pacote}/package.json`)), arquivo);

function tresVezes(rotulo, args, cwd) {
  for (let rodada = 1; rodada <= RODADAS; rodada++) {
    console.log(`::group::${rotulo}, rodada ${rodada} de ${RODADAS}`);
    const r = spawnSync(process.execPath, args, { cwd, stdio: 'inherit', env: { ...process.env, GATE_RELOGIO: RELOGIO, GATE_SEMENTE: String(SEMENTE) } });
    console.log('::endgroup::');
    if (r.status !== 0) {
      console.error(`teste-novo-3x: ${rotulo} falhou na rodada ${rodada} de ${RODADAS} (semente ${SEMENTE}, relógio ${RELOGIO})`);
      return false;
    }
  }
  return true;
}

/** Config temporária ao lado da do pacote (o harness não importa o produto: quem a importa é o runner). */
function comConfig(caminho, texto, rodar) {
  writeFileSync(caminho, texto);
  try {
    return rodar(caminho);
  } finally {
    rmSync(caminho, { force: true });
  }
}

export function rodar(grupos) {
  let ok = true;
  const server = join(RAIZ, 'server');
  const relativo = (lista, pasta) => lista.map((a) => a.slice(pasta.length + 1));
  if (grupos.unit.length || grupos.integration.length || grupos.acceptance.length) {
    const relogio = barra(fileURLToPath(new URL('./relogio-jest.cjs', import.meta.url)));
    const config = [
      "const base = require('./jest.config.js');",
      'module.exports = { ...base, projects: base.projects.map((p) => (p.displayName === "unit"',
      `  ? { ...p, setupFilesAfterEnv: [...(p.setupFilesAfterEnv ?? []), ${JSON.stringify(relogio)}] } : p)) };`,
      '',
    ].join('\n');
    comConfig(join(server, `.gate-3x.${process.pid}.jest.config.js`), config, (arquivo) => {
      for (const projeto of ['unit', 'integration', 'acceptance']) {
        if (!grupos[projeto].length) continue;
        const extra = projeto === 'unit' ? [] : ['--runInBand', '--forceExit'];
        const args = [binario('server', 'jest', 'bin/jest.js'), '--config', arquivo, '--randomize', `--seed=${SEMENTE}`, ...extra, '--runTestsByPath', ...relativo(grupos[projeto], 'server'), '--selectProjects', projeto];
        ok = tresVezes(`server ${projeto}`, args, server) && ok;
      }
    });
  }
  if (grupos.front.length) {
    const front = join(RAIZ, 'my-app');
    const relogio = barra(fileURLToPath(new URL('./relogio-vitest.mjs', import.meta.url)));
    const config = [
      "import { mergeConfig } from 'vitest/config';",
      "import base from './vitest.config';",
      `export default mergeConfig(base, { test: { setupFiles: [${JSON.stringify(relogio)}] } });`,
      '',
    ].join('\n');
    comConfig(join(front, `.gate-3x.${process.pid}.vitest.config.ts`), config, (arquivo) => {
      const args = [binario('my-app', 'vitest', 'vitest.mjs'), 'run', ...relativo(grupos.front, 'my-app'), '--config', arquivo, '--sequence.shuffle', `--sequence.seed=${SEMENTE}`];
      ok = tresVezes('my-app', args, front) && ok;
    });
  }
  if (grupos.node.length) ok = tresVezes('node --test', ['--import', 'tsx', '--test', ...grupos.node], RAIZ) && ok;
  return ok;
}

function main(argv) {
  let arquivos;
  if (argv.includes('--arquivos')) arquivos = argv.slice(argv.indexOf('--arquivos') + 1).map(barra);
  else if (argv.includes('--base') && argv[argv.indexOf('--base') + 1]) arquivos = somados(argv[argv.indexOf('--base') + 1]);
  else {
    console.error('uso: node harness/gates/teste-novo-3x.mjs (--base <ref> [--listar] | --arquivos <a>…)');
    return 2;
  }
  const ausentes = arquivos.filter((a) => !existsSync(join(RAIZ, a)));
  if (ausentes.length) {
    console.error(`teste-novo-3x: arquivo inexistente: ${ausentes.join(', ')}`);
    return 1;
  }
  const grupos = agrupar(arquivos);
  const doServer = grupos.unit.length + grupos.integration.length + grupos.acceptance.length;
  const total = doServer + grupos.front.length + grupos.node.length;
  if (argv.includes('--listar')) {
    console.log(`tem=${total > 0}\nserver=${doServer > 0}`);
    return 0;
  }
  if (grupos.fora.length) console.log(`teste-novo-3x: fora do gate (sem runner conhecido): ${grupos.fora.join(', ')}`);
  console.log(`teste-novo-3x: ${total} arquivo(s) de teste novo(s)`);
  return rodar(grupos) ? 0 : 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
