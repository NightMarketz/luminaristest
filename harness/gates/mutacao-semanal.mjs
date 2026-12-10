#!/usr/bin/env node
// Mutação como rotina semanal (E3 ajuste 5, fase E-3 item 10): não trava PR. Escore de módulo crítico abaixo do
// baseline abre lacuna P1 na caixa. Reusa server/scripts/mutation-diff.mjs, numa vaga do heavy-slot.
//   node harness/gates/mutacao-semanal.mjs                      muta o que mudou desde a última rodada e julga
//   node harness/gates/mutacao-semanal.mjs --relatorio <json>   só julga um relatório pronto
//     --seco       imprime as lacunas em vez de registrar
//     --atualizar  grava no baseline o escore medido dos módulos do relatório
// Limite: com o mutation-diff, o escore é o dos mutantes das linhas mudadas na semana, não o do módulo inteiro.
// Quem agenda é a rotina (fase I); este script não agenda nada.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { globToRegex } from '../../scripts/paralelo.mjs';

const RAIZ = fileURLToPath(new URL('../..', import.meta.url));
const BASELINE = join(RAIZ, 'harness/gates/baselines/mutacao.json');
const RELATORIO = join(RAIZ, 'server/reports/mutation/diff/mutation.json');

export const moduloDe = (caminho) => /^server\/src\/(features\/[^/]+|lib\/[^/.]+|[^/]+)/.exec(caminho)?.[1] ?? caminho;

/** Map(módulo crítico → escore 0..100, ou ausente se nada pontua). Caminhos do relatório são relativos a server/. */
export function escores(relatorio, criticos) {
  const padroes = criticos.map((e) => globToRegex(e.glob));
  const soma = new Map();
  for (const [arquivo, { mutants }] of Object.entries(relatorio.files ?? {})) {
    const caminho = `server/${arquivo.replaceAll('\\', '/')}`;
    if (!padroes.some((re) => re.test(caminho))) continue;
    const s = soma.get(moduloDe(caminho)) ?? { mortos: 0, total: 0 };
    for (const m of mutants) {
      if (m.status === 'Killed' || m.status === 'Timeout') { s.mortos += 1; s.total += 1; } else if (m.status === 'Survived' || m.status === 'NoCoverage') s.total += 1;
    }
    soma.set(moduloDe(caminho), s);
  }
  return new Map([...soma].filter(([, s]) => s.total).map(([m, s]) => [m, Math.floor((1000 * s.mortos) / s.total) / 10]));
}

export const quedas = (medidos, baseline) =>
  [...medidos].filter(([m, e]) => m in baseline && e < baseline[m]).map(([modulo, escore]) => ({ modulo, escore, antes: baseline[modulo] }));

/** Argumentos do `lacunas.mjs add`: regressão em E3 silenciosa deriva P1. */
export const lacunaDe = ({ modulo, escore, antes }) => [
  'add', '--local', `server/src/${modulo}`, '--classe', 'debito', '--dominio', 'engenharia', '--gravidade', 'G3', '--exposicao', 'E3',
  '--deteccao', 'silencioso', '--certeza', 'verificado', '--gatilho', 'regressao', '--no', 'HARNESS',
  '--o-que', `escore de mutação de ${modulo} caiu abaixo do baseline: ${escore}% contra ${antes}%`,
  '--evidencia', 'server/reports/mutation/diff/mutation.json da rotina semanal',
  '--como-provar', 'node harness/gates/mutacao-semanal.mjs --seco',
];

function rodar() {
  const comum = resolve(RAIZ, execFileSync('git', ['-C', RAIZ, 'rev-parse', '--git-common-dir'], { encoding: 'utf8' }).trim());
  const estado = join(comum, 'harness', 'mutacao.json');
  const cabeca = execFileSync('git', ['-C', RAIZ, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  const desde = existsSync(estado) ? JSON.parse(readFileSync(estado, 'utf8')).ultimo : 'HEAD~50';
  rmSync(RELATORIO, { force: true });
  const r = spawnSync(process.execPath, ['scripts/heavy-slot.cjs', 'run', '--label', 'mutacao-semanal', '--', 'node', 'server/scripts/mutation-diff.mjs', '--base', desde], { cwd: RAIZ, stdio: 'inherit' });
  if (r.status !== 0) throw new Error(`mutation-diff saiu ${r.status}`);
  return () => {
    mkdirSync(dirname(estado), { recursive: true });
    writeFileSync(estado, `${JSON.stringify({ ultimo: cabeca })}\n`);
  };
}

function main(argv) {
  const dado = argv.includes('--relatorio') ? argv[argv.indexOf('--relatorio') + 1] : undefined;
  const seco = argv.includes('--seco');
  const marcar = dado ? () => {} : rodar();
  const arquivo = dado ?? RELATORIO;
  if (!existsSync(arquivo)) {
    console.log('mutação: nada a mutar nesta rodada');
    marcar();
    return 0;
  }
  const medidos = escores(JSON.parse(readFileSync(arquivo, 'utf8')), JSON.parse(readFileSync(join(RAIZ, 'harness/criticos.json'), 'utf8')).entradas);
  const baseline = JSON.parse(readFileSync(BASELINE, 'utf8'));
  for (const [m, e] of medidos) console.log(`${m}: ${e}% (baseline ${m in baseline ? `${baseline[m]}%` : 'sem'})`);
  if (argv.includes('--atualizar')) {
    writeFileSync(BASELINE, `${JSON.stringify({ ...baseline, ...Object.fromEntries(medidos) }, null, 2)}\n`);
  } else {
    for (const q of quedas(medidos, baseline)) {
      const args = lacunaDe(q);
      if (seco) console.log(`lacunas.mjs ${args.join(' ')}`);
      else execFileSync(process.execPath, ['scripts/lacunas.mjs', ...args], { cwd: RAIZ, stdio: 'inherit' });
    }
  }
  marcar();
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
