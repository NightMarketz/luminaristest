// Gate de escopo (BRIEF HARNESS fase D, item 3; D1 item 3): o diff de `base...HEAD` cabe em `allowed_paths` e não toca
// `forbidden_paths`. Roda no `STATIC_GATES` do motor (`engine/escopo.ts`) e no CI.
//
//   node harness/gates/escopo.mjs --envelope <arq.json> [--head <ref>] [--repo <dir>]
//   node harness/gates/escopo.mjs --pr --base <sha> --repo-base <dir> [--head <ref>] [--repo <dir>]
//
// No modo `--pr` o corpo do PR vem da variável `PR_BODY` (dado não confiável: nunca passa por shell) e o envelope é
// remontado pela CLI do motor na árvore da base (`--repo-base`), para o PR não alargar o próprio escopo.
// Saídas: 0 dentro do escopo (ou PR fora do motor), 1 infra, 2 uso errado, 3 recusa.
import { spawnSync } from 'node:child_process';
import { readFileSync, realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { globToRegex } from '../../scripts/paralelo.mjs';

const { segredo: SEGREDO, segredo_liberado: LIBERADO } = JSON.parse(readFileSync(new URL('../paths.json', import.meta.url), 'utf8'));

// sem caixa na proibição: no Windows `Server/.ENV` é o mesmo arquivo
const semCaixa = (g) => new RegExp(globToRegex(g).source, 'i');

/** Uma linha por violação; lista vazia = dentro do escopo. */
export function avaliarEscopo(arquivos, { allowed_paths: permitidos, forbidden_paths: proibidos }) {
  if (arquivos.length === 0) return ['o diff veio vazio ou não se lê'];
  const permite = permitidos.map((g) => globToRegex(g));
  const proibe = proibidos.map((g) => ({ g, r: semCaixa(g) }));
  const exemplo = LIBERADO.map(semCaixa);
  return arquivos.flatMap((arquivo) => {
    // o `.env.example` casa `**/.env*`: a liberação vale só contra os globs de segredo, não contra o `proibido` do papel
    const liberado = exemplo.some((r) => r.test(arquivo));
    if (proibe.some(({ g, r }) => r.test(arquivo) && !(liberado && SEGREDO.includes(g)))) return [`${arquivo} está em forbidden_paths`];
    return permite.some((r) => r.test(arquivo)) ? [] : [`${arquivo} está fora de allowed_paths`];
  });
}

const ID = /^(L-\d{8}-\d{6}-[0-9a-f]{4}|[A-Z][A-Z0-9-]*)$/;

const caminhoRelativo = (c) => /^[^\s\\-][^\s\\]*$/.test(c) && !c.startsWith('/') && !/^[A-Za-z]:/.test(c)
  && !c.split('/').includes('..');

/**
 * As linhas `task_id: X` e `spec_id: Y` do corpo do PR. Sem nenhuma, o PR está fora do motor (fases do próprio
 * programa, BRIEF §4.10). Linha que começa a declarar e não está nessa forma é erro, não ausência.
 */
export function lerCorpo(corpo) {
  const linhas = corpo.split(/\r\n|\r|\n/);
  const declaradas = (nome) => linhas.filter((l) => new RegExp(`^\\s*${nome}\\s*:`, 'i').test(l));
  const ids = declaradas('task_id');
  const specs = declaradas('spec_id');
  if (ids.length === 0 && specs.length === 0) return { foraDoMotor: true };
  if (ids.length !== 1 || specs.length !== 1) return { erro: 'o corpo precisa de exatamente uma linha task_id: e uma spec_id:' };
  const valor = (linha, nome) => new RegExp(`^${nome}:[ \\t]*(\\S+)[ \\t]*$`).exec(linha)?.[1];
  const taskId = valor(ids[0], 'task_id');
  const specId = valor(specs[0], 'spec_id');
  if (!taskId || !ID.test(taskId)) return { erro: 'task_id inválido no corpo do PR' };
  if (!specId || !caminhoRelativo(specId)) return { erro: 'spec_id inválido no corpo do PR (caminho relativo, sem espaço nem ..)' };
  return { taskId, specId };
}

const USO = 'uso: escopo.mjs (--envelope <arq> | --pr --base <sha> --repo-base <dir>) [--head <ref>] [--repo <dir>]';

class Saida extends Error {
  constructor(codigo, mensagem) {
    super(mensagem);
    this.codigo = codigo;
  }
}

function lerArgs(argv) {
  const lidos = {};
  for (let i = 0; i < argv.length; i++) {
    const nome = argv[i].startsWith('--') ? argv[i].slice(2) : '';
    if (!['pr', 'envelope', 'base', 'repo-base', 'head', 'repo'].includes(nome) || nome in lidos) throw new Saida(2, USO);
    if (nome === 'pr') lidos.pr = true;
    else if (argv[i + 1] === undefined || argv[i + 1].startsWith('-')) throw new Saida(2, USO);
    else lidos[nome] = argv[++i];
  }
  const doPr = lidos.pr && lidos.base && lidos['repo-base'] && !lidos.envelope;
  const doArquivo = lidos.envelope && !lidos.pr && !lidos.base && !lidos['repo-base'];
  if (!doPr && !doArquivo) throw new Saida(2, USO);
  return lidos;
}

function arquivosDoIntervalo(repo, base, head) {
  const r = spawnSync('git', ['-C', repo, 'diff', '--name-only', '--no-renames', '-z', `${base}...${head}`, '--'], {
    encoding: 'utf8', maxBuffer: 64 * 1024 * 1024,
  });
  if (r.status !== 0) throw new Saida(1, `git diff ${base}...${head} saiu com ${r.status}: ${(r.stderr ?? '').split('\n')[0]}`);
  return r.stdout.split('\0').filter(Boolean);
}

function remontar(repoBase, { taskId, specId }, base) {
  const cli = fileURLToPath(new URL('../cli.ts', import.meta.url));
  const r = spawnSync(process.execPath, ['--import', import.meta.resolve('tsx'), cli, 'envelope', taskId, '--spec', specId, '--base', base], {
    cwd: repoBase, encoding: 'utf8',
  });
  if (r.status !== 0) throw new Saida(r.status === 3 ? 3 : 1, `não remontei o envelope: ${(r.stderr ?? '').trim()}`);
  return JSON.parse(r.stdout);
}

export function executar(argv, env, escrever) {
  const args = lerArgs(argv);
  const repo = resolve(args.repo ?? '.');
  let envelope;
  if (args.pr) {
    const corpo = lerCorpo(env.PR_BODY ?? '');
    if (corpo.foraDoMotor) {
      escrever('escopo: PR fora do motor (o corpo não leva task_id nem spec_id); nada comparado');
      return 0;
    }
    if (corpo.erro) throw new Saida(3, corpo.erro);
    envelope = remontar(resolve(args['repo-base']), corpo, args.base);
  } else {
    try {
      envelope = JSON.parse(readFileSync(resolve(args.envelope), 'utf8'));
    } catch (e) {
      throw new Saida(1, `não li o envelope ${args.envelope}: ${e.message}`);
    }
  }
  const lista = (x) => Array.isArray(x) && x.every((s) => typeof s === 'string' && s);
  if (!lista(envelope?.allowed_paths) || !lista(envelope.forbidden_paths) || !/^[0-9a-f]{40}$/.test(envelope.base_sha ?? '')) {
    throw new Saida(1, 'envelope sem allowed_paths, forbidden_paths ou base_sha');
  }
  const arquivos = arquivosDoIntervalo(repo, envelope.base_sha, args.head ?? 'HEAD');
  const fora = avaliarEscopo(arquivos, envelope);
  if (fora.length > 0) throw new Saida(3, `fora do escopo (${fora.length}):\n  ${fora.join('\n  ')}`);
  escrever(`escopo: ${arquivos.length} arquivo(s) dentro do escopo de ${envelope.task_id ?? 'envelope'}`);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  try {
    process.exitCode = executar(process.argv.slice(2), process.env, (l) => console.log(l));
  } catch (e) {
    console.error(`RECUSA ${e.message}`);
    process.exitCode = e instanceof Saida ? e.codigo : 1;
  }
}
