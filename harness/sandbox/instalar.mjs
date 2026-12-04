// Instalação isolada (BRIEF HARNESS fase D, item 7; D2, opção b): `npm install <pacote>` num container descartável do
// Node do projeto. O container vê o palco dos manifestos só para leitura; de volta vêm o lockfile e o `package.json`
// alterado. Os scripts de instalação ficam desligados: nenhum código do pacote roda antes de a saída ser copiada.
//
//   node harness/sandbox/instalar.mjs <pacote>... [--workspace <w>] [--raiz <dir>] [--saida <dir>]
//
// Saídas: 0 instalou, 1 Docker indisponível ou falha, 2 uso errado.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MANIFESTOS, Saida, docker, exigirDocker, lerRepo, listarDoGit, montagem, montarPalco, naVagaPesada, rodarComoScript } from './comum.mjs';

const USO = 'uso: node harness/sandbox/instalar.mjs <pacote>... [--workspace <w>] [--raiz <dir>] [--saida <dir>]';

// Só nome do registro, com versão ou etiqueta opcional: opção do npm, caminho, URL e repositório git ficam de fora.
const PACOTE = /^(@[a-z0-9~][a-z0-9._~-]*\/)?[a-z0-9~][a-z0-9._~-]*(@[A-Za-z0-9.^~<>=*|+_-]+)?$/;
export const ehPacoteDoRegistro = (texto) => PACOTE.test(texto);

const NO_CONTAINER = [
  'set -e',
  'mkdir /tmp/work',
  'cp -r /entrada/. /tmp/work/',
  'cd /tmp/work',
  'if [ -n "$NPM_VERSAO" ]; then npm install -g --no-audit --no-fund "npm@$NPM_VERSAO"; fi',
  'npm install --ignore-scripts --no-audit --no-fund "$@"',
  'cp package-lock.json /saida/package-lock.json',
  'cp "$ALVO" /saida/package.json',
].join('\n');

function lerArgumentos(argv) {
  const pacotes = [];
  const opcoes = {};
  for (let i = 0; i < argv.length; i++) {
    const nome = /^--(workspace|raiz|saida)$/.exec(argv[i])?.[1];
    if (nome) {
      if (!argv[i + 1] || argv[i + 1].startsWith('--')) throw new Saida(2, USO);
      opcoes[nome] = argv[++i];
    } else if (ehPacoteDoRegistro(argv[i])) pacotes.push(argv[i]);
    else throw new Saida(2, `${USO}\nnão é nome de pacote do registro: ${argv[i]}`);
  }
  if (pacotes.length === 0) throw new Saida(2, USO);
  return { pacotes, ...opcoes };
}

export async function executar(argv, escrever) {
  const args = lerArgumentos(argv);
  const raiz = resolve(args.raiz ?? fileURLToPath(new URL('../..', import.meta.url)));
  const repo = lerRepo(raiz);
  if (args.workspace && !repo.workspaces.includes(args.workspace)) {
    throw new Saida(2, `workspace desconhecido: ${args.workspace} (há: ${repo.workspaces.join(', ')})`);
  }
  exigirDocker();

  const alvo = args.workspace ? `${args.workspace}/package.json` : 'package.json';
  const temp = mkdtempSync(join(tmpdir(), 'harness-instalar-'));
  try {
    const entrada = join(temp, 'entrada');
    const saida = join(temp, 'saida');
    mkdirSync(entrada);
    mkdirSync(saida);
    montarPalco(raiz, listarDoGit(raiz, ['--', ...MANIFESTOS]), entrada);
    const comando = [
      'run', '--rm',
      '--mount', montagem(entrada, '/entrada', true),
      '--mount', montagem(saida, '/saida', false),
      '-e', `NPM_VERSAO=${repo.npm}`, '-e', `ALVO=${alvo}`,
      repo.imagem, 'sh', '-c', NO_CONTAINER, 'sh',
      ...(args.workspace ? ['--workspace', args.workspace] : []), ...args.pacotes,
    ];
    const codigo = await naVagaPesada('harness: instalar pacote', () => docker(comando));
    if (codigo !== 0) throw new Saida(1, `npm install falhou no container (exit ${codigo}); nada foi copiado`);

    // lê e confere os dois antes de escrever o primeiro
    const prontos = [['package-lock.json', 'package-lock.json'], ['package.json', alvo]].map(([de, para]) => {
      const texto = readFileSync(join(saida, de), 'utf8');
      JSON.parse(texto);
      return { para, texto };
    });
    const destino = resolve(args.saida ?? raiz);
    for (const { para, texto } of prontos) {
      mkdirSync(dirname(join(destino, para)), { recursive: true });
      writeFileSync(join(destino, para), texto);
      escrever(`copiado: ${join(destino, para)}`);
    }
    return 0;
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

await rodarComoScript(import.meta, executar);
