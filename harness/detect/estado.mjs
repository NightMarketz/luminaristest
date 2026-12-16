/**
 * Detector de estado (BRIEF HARNESS fase B item 10 e §4.8; F-HAR-1 = a). Roda sem `tsx`, sem Zod e sem
 * `node_modules`: só módulos `node:`.
 *
 *   node harness/detect/estado.mjs [--leitor <nome>]
 *
 * Uma linha no stdout: `SEM_MUDANCA` ou `MUDOU <motivo curto>`. Sai 0 nos dois casos e 1 em erro de leitura.
 *
 * Como os heartbeats (D-2026-12-02 B5), compara com a execução anterior do mesmo leitor. A marca é do detector
 * (`<harness>/detect/<leitor>.json`): ele não grava estado nem trilha. Sem marca, toda tarefa conta como nova.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

/** O formato que o `armazem.ts` grava. O teste de paridade compara as duas constantes com o schema. */
export const VERSAO_LIDA = 1;
export const CAMPOS_DO_ESTADO = [
  'versao', 'task_id', 'tipo', 'estado', 'spec_id', 'spec_hash', 'autorizacao', 'attempt', 'rodada_revisao', 'pr',
  'head_sha', 'release', 'saidas', 'atualizado_em', 'linha_pendente',
];

const CITADAS = 5;

function lerJson(caminho) {
  try {
    return JSON.parse(readFileSync(caminho, 'utf8'));
  } catch (e) {
    if (e.code === 'ENOENT') return undefined;
    throw new Error(`não li ${caminho}: ${e.message}`);
  }
}

/** `{ <task_id>: { estado, em } }` de todo `estado/*.json`. Pasta ausente = o motor ainda não gravou nada. */
export function lerEstados(raiz) {
  const pasta = join(raiz, 'estado');
  let nomes;
  try {
    nomes = readdirSync(pasta);
  } catch (e) {
    if (e.code === 'ENOENT') return {};
    throw new Error(`não li ${pasta}: ${e.message}`);
  }
  const lidas = {};
  for (const nome of nomes.filter((n) => n.endsWith('.json')).sort()) {
    const caminho = join(pasta, nome);
    const dado = lerJson(caminho);
    if (dado === undefined) continue;
    if (dado?.versao !== VERSAO_LIDA) throw new Error(`versao ${dado?.versao} em ${caminho}; o detector lê a ${VERSAO_LIDA}`);
    const { task_id: id, estado, atualizado_em: em } = dado;
    if (![id, estado, em].every((v) => typeof v === 'string' && v)) throw new Error(`${caminho} fora do formato`);
    lidas[id] = { estado, em };
  }
  return lidas;
}

export function comparar(antes, agora) {
  const mudou = Object.entries(agora)
    .filter(([id, t]) => antes[id]?.estado !== t.estado || antes[id]?.em !== t.em)
    .map(([id, t]) => `${id}=${t.estado}`);
  return [...mudou, ...Object.keys(antes).filter((id) => !(id in agora)).map((id) => `${id}=removida`)];
}

const frase = (mudancas) => (mudancas.length === 0 ? 'SEM_MUDANCA' : `MUDOU ${mudancas.length}: ${[
  ...mudancas.slice(0, CITADAS), ...(mudancas.length > CITADAS ? ['…'] : []),
].join(' ')}`);

function raizDoHarness() {
  if (process.env.LUMINARIS_HARNESS_DIR) return process.env.LUMINARIS_HARNESS_DIR;
  const comum = execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], {
    encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
  });
  return join(comum.trim(), 'harness');
}

function leitorDe(argv) {
  if (argv.length === 0) return 'padrao';
  if (argv.length === 2 && argv[0] === '--leitor' && /^[a-z0-9-]+$/.test(argv[1])) return argv[1];
  throw new Error('uso: node harness/detect/estado.mjs [--leitor <nome em a-z, 0-9 e ->]');
}

export function detectar(raiz, leitor) {
  const marca = join(raiz, 'detect', `${leitor}.json`);
  const antes = lerJson(marca)?.tarefas ?? {};
  const agora = lerEstados(raiz);
  const mudancas = comparar(antes, agora);
  if (mudancas.length > 0) {
    mkdirSync(dirname(marca), { recursive: true });
    const temporario = `${marca}.${process.pid}.tmp`;
    writeFileSync(temporario, `${JSON.stringify({ versao: VERSAO_LIDA, tarefas: agora })}\n`);
    renameSync(temporario, marca);
  }
  return frase(mudancas);
}

// Importado pelo teste de paridade, não roda.
if (basename(process.argv[1] ?? '') === 'estado.mjs') {
  try {
    process.stdout.write(`${detectar(raizDoHarness(), leitorDe(process.argv.slice(2)))}\n`);
  } catch (e) {
    process.stderr.write(`ERRO ${e.message.split('\n')[0]}\n`);
    process.exitCode = 1;
  }
}
