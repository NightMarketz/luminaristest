// O que `instalar.mjs` e `red-team.mjs` dividem: pré-condição do Docker, leitura do repositório e o palco.
//
// O container nunca recebe a worktree crua: ela pode ter `.env` real. Recebe um palco, que é uma pasta temporária com
// cópias só dos arquivos que o git lista (o red-team: versionados e alvos), sem os de `segredo` em `harness/paths.json` e
// sem link simbólico.
import { spawnSync } from 'node:child_process';
import { copyFileSync, lstatSync, mkdirSync, readFileSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { globToRegex } from '../../scripts/paralelo.mjs';

const { acquire } = createRequire(import.meta.url)('../../scripts/heavy-slot.cjs');

export class Saida extends Error {
  constructor(codigo, mensagem) {
    super(mensagem);
    this.codigo = codigo;
  }
}

/** Pré-condição do BRIEF: `docker info` sai 0. */
export function exigirDocker() {
  const r = spawnSync('docker', ['info'], { stdio: 'ignore', timeout: 60_000 });
  if (r.status !== 0) throw new Saida(1, 'Docker indisponível');
}

/** Roda `docker` com a saída na tela e devolve o exit code. */
export function docker(argv) {
  const r = spawnSync('docker', argv, { stdio: 'inherit' });
  if (r.error) throw new Saida(1, `docker não rodou: ${r.error.message}`);
  return r.status ?? 1;
}

/** Segura uma vaga de trabalho pesado da máquina enquanto `fn` roda. */
export async function naVagaPesada(rotulo, fn) {
  const soltar = await acquire({ label: rotulo });
  try {
    return fn();
  } finally {
    soltar();
  }
}

/** Imagem do Node pelo `.nvmrc` (ou `engines.node`), versão do npm pelo `packageManager` e os workspaces. */
export function lerRepo(raiz) {
  let pacote;
  try {
    pacote = JSON.parse(readFileSync(join(raiz, 'package.json'), 'utf8'));
  } catch (e) {
    throw new Saida(1, `package.json da raiz ilegível: ${e.message}`);
  }
  let nvmrc = '';
  try {
    nvmrc = readFileSync(join(raiz, '.nvmrc'), 'utf8').trim().replace(/^v/, '');
  } catch (e) {
    if (e.code !== 'ENOENT') throw new Saida(1, `.nvmrc ilegível: ${e.message}`);
  }
  const versao = nvmrc || /\d+(\.\d+){0,2}/.exec(pacote.engines?.node ?? '')?.[0];
  if (!versao || !/^\d+(\.\d+){0,2}$/.test(versao)) throw new Saida(1, 'sem versão de Node em .nvmrc nem em engines.node');
  const npm = /^npm@(\d+\.\d+\.\d+)/.exec(pacote.packageManager ?? '')?.[1] ?? '';
  return { imagem: `node:${versao}`, npm, workspaces: Array.isArray(pacote.workspaces) ? pacote.workspaces : [] };
}

export function lerPadroesDeSegredo() {
  const { segredo, segredo_liberado: liberado } = JSON.parse(readFileSync(new URL('../paths.json', import.meta.url), 'utf8'));
  // sem caixa: no Windows `Server/.ENV` é o mesmo arquivo
  const re = (g) => new RegExp(globToRegex(g).source, 'i');
  const proibe = segredo.map(re);
  const libera = liberado.map(re);
  return (arquivo) => proibe.some((r) => r.test(arquivo)) && !libera.some((r) => r.test(arquivo));
}

export function listarDoGit(raiz, argv) {
  const r = spawnSync('git', ['-C', raiz, 'ls-files', '-z', ...argv], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0) throw new Saida(1, `git ls-files falhou: ${r.stderr || r.error?.message}`);
  return [...new Set(r.stdout.split('\0').filter(Boolean))];
}

/** Copia para `destino` os arquivos listados que podem entrar no container; devolve o que entrou e o que ficou de fora. */
export function montarPalco(raiz, arquivos, destino) {
  const ehSegredo = lerPadroesDeSegredo();
  const dentro = [];
  const fora = [];
  for (const arquivo of arquivos) {
    if (ehSegredo(arquivo)) {
      fora.push(arquivo);
      continue;
    }
    let estado;
    try {
      estado = lstatSync(join(raiz, arquivo));
    } catch (e) {
      if (e.code === 'ENOENT') continue; // listado no índice e apagado no disco
      throw e;
    }
    if (!estado.isFile()) {
      fora.push(arquivo); // link simbólico pode apontar para um segredo
      continue;
    }
    mkdirSync(dirname(join(destino, arquivo)), { recursive: true });
    copyFileSync(join(raiz, arquivo), join(destino, arquivo));
    dentro.push(arquivo);
  }
  return { dentro, fora };
}

/** Os manifestos que o npm precisa para resolver e instalar: nada de código nem de configuração local. */
export const MANIFESTOS = ['package.json', 'package-lock.json', '.nvmrc', '*/package.json', 'server/prisma'];

export const montagem = (origem, alvo, soLeitura) => `type=bind,source=${origem},target=${alvo}${soLeitura ? ',readonly' : ''}`;

export async function rodarComoScript(meta, executar) {
  if (!process.argv[1] || meta.url !== pathToFileURL(realpathSync(process.argv[1])).href) return;
  try {
    process.exitCode = await executar(process.argv.slice(2), (l) => console.log(l));
  } catch (e) {
    console.error(`RECUSA ${e.message}`);
    process.exitCode = e instanceof Saida ? e.codigo : 1;
  }
}
