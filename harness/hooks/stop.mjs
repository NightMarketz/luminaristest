// Hook Stop/SubagentStop (BRIEF HARNESS fase E-1, item 1; E1/E3 "Local"). Roda sobre o diff da sessão:
//   tsc do pacote tocado (harness, server, my-app) · escopo (gate da D, só com envelope) · anti-burla · formatação
//   (prettier do server, nos arquivos do server tocados, com ratchet) · segredos (caminho de segredo no diff; gitleaks só
//   se o binário estiver no PATH).
// Falhou: sai 2 com a lista (o Claude Code devolve o stderr à sessão, que continua). Com `stop_hook_active` a sessão já
// está continuando por causa deste hook: se ainda falha, é a 2ª falha seguida, e o hook grava `LOOP_DETECTED` no Output
// Envelope (`.harness/saida/<attempt>.json`, só com envelope) e sai 0, para não entrar em laço.
//
// Diff da sessão = árvore de trabalho e não rastreados contra o merge-base de HEAD com a base do PR (L-20261204-013311-0815:
// o `base_sha` do envelope avança na retomada). A base é achada só com refs locais, sem rede: `LUMINARIS_STOP_BASE`, ou,
// entre `origin/main` e `origin/integration/*` (menos `origin/<branch>`, que anda a cada push), a de merge-base
// mais perto de HEAD (menos commits em `mb..HEAD`); empate vai à integração (mais específica que a main), depois ao nome.
// Sem candidata, o hook avisa e sai 0: sem base não há diff a conferir.
//
// Não instala nada e não usa rede. Usa só `node:`, `git` e os binários locais (typescript, prettier, gitleaks).
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { avaliarAntiBurla, paresDoRepo } from '../gates/anti-burla.mjs';
import { avaliarEscopo } from '../gates/escopo.mjs';
import { globToRegex } from '../../scripts/paralelo.mjs';
import { lerEnvelope, lerPaths } from './pre-tool-use.mjs';

const rodarPadrao = (cmd, args, opcoes = {}) => spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, ...opcoes });

const git = (repo, args, rodar = rodarPadrao) => {
  const r = rodar('git', ['-C', repo, ...args]);
  return r.status === 0 ? r.stdout.trim() : null;
};

/** A base do diff da sessão: `{base, ref}` ou `null`. */
export function escolherBase(repo, env = process.env) {
  const fixa = env.LUMINARIS_STOP_BASE;
  if (fixa) {
    const mb = git(repo, ['merge-base', 'HEAD', fixa]);
    return mb ? { base: mb, ref: fixa } : null;
  }
  const branch = git(repo, ['rev-parse', '--abbrev-ref', 'HEAD']);
  // o remoto da própria branch anda a cada push; o upstream pode ser a base do PR (branch criada com --track) e fica
  const fora = new Set([branch && `origin/${branch}`].filter(Boolean));
  const refs = (git(repo, ['for-each-ref', '--format=%(refname:short)', 'refs/remotes/origin/main', 'refs/remotes/origin/integration/']) ?? '')
    .split('\n').filter((r) => r && !fora.has(r));
  let melhor = null;
  for (const ref of refs) {
    const mb = git(repo, ['merge-base', 'HEAD', ref]);
    if (!mb) continue;
    const distancia = Number(git(repo, ['rev-list', '--count', `${mb}..HEAD`]));
    const integracao = ref !== 'origin/main';
    if (!melhor || distancia < melhor.distancia
      || (distancia === melhor.distancia && (integracao && !melhor.integracao || (integracao === melhor.integracao && ref < melhor.ref)))) {
      melhor = { base: mb, ref, distancia, integracao };
    }
  }
  return melhor && { base: melhor.base, ref: melhor.ref };
}

const PACOTES = ['harness', 'server', 'my-app'];
const DE_TIPO = /\.(?:[cm]?[jt]sx?|json)$/i;
const FORMATAVEL = /\.(?:[cm]?[jt]sx?|json|md|ya?ml)$/i;
const linhas = (texto, n = 20) => (texto ?? '').split(/\r?\n/).filter(Boolean).slice(0, n).map((l) => `    ${l}`).join('\n');

/** O binário do pacote na própria worktree (`<pacote>/node_modules` ou o da raiz), nunca o de uma pasta acima dela. */
function binDe(raiz, pacote, modulo, caminho) {
  for (const base of [join(raiz, pacote, 'node_modules'), join(raiz, 'node_modules')]) {
    const bin = join(base, modulo, caminho);
    if (existsSync(bin)) return bin;
  }
  return null;
}

/**
 * Formatação com ratchet (D-2026-12-02-LINHA-DETERMINISTICA E3; L-20261205-164736-8695): reprova arquivo novo fora do
 * prettier e arquivo que passava na base e deixou de passar; o que já reprovava na base não precisa ser reformatado.
 * O fim de linha não conta: com `core.autocrlf=true` o checkout sai em CRLF e o git grava LF. A 1ª passada usa
 * `--end-of-line auto`; só o que ela lista é conferido um a um, com o texto em LF, atual e da base (`git show`).
 * Renomeado com `git mv` é comparado com o nome antigo. Limites: um legado pode piorar; renomeado sem `git add` conta
 * como novo.
 */
function avaliarFormatacao({ raiz, base, prettier, arquivos, rodar }) {
  const cwd = join(raiz, 'server');
  const doPacote = arquivos.map((a) => a.slice('server/'.length));
  const r = rodar(process.execPath, [prettier, '--list-different', '--ignore-unknown', '--end-of-line', 'auto', ...doPacote], { cwd });
  if (r.status === 0) return [];
  const listados = (r.stdout ?? '').split(/\r?\n/).filter(Boolean).map((l) => l.replace(/\\/g, '/'));
  // saída 1 é a lista dos fora do prettier; outra saída (sintaxe, configuração) ou linha estranha reprova com o texto dele
  if (r.status !== 1 || !listados.length || !listados.every((l) => doPacote.includes(l))) {
    return [`prettier --list-different em server/ saiu ${r.status}:\n${linhas(r.stderr || r.stdout)}`];
  }
  // `erro`: o prettier não rodou ou saiu com erro; não é reprova do conteúdo e não pode virar "já reprovava na base"
  const conferir = (arquivo, texto) => {
    const lf = texto.replace(/\r\n/g, '\n');
    const f = rodar(process.execPath, [prettier, '--ignore-unknown', '--stdin-filepath', arquivo], { cwd, input: lf });
    if (f.status === 0) return { passa: f.stdout === lf, erro: null };
    return { passa: false, erro: `saiu ${f.status}:\n${linhas(f.error?.message || f.stderr || f.stdout)}` };
  };
  // `-z`: status, nome antigo e nome novo de cada renomeado
  const campos = (rodar('git', ['-C', raiz, 'diff', '--name-status', '-z', '--find-renames', '--diff-filter=R', base, '--']).stdout ?? '').split('\0');
  const antigos = new Map();
  for (let i = 0; i + 2 < campos.length; i += 3) antigos.set(campos[i + 2], campos[i + 1]);
  const falhas = [];
  for (const arquivo of listados) {
    const noRepo = `server/${arquivo}`;
    const naBase = rodar('git', ['-C', raiz, 'show', `${base}:${antigos.get(noRepo) ?? noRepo}`]);
    const novo = naBase.status !== 0;
    const antes = novo ? null : conferir(arquivo, naBase.stdout);
    if (antes && !antes.erro && !antes.passa) continue;
    const agora = conferir(arquivo, readFileSync(join(cwd, arquivo), 'utf8'));
    const erro = antes?.erro ?? agora.erro;
    if (erro) { falhas.push(`${noRepo}: prettier no texto ${antes?.erro ? 'da base' : 'atual'} ${erro}`); continue; }
    if (agora.passa) continue;
    const motivo = novo ? 'arquivo novo fora do prettier' : 'passava no prettier na base e deixou de passar';
    falhas.push(`server/${arquivo}: ${motivo} (corrija com cd server && npx prettier --write --end-of-line auto ${arquivo})`);
  }
  return falhas;
}

/**
 * Os gates. `arquivos`: caminhos relativos do diff da sessão. Devolve `[{nome, exit, falhas}]`, um por gate rodado.
 * `rodar` é o spawn (troca nos testes).
 */
export function rodarGates({ raiz, base, arquivos, envelope, paths, rodar = rodarPadrao }) {
  const gates = [];
  const existe = arquivos.filter((a) => existsSync(join(raiz, a)));
  const gate = (nome, falhas) => gates.push({ nome, exit: falhas.length ? 1 : 0, falhas });

  for (const pacote of PACOTES) {
    if (!existe.some((a) => a.startsWith(`${pacote}/`) && DE_TIPO.test(a))) continue;
    const tsc = binDe(raiz, pacote, 'typescript', 'bin/tsc');
    if (!tsc) { gate(`tsc ${pacote}`, [`typescript não encontrado para ${pacote}/: rode node scripts/worktree-deps.mjs`]); continue; }
    const r = rodar(process.execPath, [tsc, '--noEmit', '-p', '.'], { cwd: join(raiz, pacote) });
    gate(`tsc ${pacote}`, r.status === 0 ? [] : [`npx tsc --noEmit em ${pacote}/ saiu ${r.status}:\n${linhas(r.stdout || r.stderr)}`]);
  }

  if (envelope?.invalido) gate('escopo', [`.harness/entrada.json ilegível (${envelope.invalido})`]);
  else if (envelope && arquivos.length) gate('escopo', avaliarEscopo(arquivos, envelope));

  gate('anti-burla', avaliarAntiBurla(paresDoRepo(raiz, base, arquivos.filter((a) => /\.[cm]?[jt]sx?$/i.test(a)))));

  const doServer = existe.filter((a) => a.startsWith('server/') && FORMATAVEL.test(a));
  if (doServer.length) {
    const prettier = binDe(raiz, 'server', 'prettier', 'bin/prettier.cjs');
    if (!prettier) gate('formatação', ['prettier não encontrado para server/: rode node scripts/worktree-deps.mjs']);
    else {
      gate('formatação', avaliarFormatacao({ raiz, base, prettier, arquivos: doServer, rodar }));
    }
  }

  const semCaixa = (g) => new RegExp(globToRegex(g).source, 'i');
  const segredo = paths.segredo.map(semCaixa);
  const liberado = paths.segredo_liberado.map(semCaixa);
  const segredos = arquivos.filter((a) => segredo.some((r) => r.test(a)) && !liberado.some((r) => r.test(a)))
    .map((a) => `${a} é caminho de segredo (D1) e está no diff`);
  if (rodar('gitleaks', ['version']).status === 0) {
    const r = rodar('gitleaks', ['detect', '--no-banner', '--redact', '--source', raiz, `--log-opts=${base}..HEAD`]);
    if (r.status !== 0) segredos.push(`gitleaks saiu ${r.status} nos commits desde ${base.slice(0, 9)}:\n${linhas(r.stdout || r.stderr)}`);
  }
  gate('segredos', segredos);
  return gates;
}

/** Grava (ou marca) o Output Envelope da tentativa com `LOOP_DETECTED`. Devolve o caminho ou o motivo de não gravar. */
export function gravarLaco({ raiz, envelope, branch, head, arquivos, gates }) {
  if (!envelope || envelope.invalido) return { motivo: 'sem envelope válido: nada gravado' };
  const { attempt, task_id: taskId, role } = envelope;
  if (!Number.isInteger(attempt) || attempt < 1 || typeof taskId !== 'string') return { motivo: 'envelope sem attempt ou task_id: nada gravado' };
  const caminho = join(raiz, '.harness', 'saida', `${attempt}.json`);
  let saida = null;
  try {
    saida = JSON.parse(readFileSync(caminho, 'utf8'));
  } catch {
    saida = null;
  }
  if (saida && typeof saida === 'object' && !Array.isArray(saida)) {
    saida.codigo_declarado = 'LOOP_DETECTED';
  } else {
    const falhas = gates.filter((g) => g.exit !== 0).flatMap((g) => g.falhas.map((f) => `${g.nome}: ${f}`)).join('\n');
    saida = {
      versao: 1, task_id: taskId, attempt, papel: role, codigo_declarado: 'LOOP_DETECTED', branch: branch ?? '',
      ...(/^[0-9a-f]{40}$/.test(head ?? '') ? { head_sha: head } : {}),
      arquivos_tocados: arquivos, gates_locais: gates.map(({ nome, exit }) => ({ nome, exit })), lacunas_registradas: [],
      resumo: `Hook Stop: 2ª falha seguida dos gates locais.\n${falhas}`.slice(0, 2000),
    };
  }
  mkdirSync(dirname(caminho), { recursive: true });
  writeFileSync(caminho, `${JSON.stringify(saida, null, 2)}\n`);
  return { caminho };
}

/** `{codigo, texto}`: 0 segue, 2 devolve à sessão. */
export function decidirStop(evento, { raiz, env = process.env, rodar = rodarPadrao, paths = lerPaths() } = {}) {
  const escolha = escolherBase(raiz, env);
  if (!escolha) return { codigo: 0, texto: 'harness stop: sem origin/main nem origin/integration/* locais; gates locais não rodados' };
  const diff = rodar('git', ['-C', raiz, 'diff', '--name-only', '--no-renames', '-z', escolha.base, '--']);
  const novos = rodar('git', ['-C', raiz, 'ls-files', '--others', '--exclude-standard', '-z']);
  if (diff.status !== 0 || novos.status !== 0) return { codigo: 2, texto: `harness stop: git diff contra ${escolha.ref} falhou` };
  const arquivos = [...new Set([...diff.stdout.split('\0'), ...novos.stdout.split('\0')].filter(Boolean))];
  if (!arquivos.length) return { codigo: 0, texto: '' };
  const envelope = lerEnvelope(raiz);
  const gates = rodarGates({ raiz, base: escolha.base, arquivos, envelope, paths, rodar });
  const falhas = gates.filter((g) => g.exit !== 0);
  if (!falhas.length) return { codigo: 0, texto: '' };
  const lista = falhas.flatMap((g) => g.falhas.map((f) => `- ${g.nome}: ${f}`)).join('\n');
  const cabeca = `gates locais do harness falharam (diff contra ${escolha.ref}, merge-base ${escolha.base.slice(0, 9)}):\n${lista}`;
  if (evento?.stop_hook_active !== true) return { codigo: 2, texto: `${cabeca}\nCorrija e termine de novo.` };
  const g = gravarLaco({
    raiz, envelope, gates, arquivos,
    branch: git(raiz, ['rev-parse', '--abbrev-ref', 'HEAD'], rodar), head: git(raiz, ['rev-parse', 'HEAD'], rodar),
  });
  return { codigo: 0, texto: `${cabeca}\n2ª falha seguida: LOOP_DETECTED (${g.caminho ?? g.motivo}).` };
}

function raizDe(cwd) {
  if (process.env.CLAUDE_PROJECT_DIR) return resolve(process.env.CLAUDE_PROJECT_DIR);
  return git(cwd, ['rev-parse', '--show-toplevel']) ?? resolve(cwd);
}

async function principal() {
  let texto = '';
  for await (const parte of process.stdin) texto += parte;
  const evento = texto.trim() ? JSON.parse(texto) : {};
  try {
    return decidirStop(evento, { raiz: raizDe(evento.cwd ?? process.cwd()) });
  } catch (erro) {
    // falha do próprio hook: devolve à sessão uma vez; na 2ª seguida, deixa terminar
    return { codigo: evento.stop_hook_active === true ? 0 : 2, texto: `harness stop: o hook falhou (${erro?.message ?? erro})` };
  }
}

function chamadoDireto() {
  if (!process.argv[1]) return false;
  const mesmo = (p) => realpathSync.native(p).toLowerCase();
  try { return mesmo(process.argv[1]) === mesmo(fileURLToPath(import.meta.url)); } catch { return false; }
}

if (chamadoDireto()) {
  principal().then(
    ({ codigo, texto }) => { if (texto) process.stderr.write(`${texto}\n`); process.exitCode = codigo; },
    (erro) => { process.stderr.write(`harness stop: o hook falhou (${erro?.message ?? erro})\n`); process.exitCode = 2; },
  );
}
