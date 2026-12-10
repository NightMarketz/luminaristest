// Teste adversarial isolado (BRIEF HARNESS fase D, item 7; D2, opção b): roda arquivos de `__adversarial__/` num
// container descartável SEM rede (`--network none`).
//
// Duas etapas: uma imagem de dependências, montada com rede só a partir dos manifestos (`npm ci`) e reaproveitada
// enquanto eles não mudam; e a rodada, sem rede, que recebe só para leitura um palco com os arquivos versionados (no
// estado da árvore de trabalho) e os alvos do teste, sem os de segredo. Arquivo novo que o alvo importa precisa de
// `git add` antes. O teste roda sobre uma cópia, e o ambiente que ele enxerga é o sintético.
//
//   node harness/sandbox/red-team.mjs <arquivo em __adversarial__>... [--raiz <dir>]
//
// Saídas: 0 os testes passaram; o exit do container quando falham; 1 Docker indisponível ou falha; 2 uso errado.
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { projetoDoServer } from '../gates/teste-novo-3x.mjs';
import { MANIFESTOS, Saida, docker, exigirDocker, lerRepo, listarDoGit, montagem, montarPalco, naVagaPesada, rodarComoScript } from './comum.mjs';

const USO = 'uso: node harness/sandbox/red-team.mjs <arquivo em __adversarial__>... [--raiz <dir>]';

/** O comando de teste de cada workspace, com os arquivos relativos a ele. */
export function comandoDeTeste(workspace, arquivos) {
  if (workspace === 'harness') return ['node', '--import', 'tsx', '--test', ...arquivos];
  if (workspace === 'my-app') return ['npx', 'vitest', 'run', ...arquivos];
  if (workspace === 'server') {
    // o `testMatch` do jest do server só acha teste dentro de `__tests__/`
    if (arquivos.some((a) => !/(^|\/)__tests__\/.*\.(test|spec)\.ts$/.test(a))) {
      throw new Saida(2, 'no server o teste fica em __adversarial__/__tests__/<nome>.test.ts: fora de __tests__/ o jest não o acha');
    }
    const [projeto, ...outros] = new Set(arquivos.map(projetoDoServer));
    if (outros.length > 0) throw new Saida(2, 'no server, rode unidade, integração e aceite em chamadas separadas');
    // os caminhos vêm antes de `--selectProjects`: depois dela o jest os lê como nome de projeto e roda tudo
    return ['npx', 'jest', ...arquivos, '--selectProjects', projeto, ...(projeto === 'unit' ? [] : ['--runInBand'])];
  }
  throw new Saida(2, `sem comando de teste para o workspace ${workspace}`);
}

/** Valida os alvos: todos em `__adversarial__/` e no mesmo workspace. */
export function lerAlvos(caminhos, workspaces) {
  if (caminhos.length === 0) throw new Saida(2, USO);
  const alvos = caminhos.map((c) => posix.normalize(c.replace(/\\/g, '/')));
  for (const alvo of alvos) {
    const partes = alvo.split('/');
    if (posix.isAbsolute(alvo) || /^[A-Za-z]:/.test(alvo) || partes.includes('..') || alvo.startsWith('-')) {
      throw new Saida(2, `${alvo}: dê o caminho relativo à raiz do repositório`);
    }
    if (!partes.slice(0, -1).includes('__adversarial__')) throw new Saida(2, `${alvo}: não está numa pasta __adversarial__`);
    if (!workspaces.includes(partes[0])) throw new Saida(2, `${alvo}: não está num workspace (${workspaces.join(', ')})`);
  }
  const usados = new Set(alvos.map((a) => a.split('/')[0]));
  if (usados.size > 1) throw new Saida(2, `um workspace por chamada (vieram: ${[...usados].join(', ')})`);
  const [workspace] = usados;
  return { workspace, alvos, relativos: alvos.map((a) => a.slice(workspace.length + 1)) };
}

/**
 * O que pode ir para o palco: o versionado e os alvos do teste. Arquivo solto, mesmo não ignorado, fica no host: a lista
 * `segredo` não prevê todo nome que um segredo pode ter.
 */
export function arquivosDoPalco(raiz, alvos) {
  const soltos = alvos.map((a) => `:(literal)${a}`);
  return [...new Set([...listarDoGit(raiz, ['--cached']),
    ...listarDoGit(raiz, ['--others', '--exclude-standard', '--', ...soltos])])];
}

function receita(repo, workspace) {
  return [
    `FROM ${repo.imagem}`,
    'ENV PUPPETEER_SKIP_DOWNLOAD=1',
    'WORKDIR /app',
    'COPY . .',
    ...(repo.npm ? [`RUN npm install -g --no-audit --no-fund npm@${repo.npm}`] : []),
    `RUN npm ci --no-audit --no-fund --workspace ${workspace} --include-workspace-root`,
    '',
  ].join('\n');
}

/** A etiqueta muda quando muda a receita ou qualquer manifesto. */
function etiqueta(contexto, arquivos, texto, workspace) {
  const resumo = createHash('sha256').update(texto);
  for (const arquivo of [...arquivos].sort()) resumo.update(`\0${arquivo}\0`).update(readFileSync(join(contexto, arquivo)));
  return `luminaris-redteam:${workspace}-${resumo.digest('hex').slice(0, 12)}`;
}

const NO_CONTAINER = [
  'set -e',
  'cp -r /entrada/. /app/',
  'node /app/harness/env/gerar-sintetico.mjs --raiz /app',
  'cd "/app/$WORKSPACE"',
  'exec "$@"',
].join('\n');

export async function executar(argv, escrever) {
  const caminhos = [];
  let raizDada;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--raiz' && argv[i + 1] && !argv[i + 1].startsWith('--')) raizDada = argv[++i];
    else if (argv[i].startsWith('--')) throw new Saida(2, USO);
    else caminhos.push(argv[i]);
  }
  const raiz = resolve(raizDada ?? fileURLToPath(new URL('../..', import.meta.url)));
  const repo = lerRepo(raiz);
  const { workspace, alvos, relativos } = lerAlvos(caminhos, repo.workspaces);
  const comando = comandoDeTeste(workspace, relativos);
  exigirDocker();

  const temp = mkdtempSync(join(tmpdir(), 'harness-redteam-'));
  try {
    const contexto = join(temp, 'imagem');
    const palco = join(temp, 'palco');
    mkdirSync(contexto);
    mkdirSync(palco);
    const arvore = montarPalco(raiz, arquivosDoPalco(raiz, alvos), palco);
    const faltando = alvos.filter((a) => !arvore.dentro.includes(a));
    if (faltando.length > 0) throw new Saida(1, `o git não lista: ${faltando.join(', ')} (inexistente ou ignorado)`);
    escrever(`palco: ${arvore.dentro.length} arquivo(s) (versionados e alvos); de fora por segredo ou link: ${arvore.fora.length}`);

    const manifestos = montarPalco(raiz, listarDoGit(raiz, ['--', ...MANIFESTOS]), contexto);
    const texto = receita(repo, workspace);
    const imagem = etiqueta(contexto, manifestos.dentro, texto, workspace);
    writeFileSync(join(temp, 'Dockerfile'), texto);

    return await naVagaPesada('harness: red-team', () => {
      if (spawnSync('docker', ['image', 'inspect', imagem], { stdio: 'ignore' }).status !== 0) {
        escrever(`montando a imagem de dependências ${imagem} (com rede)`);
        if (docker(['build', '--tag', imagem, '--file', join(temp, 'Dockerfile'), contexto]) !== 0) {
          throw new Saida(1, 'a imagem de dependências não montou');
        }
      }
      const codigo = docker([
        'run', '--rm', '--network', 'none',
        '--mount', montagem(palco, '/entrada', true),
        '-e', `WORKSPACE=${workspace}`,
        imagem, 'sh', '-c', NO_CONTAINER, 'sh', ...comando,
      ]);
      escrever(codigo === 0 ? 'red-team: testes passaram' : `red-team: container saiu com ${codigo}`);
      return codigo;
    });
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

await rodarComoScript(import.meta, executar);
