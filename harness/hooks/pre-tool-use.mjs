// BRIEF HARNESS fase D, item 2 (D1, D3, D5): hook `PreToolUse`. Só módulos `node:`, porque roda em qualquer worktree,
// inclusive antes de instalar dependência. Sai 0 (segue) ou 2 (bloqueia, com o motivo no stderr). Falha interna também
// sai 2. NÃO está ligado: ligar é o colar do dono no fim da fase E-1.
//
// Duas camadas:
//   - valem sempre: caminho de segredo (escrita, `Read`, `Grep` e argumento de shell), comando barrado (D3) e `.harness/entrada.json` (quem grava é o motor);
//   - valem só com o Input Envelope da sessão (`<raiz>/.harness/entrada.json`): `allowed_paths`/`forbidden_paths` na
//     escrita e a allowlist de shell do papel (`harness/paths.json`).
//
// É trava contra engano e atalho, não é sandbox. Não pega: código dentro de interpretador (`node -e`, script `.sh`,
// `npm run x`), o que o `npx` baixa e roda, para qual banco o `prisma migrate dev` aponta, ferramenta MCP que abre
// shell ou escreve arquivo, alias do git, nome curto 8.3 do Windows e API .NET chamada do PowerShell. Isolamento de
// verdade é o container do item 7.
import { lstatSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// ───────────────────────────── caminhos ─────────────────────────────

/** Mesma semântica do `globToRegex` de `scripts/paralelo.mjs` (paridade provada no teste); cópia porque aqui só `node:`. */
export function globParaRegex(glob, flags = '') {
  let re = '';
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === '*' && glob[i + 1] === '*') { re += glob[i + 2] === '/' ? '(?:.*/)?' : '.*'; i += glob[i + 2] === '/' ? 2 : 1; }
    else if (c === '*') re += '[^/]*';
    else if (c === '?') re += '[^/]';
    else re += c.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${re}$`, flags);
}
const casa = (globs, caminho, flags) => globs.some((g) => globParaRegex(g, flags).test(caminho));

const temDrive = (p) => /^[a-zA-Z]:/.test(p);
const absoluto = (p) => /^(?:[a-zA-Z]:|[\\/])/.test(p);

/** Caminho com `/`, absoluto quando há base, sem `..`, e sem o que o Windows ignora no nome (ponto/espaço no fim, `:fluxo`). */
export function normalizar(caminho, base = '') {
  const raizBase = String(base).replace(/\\/g, '/');
  let p = String(caminho).replace(/\\/g, '/').replace(/^\/\/\?\//, '');
  const msys = /^\/([a-zA-Z])(?=\/|$)/.exec(p);
  if (msys && temDrive(raizBase)) p = `${msys[1]}:${p.slice(2) || '/'}`;
  if (!absoluto(p) && raizBase) p = `${raizBase}/${p}`;
  const drive = /^[a-zA-Z]:/.exec(p)?.[0] ?? '';
  const resto = p.slice(drive.length);
  const partes = [];
  for (const bruto of resto.split('/')) {
    if (bruto === '' || bruto === '.') continue;
    if (bruto === '..') { partes.pop(); continue; }
    const seg = bruto.split(':')[0].replace(/[. ]+$/, '');
    if (seg !== '') partes.push(seg);
  }
  return `${drive}${drive || resto.startsWith('/') ? '/' : ''}${partes.join('/')}`;
}

/** Caminho relativo à raiz; `''` é a própria raiz; `null` está fora. */
export function relativo(abs, raiz) {
  const r = normalizar(raiz);
  const dobra = temDrive(r) ? (s) => s.toLowerCase() : (s) => s;
  if (dobra(abs) === dobra(r)) return '';
  return dobra(abs).startsWith(dobra(`${r}/`)) ? abs.slice(r.length + 1) : null;
}

/** Resolve junção e link simbólico do ancestral que existe (as `node_modules` da worktree são junções). */
function real(abs) {
  let atual = abs;
  const cauda = [];
  for (;;) {
    try {
      return normalizar([realpathSync.native(atual.endsWith(':') ? `${atual}/` : atual), ...cauda].join('/'));
    } catch {
      const corte = atual.lastIndexOf('/');
      if (corte <= 0) return abs;
      cauda.unshift(atual.slice(corte + 1));
      atual = atual.slice(0, corte);
    }
  }
}

export function ehSegredo(caminho, paths) {
  return casa(paths.segredo, caminho, 'i') && !casa(paths.segredo_liberado, caminho, 'i');
}

const ehEntrada = (rel) => rel !== null && rel.toLowerCase() === '.harness/entrada.json';

const ENTRADA_E_DO_MOTOR = '.harness/entrada.json é gravado pelo motor (envelope <id> --gravar); a sessão não escreve nele';
// Com o arquivo ilegível a sessão não tem saída própria: só quem a despachou regrava, sem o hook no caminho.
const ilegivel = (motivo, efeito) => `Input Envelope ilegível (${motivo}): ${efeito}. Pare e reporte: quem despachou regrava de fora, `
  + 'com `harness/cli.ts envelope <id> --gravar` nesta worktree';

function decidirEscrita(bruto, ctx) {
  if (typeof bruto !== 'string' || bruto === '') return 'escrita sem caminho: o hook não consegue conferir';
  const abs = normalizar(bruto, ctx.cwd);
  const destino = real(abs);
  if (ehSegredo(abs, ctx.paths) || ehSegredo(destino, ctx.paths)) return `${bruto} é caminho de segredo (D1)`;
  const rels = [relativo(abs, ctx.raiz), relativo(destino, real(normalizar(ctx.raiz)))];
  if (rels.some(ehEntrada)) return ENTRADA_E_DO_MOTOR;
  const envelope = ctx.envelope;
  if (envelope === null) return null;
  if (envelope.invalido) return ilegivel(envelope.invalido, 'nada é escrito');
  if (rels.some((r) => r === null)) return `${bruto} está fora da worktree`;
  const papel = ctx.paths.papeis[envelope.role];
  if (!papel) return `o papel "${envelope.role}" não tem entrada em harness/paths.json: não escreve`;
  const expandir = (globs) => globs.flatMap((g) => (g === '<allowed_paths>' ? envelope.allowed_paths
    : g === '<BRIEF>' ? [envelope.spec_id] : [g]));
  const proibidos = [...envelope.forbidden_paths, ...papel.proibido].filter((g) => !ctx.paths.segredo.includes(g));
  const permitidos = expandir(papel.escrita);
  for (const rel of rels) {
    if (casa(proibidos, rel, 'i')) return `${rel} está em forbidden_paths do papel ${envelope.role}`;
    if (!casa(permitidos, rel)) return `${rel} está fora de allowed_paths do papel ${envelope.role}`;
  }
  return null;
}

// ───────────────────────────── shell ─────────────────────────────

const SHELLS_POSIX = new Set(['bash', 'sh', 'zsh', 'dash', 'ksh']);
const SHELLS_PWSH = new Set(['powershell', 'pwsh']);

/** Índice da aspa que fecha a de `i`; `escape` é o caractere de escape que vale dentro dela. */
function fimDaAspa(t, i, escape) {
  for (let j = i + 1; j < t.length; j++) {
    if (t[j] === escape) j++;
    else if (t[j] === t[i]) return j;
  }
  return -1;
}

/** Fim do corpo de um heredoc aberto em `i` (`<<`), para o parêntese e a aspa de dentro dele não contarem. */
function fimDoHeredoc(t, i) {
  const m = /^<<-?[ \t]*(?:\\|['"])?([A-Za-z_]\w*)['"]?/.exec(t.slice(i));
  if (!m || t[i + 2] === '<') return -1;
  const fim = new RegExp(`\\n\\t*${m[1]}(?=\\r?\\n|\\r?$|\\))`, 'g');
  fim.lastIndex = i + m[0].length;
  return fim.exec(t) ? fim.lastIndex - 1 : -1;
}

/** Índice do `)` que fecha o `(` em `i` (aspas, escape e heredoc respeitados); sem fecho, o fim do texto. */
function fecho(t, i, bash) {
  let n = 0;
  for (let j = i; j < t.length; j++) {
    const c = t[j];
    if (c === (bash ? '\\' : '`')) j++;
    else if (c === "'" || c === '"') {
      const k = fimDaAspa(t, j, c === "'" ? '' : bash ? '\\' : '`');
      if (k < 0) return t.length;
      j = k;
    } else if (bash && c === '<' && t[j + 1] === '<') {
      const k = fimDoHeredoc(t, j);
      j = k < 0 ? j + 1 : k;
    } else if (c === '(') n++;
    else if (c === ')' && --n === 0) return j;
  }
  return t.length;
}

function substituicoes(t, bash) {
  const out = [];
  for (let i = 0; i < t.length; i++) {
    if (t[i] === '$' && t[i + 1] === '(') { const f = fecho(t, i + 1, bash); out.push(t.slice(i + 2, f)); i = f; }
    else if (bash && t[i] === '`') { const f = t.indexOf('`', i + 1); if (f < 0) break; out.push(t.slice(i + 1, f)); i = f; }
  }
  return out;
}

/**
 * Quebra a linha em comandos simples. Item: `{palavras, redirs, chamada}` ou `{abre}`/`{fecha}` (subshell). O miolo de
 * `$(…)`, crase e `<(…)` vira comando próprio. Palavra: `{t, din, aspas}` (`din`: depende de variável ou substituição).
 */
export function analisarShell(texto, dialeto = 'bash') {
  const bash = dialeto === 'bash';
  const pwsh = dialeto === 'pwsh';
  const itens = [];
  let palavras = [];
  let redirs = [];
  let palavra = null;
  let redir = null;
  let chamada = false;
  const heredocs = [];

  const juntar = (s, din = false) => {
    palavra ??= { t: '', din: false, aspas: false };
    palavra.t += s;
    palavra.din ||= din;
  };
  const fecharPalavra = () => {
    if (!palavra) return;
    if (redir) { redirs.push({ ...palavra, op: redir }); redir = null; } else palavras.push(palavra);
    palavra = null;
  };
  const fecharComando = () => {
    fecharPalavra();
    redir = null;
    if (palavras.length || redirs.length) { itens.push({ palavras, redirs, chamada }); chamada = false; }
    palavras = [];
    redirs = [];
  };
  const sub = (miolo) => itens.push({ abre: true }, ...analisarShell(miolo, dialeto), { fecha: true });

  const consumirHeredocs = (i) => {
    for (const h of heredocs.splice(0)) {
      const linhas = [];
      while (i < texto.length) {
        let fim = texto.indexOf('\n', i);
        if (fim < 0) fim = texto.length;
        const linha = texto.slice(i, fim).replace(/\r$/, '');
        i = fim + 1;
        if ((h.tabs ? linha.replace(/^\t+/, '') : linha) === h.delimitador) break;
        linhas.push(linha);
      }
      if (h.shell) sub(linhas.join('\n'));
      else if (!h.literal) substituicoes(linhas.join('\n'), bash).forEach(sub);
    }
    return i;
  };

  let i = 0;
  while (i < texto.length) {
    const c = texto[i];
    const d = texto[i + 1] ?? '';
    if (pwsh && c === '@' && (d === "'" || d === '"') && /^\r?\n/.test(texto.slice(i + 2, i + 4))) {
      const fim = texto.indexOf(`\n${d}@`, i + 2);
      const corpo = texto.slice(i + 2, fim < 0 ? texto.length : fim).replace(/^\r?\n/, '');
      if (d === '"') substituicoes(corpo, false).forEach(sub);
      juntar(corpo);
      palavra.aspas = true;
      i = fim < 0 ? texto.length : fim + 3;
    } else if (c === "'" && dialeto !== 'cmd') {
      let fim = texto.indexOf("'", i + 1);
      let s = '';
      let ini = i + 1;
      while (pwsh && fim >= 0 && texto[fim + 1] === "'") { s += texto.slice(ini, fim + 1); ini = fim + 2; fim = texto.indexOf("'", ini); }
      s += texto.slice(ini, fim < 0 ? texto.length : fim);
      juntar(s);
      palavra.aspas = true;
      i = fim < 0 ? texto.length : fim + 1;
    } else if (c === '"') {
      let j = i + 1;
      let s = '';
      let din = false;
      while (j < texto.length && texto[j] !== '"') {
        const x = texto[j];
        const y = texto[j + 1] ?? '';
        if ((bash && x === '\\' && '"\\$`'.includes(y)) || (pwsh && x === '`')) { s += y; j += 2; }
        else if (bash && x === '\\' && y === '\n') j += 2;
        else if (x === '$' && y === '(') { const f = fecho(texto, j + 1, bash); sub(texto.slice(j + 2, f)); s += texto.slice(j, f + 1); din = true; j = f + 1; }
        else if (bash && x === '`') { let f = texto.indexOf('`', j + 1); if (f < 0) f = texto.length; sub(texto.slice(j + 1, f)); s += texto.slice(j, f + 1); din = true; j = f + 1; }
        else { if ((x === '$' && /[\w{?@*#!]/.test(y)) || (dialeto === 'cmd' && x === '%')) din = true; s += x; j++; }
      }
      juntar(s, din);
      palavra.aspas = true;
      i = j + 1;
    } else if (bash && c === '\\') {
      if (d !== '\n') juntar(d);
      i += 2;
    } else if (pwsh && c === '`') {
      if (d === '\r' && texto[i + 2] === '\n') i += 3;
      else { if (d !== '\n') juntar(d); i += 2; }
    } else if (dialeto === 'cmd' && c === '^') {
      juntar(d);
      i += 2;
    } else if ((c === '$' && d === '(') || (bash && (c === '<' || c === '>') && d === '(')) {
      const f = fecho(texto, i + 1, bash);
      sub(texto.slice(i + 2, f));
      juntar(texto.slice(i, f + 1), true);
      i = f + 1;
    } else if (bash && c === '`') {
      let f = texto.indexOf('`', i + 1);
      if (f < 0) f = texto.length;
      sub(texto.slice(i + 1, f));
      juntar(texto.slice(i, f + 1), true);
      i = f + 1;
    } else if (c === '$' && d === '{') {
      let f = texto.indexOf('}', i + 2);
      if (f < 0) f = texto.length;
      juntar(texto.slice(i, f + 1), true);
      i = f + 1;
    } else if (c === '$' || (dialeto === 'cmd' && c === '%')) {
      juntar(c, c === '%' || /[\w?@*#!:]/.test(d));
      i++;
    } else if (pwsh && c === '<' && d === '#') {
      const f = texto.indexOf('#>', i + 2);
      i = f < 0 ? texto.length : f + 2;
    } else if (c === '#' && !palavra && dialeto !== 'cmd') {
      const f = texto.indexOf('\n', i);
      i = f < 0 ? texto.length : f;
    } else if (c === ' ' || c === '\t' || c === '\r') {
      fecharPalavra();
      i++;
    } else if (c === '\n') {
      fecharComando();
      i = consumirHeredocs(i + 1);
    } else if (c === '<' || c === '>' || (c === '&' && d === '>')) {
      if (palavra && /^(\d+|\*)$/.test(palavra.t)) palavra = null; else fecharPalavra();
      const heredoc = bash && c === '<' && d === '<' && texto[i + 2] !== '<'
        ? /^<<(-?)[ \t]*(\\|['"])?([^\s'"\\;|&<>()]+)['"]?/.exec(texto.slice(i)) : null;
      if (heredoc) {
        const shell = palavras.some((w) => SHELLS_POSIX.has(nomeDe(w.t)) || SHELLS_PWSH.has(nomeDe(w.t)));
        heredocs.push({ tabs: heredoc[1] === '-', literal: Boolean(heredoc[2]), delimitador: heredoc[3], shell });
        if (shell) redirs.push({ t: '', din: false, aspas: false, op: '<<' });
        i += heredoc[0].length;
        continue;
      }
      let j = i + 1;
      while (j < texto.length && '<>|'.includes(texto[j])) j++;
      const op = texto.slice(i, j);
      if (texto[j] === '&') {
        j++;
        if (/[\d-]/.test(texto[j] ?? '')) {
          while (/[\d-]/.test(texto[j] ?? '')) j++;
          i = j;
          continue;
        }
      }
      redir = op;
      i = j;
    } else if (c === ';' || c === '|' || c === '&') {
      fecharComando();
      if (pwsh && c === '&' && d !== '&') chamada = true;
      i += (c === '&' || c === '|') && d === c ? 2 : 1;
    } else if (c === '(' || c === ')') {
      fecharComando();
      itens.push(c === '(' ? { abre: true } : { fecha: true });
      i++;
    } else if ((c === '{' || c === '}') && (pwsh || (!palavra && /^(?:\s|;|$)/.test(d)))) {
      fecharComando();
      i++;
    } else {
      juntar(c);
      i++;
    }
  }
  fecharComando();
  return itens;
}

const nomeDe = (t) => t.replace(/\\/g, '/').split('/').pop().toLowerCase().replace(/\.(?:exe|cmd|bat|ps1)$/, '');
const textos = (ws) => ws.map((w) => w.t);
const palavraDe = (t) => ({ t, din: false, aspas: false });

// ───── teste sem escopo (cópia de `scripts/test-scope-guard.cjs`; paridade provada no teste) ─────

const JEST_ESCOPO = ['--listTests', '--showConfig', '--watch', '--findRelatedTests', '--changedSince', '--onlyChanged',
  '-o', '--lastCommit', '--testPathPatterns', '--testPathPattern', '--clearCache'];
const VITEST_ESCOPO = ['--changed', '--related', '--help', '-h', '--version', '-v'];
const COM_VALOR_TESTE = new Set(['--selectProjects', '--maxWorkers', '-w', '--shard', '-t', '--testNamePattern', '-c',
  '--config', '--reporters', '--reporter', '--testTimeout', '--outputFile', '--cacheDirectory', '--coverageReporters',
  '--coverageThreshold', '--testPathIgnorePatterns', '--seed', '--rootDir', '--root', '--dir', '--project',
  '--environment', '--pool', '--maxConcurrency', '--bail', '--workspace', '--prefix']);
const NAO_CAMINHO = new Set(['unit', 'integration', 'run', 'watch', 'dev', 'related', 'list']);

const temEscopo = (args, flags) => args.some((a) => flags.some((f) => a === f || a.startsWith(`${f}=`)))
  || args.some((a, i) => !a.startsWith('-') && !COM_VALOR_TESTE.has(args[i - 1]) && !NAO_CAMINHO.has(a));

function engolidoPeloSelectProjects(args) {
  for (let i = 0; i < args.length; i++) {
    if (args[i] !== '--selectProjects' && !args[i].startsWith('--selectProjects=')) continue;
    for (let j = i + 1; j < args.length && !args[j].startsWith('-'); j++) {
      if (args[i] === '--selectProjects' && j === i + 1) continue;
      if (!NAO_CAMINHO.has(args[j])) return true;
    }
  }
  return false;
}

/** Diferença deliberada para o original: `CI`/`FULL_SUITE` não liberam aqui (a sessão consegue setar as duas). */
export function testeSemEscopo(runner, args) {
  if (runner === 'jest' && engolidoPeloSelectProjects(args)) return true;
  if (runner === 'vitest' && args[0] === 'related') return false;
  return !temEscopo(args, runner === 'jest' ? JEST_ESCOPO : VITEST_ESCOPO);
}

const SEM_ESCOPO = 'teste sem escopo (D3): passe o caminho do que você tocou (docs/operating-manual/TESTES.md)';
const SCRIPT_DE_SUITE = /^test(?::(?:unit|integration(?::single)?|coverage|mutation:full|frontend))?$/;
const COM_VALOR_NODE = new Set(['--import', '--require', '-r', '--loader', '--experimental-loader', '--test-reporter',
  '--test-reporter-destination', '--test-name-pattern', '--test-concurrency', '--test-timeout', '--env-file',
  '--conditions', '-C']);

/** Posicionais de uma lista de argumentos, pulando as flags e o valor das flags de `comValor`. */
function posicionais(args, comValor = new Set()) {
  const out = [];
  for (let i = 0; i < args.length; i++) {
    const t = args[i].t;
    if (t === '--') { out.push(...args.slice(i + 1)); break; }
    if (t.startsWith('-')) { if (comValor.has(t)) i++; continue; }
    out.push(args[i]);
  }
  return out;
}

/** Índice do primeiro argumento que não é flag (nem valor de flag); `args.length` se não houver. */
function primeiro(args, comValor) {
  let i = 0;
  while (i < args.length && args[i].t.startsWith('-') && args[i].t !== '--') i += comValor.has(args[i].t) ? 2 : 1;
  return args[i]?.t === '--' ? i + 1 : i;
}

// ───── segredo em argumento de comando ─────

const AMOSTRAS = ['.env', '.env.local', '.env.development', '.env.development.local', '.env.test', '.env.test.local',
  '.env.production', '.env.production.local', '.env.staging', '.env.bak'];

// `**/.env*` é segredo: um curinga que já começa por `.env` não se prova contra amostras, é tratado como alcance.
const CURINGA_DE_ENV = /^\.env/i;

function chaves(t, n = 0) {
  const m = /^(.*?)\{([^{}]*,[^{}]*)\}(.*)$/s.exec(t);
  return !m || n > 8 ? [t] : m[2].split(',').flatMap((a) => chaves(m[1] + a + m[3], n + 1));
}

function apontaSegredo(texto, paths) {
  return chaves(texto).some((t) => {
    const candidatos = [t, ...t.split(/[=@,]/)];
    const doisPontos = t.lastIndexOf(':');
    if (doisPontos > 1) candidatos.push(t.slice(doisPontos + 1));
    return candidatos.some((c) => {
      if (c === '') return false;
      const p = normalizar(c);
      if (ehSegredo(p, paths)) return true;
      const nome = p.split('/').pop() ?? '';
      if (!nome.startsWith('.') || !/[*?[]/.test(nome)) return false;
      if (CURINGA_DE_ENV.test(nome)) return true;
      const re = nome.replace(/[.+^${}()|\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.');
      try {
        const regex = new RegExp(`^${re}$`, 'i');
        return AMOSTRAS.some((a) => regex.test(a));
      } catch {
        return true;
      }
    });
  });
}

const BUSCAS = new Set(['grep', 'egrep', 'fgrep', 'rg', 'findstr', 'select-string', 'sls']);
const ECOS = new Set(['echo', 'printf', 'write-output', 'write-host']);

const MENSAGEM = { git: ['--message'], gh: ['--body', '--title', '-b', '-t'] };

/** Índice do argumento que é o padrão de uma busca (não é caminho); -1 quando não há ou não dá para saber. */
function indiceDoPadrao(prog, args, de) {
  const explicito = args.findIndex((w, i) => i >= de && (/^(?:-e|--regexp)$/.test(w.t) || /^-pattern$/i.test(w.t)));
  if (explicito >= 0) return explicito + 1;
  if (args.some(({ t }) => t === '--files' || t === '-f' || /^(?:--file=|--regexp=|-e.)/.test(t)
    || (prog === 'findstr' && /^\/\/?[cg]:/i.test(t)))) return -1;
  for (let i = de; i < args.length; i++) {
    const { t } = args[i];
    if (/^-(?:path|literalpath)$/i.test(t)
      || /^(?:-[ABCmgt]|--include|--exclude|--exclude-dir|--glob|--type|--max-count|--context)$/.test(t)) { i++; continue; }
    if (t.startsWith('-') || (prog === 'findstr' && t.startsWith('/'))) continue;
    return i;
  }
  return -1;
}

/** Os argumentos que podem ser caminho: fora texto de mensagem, de eco e o padrão de busca. */
function candidatosACaminho(prog, args) {
  if (ECOS.has(prog)) return [];
  const pular = new Set();
  const mensagens = MENSAGEM[prog];
  if (mensagens) {
    args.forEach((w, i) => {
      if (mensagens.includes(w.t) || (prog === 'git' && /^-[a-zA-Z]*m$/.test(w.t))) pular.add(i + 1);
      if (mensagens.some((m) => w.t.startsWith(`${m}=`))) pular.add(i);
    });
  }
  const grep = BUSCAS.has(prog) ? 0 : prog === 'git' ? args.findIndex((w) => w.t === 'grep') + 1 || -1 : -1;
  if (grep >= 0) pular.add(indiceDoPadrao(prog, args, grep));
  const codigo = ['node', 'tsx', 'python', 'python3'].includes(prog);
  return args.flatMap((w, i) => {
    if (pular.has(i)) return [];
    if (codigo && /^(?:-e|-p|-c|--eval|--print)$/.test(args[i - 1]?.t ?? '')) return w.t.split(/['"`()\s;]+/).map(palavraDe);
    return [w];
  });
}

function segredoNos(prog, args, st) {
  const achado = candidatosACaminho(prog, args).find((w) => apontaSegredo(w.t, st.ctx.paths));
  return achado ? `"${achado.t}" é caminho de segredo (D1)` : null;
}

// ───── comandos barrados (D3) ─────

const REDE = new Set(['curl', 'wget', 'invoke-webrequest', 'iwr', 'irm', 'invoke-restmethod']);
const APAGAR = new Set(['rm', 'rmdir', 'rd', 'del', 'erase', 'remove-item', 'ri']);
const GRAVADORES = new Set([...APAGAR, 'mv', 'move', 'move-item', 'cp', 'copy', 'copy-item', 'tee', 'tee-object',
  'set-content', 'out-file', 'add-content', 'new-item', 'clear-content', 'rename-item', 'truncate']);

function ehRecursivo(prog, args, st) {
  return args.some(({ t }) => {
    if ((prog === 'remove-item' || prog === 'ri' || st.dialeto === 'pwsh') && t.startsWith('-')) {
      const nome = t.split(':')[0].toLowerCase();
      return /^-(?:rf|fr)$/.test(nome) || (nome.length > 1 && '-recurse'.startsWith(nome));
    }
    if (['rd', 'rmdir', 'del', 'erase'].includes(prog) && /^\/\/?s$/i.test(t)) return true;
    return /^-[a-zA-Z]*[rR][a-zA-Z]*$/.test(t) || (t.length > 3 && '--recursive'.startsWith(t));
  });
}

function alvosDe(prog, args) {
  const cmd = ['rd', 'rmdir', 'del', 'erase'].includes(prog);
  const out = [];
  let literal = false;
  for (const w of args) {
    if (literal) out.push(w);
    else if (w.t === '--') literal = true;
    else if (/^-(?:path|literalpath):/i.test(w.t)) out.push({ ...w, t: w.t.slice(w.t.indexOf(':') + 1) });
    else if (w.t.startsWith('-') || (cmd && /^\/\/?[a-z](?::.*)?$/i.test(w.t))) continue;
    else out.push(...(w.aspas ? [w] : w.t.split(',').filter(Boolean).map((t) => ({ ...w, t }))));
  }
  return out;
}

function apagarForaDaWorktree(alvo, st) {
  const motivo = (porque) => `apagar recursivo barrado (D3): "${alvo.t}" ${porque}`;
  if (alvo.din || /[$%`~]|\{.*\}/.test(alvo.t)) return motivo('depende de variável ou expansão');
  const segmentos = alvo.t.replace(/\\/g, '/').split('/');
  const k = segmentos.findIndex((s) => /[*?[]/.test(s));
  const curinga = k < 0 ? '' : segmentos[k];
  const base = k < 0 ? alvo.t : segmentos.slice(0, k).join('/') || (alvo.t.startsWith('/') ? '/' : '.');
  if (!absoluto(base) && st.cwd === null) return motivo('é relativo a um diretório que o hook não conhece');
  const abs = normalizar(base, st.cwd ?? '');
  const rels = [relativo(abs, st.ctx.raiz), relativo(real(abs), real(normalizar(st.ctx.raiz)))];
  if (rels.some((r) => r === null)) return motivo('está fora da própria worktree');
  if (rels.includes('') && (curinga === '' || /^\.?\*|^\*\.\*$/.test(curinga))) return motivo('é a própria worktree');
  try {
    const deps = `${abs}/node_modules`;
    if (lstatSync(deps).isSymbolicLink() && relativo(real(deps), real(normalizar(st.ctx.raiz))) === null) {
      return motivo('tem node_modules ligada ao depósito compartilhado');
    }
  } catch { /* sem node_modules ali */ }
  return null;
}

function apagar(prog, args, st) {
  if (!ehRecursivo(prog, args, st)) return null;
  const alvos = alvosDe(prog, args);
  if (st.alvosDeFora || alvos.length === 0) return 'apagar recursivo barrado (D3): os alvos vêm de outro comando e o hook não os vê';
  for (const alvo of alvos) {
    const m = apagarForaDaWorktree(alvo, st);
    if (m) return m;
  }
  return null;
}

const longa = (t, nome, minimo) => { const f = t.split('=')[0]; return f.length >= minimo && nome.startsWith(f); };
const curta = (t, letras) => /^-[a-zA-Z]+$/.test(t) && [...letras].some((l) => t.includes(l));

function opcoesGlobaisDoGit(args) {
  let i = 0;
  let outroRepo = false;
  let alias = false;
  while (i < args.length && args[i].t.startsWith('-')) {
    const t = args[i].t;
    if (/^--(?:git-dir|work-tree|namespace)=/.test(t)) outroRepo = true;
    if (['-C', '--git-dir', '--work-tree', '--namespace'].includes(t)) { outroRepo = true; i += 2; continue; }
    if (t === '-c') { alias ||= /^alias\./i.test(args[i + 1]?.t ?? ''); i += 2; continue; }
    i++;
  }
  return { i, outroRepo, alias };
}

function soNaPropriaBranch(flags, refspecs, outroRepo, st) {
  if (outroRepo || st.cwd === null || relativo(st.cwd, st.ctx.raiz) === null) return 'o hook não sabe a branch daquele repositório';
  if (!st.ctx.branch) return 'a worktree está sem branch (HEAD destacado)';
  if (flags.some((f) => f === '-d' || ['--all', '--branches', '--delete', '--prune'].includes(f))) return 'apaga ou empurra outras branches';
  for (const r of refspecs) {
    const [origem, destino = origem] = r.split(':');
    const alvo = destino.replace(/^refs\/heads\//, '');
    if (origem === '' || (alvo !== 'HEAD' && alvo !== st.ctx.branch)) return `"${r}" não é a branch da sessão (${st.ctx.branch})`;
  }
  return null;
}

function gitPush(resto, outroRepo, st) {
  if (resto.some((w) => w.din)) return 'git push com argumento em variável: o hook não consegue conferir';
  const flags = textos(resto).filter((t) => t.startsWith('-'));
  const refspecs = textos(posicionais(resto, new Set(['-o', '--repo', '--push-option', '--receive-pack', '--exec']))).slice(1);
  if (flags.some((f) => curta(f, 'f') || longa(f, '--force', 4) || longa(f, '--mirror', 4))
    || refspecs.some((r) => r.startsWith('+'))) return 'git push --force/-f é barrado (D3)';
  const lease = flags.some((f) => longa(f, '--force-with-lease', 9));
  if (!lease && !st.ctx.envelope) return null;
  const m = soNaPropriaBranch(flags, refspecs, outroRepo, st);
  return m ? `${lease ? '--force-with-lease' : 'git push'} só na branch da própria sessão (D3): ${m}` : null;
}

function git(args, st) {
  const { i, outroRepo, alias } = opcoesGlobaisDoGit(args);
  if (alias) return 'git -c alias.… esconde o comando: barrado';
  const sub = args[i];
  if (!sub) return null;
  if (sub.din) return 'subcomando do git em variável: o hook não consegue conferir';
  const resto = args.slice(i + 1);
  const flags = textos(resto);
  const variavel = () => (resto.some((w) => w.din) ? `git ${sub.t} com argumento em variável: o hook não consegue conferir` : null);
  switch (sub.t) {
    case 'push':
      return gitPush(resto, outroRepo, st);
    case 'reset':
      return variavel() ?? (flags.some((f) => longa(f, '--hard', 4)) ? 'git reset --hard é barrado (D3)' : null);
    case 'clean':
      return variavel() ?? (flags.some((f) => curta(f, 'f') || longa(f, '--force', 4)) && flags.some((f) => curta(f, 'xX'))
        ? 'git clean -fdx é barrado (D3)' : null);
    case 'stash': {
      const verbo = resto[0];
      if (verbo?.din) return variavel();
      const empurra = !verbo || verbo.t.startsWith('-') || verbo.t === 'push' || verbo.t === 'save';
      const temMensagem = flags.some((f) => /^-[a-zA-Z]*m/.test(f) || longa(f, '--message', 4));
      return empurra && !temMensagem ? 'git stash sem -m é barrado (D3): o stash é compartilhado entre as worktrees' : null;
    }
    case 'switch':
      return 'trocar de branch é barrado (D3)';
    case 'checkout': {
      const corte = flags.indexOf('--');
      const antes = corte < 0 ? resto : resto.slice(0, corte);
      const cria = antes.some((w) => curta(w.t, 'bB') || longa(w.t, '--orphan', 4) || longa(w.t, '--detach', 4));
      if (!cria && corte >= 0) return null;
      const alvos = antes.filter((w) => w.t === '-' || !w.t.startsWith('-')); // `-` é a branch anterior
      if (!cria && (alvos.length === 0 || (alvos.length === 1 && alvos[0].t === st.ctx.branch))) return null;
      return 'trocar de branch é barrado (D3); para restaurar arquivo use `git checkout -- <arquivo>`';
    }
    case 'rebase': {
      for (let k = 0; k < resto.length; k++) {
        const exec = /^--exec=(.*)$/s.exec(resto[k].t)?.[1] ?? (['-x', '--exec'].includes(resto[k].t) ? resto[k + 1]?.t : undefined);
        const m = exec === undefined ? null : avaliarTexto(exec, 'bash', st);
        if (m) return m;
      }
      const alvos = posicionais(resto, new Set(['--onto', '-x', '--exec', '-s', '--strategy', '-X']));
      return alvos.length > 1 && alvos[1].t !== st.ctx.branch ? 'git rebase <base> <branch> troca de branch: barrado (D3)' : null;
    }
    default:
      return null;
  }
}

const NPM_INSTALL = new Set(['install', 'i', 'in', 'ins', 'inst', 'insta', 'instal', 'isnt', 'isnta', 'isntal', 'isntall', 'add']);
const NPM_CI = new Set(['ci', 'clean-install', 'ic', 'install-clean', 'isntall-clean', 'install-ci-test', 'cit', 'clean-install-test', 'sit']);
const NPM_COM_VALOR = new Set(['--prefix', '-w', '--workspace', '--userconfig', '--registry', '--loglevel', '--cache']);

function npm(args, st) {
  const i = primeiro(args, NPM_COM_VALOR);
  const sub = args[i];
  if (!sub) return null;
  if (sub.din) return 'subcomando do npm em variável: o hook não consegue conferir';
  const resto = args.slice(i + 1);
  if (NPM_INSTALL.has(sub.t)) {
    return posicionais(resto, NPM_COM_VALOR).length ? 'npm install <pacote> é barrado (D3): use harness/sandbox/instalar.mjs' : null;
  }
  if (NPM_CI.has(sub.t)) return 'npm ci é barrado em worktree (D3): use node scripts/worktree-deps.mjs';
  if (sub.t === 'exec' || sub.t === 'x') return executorDePacote(resto, st);
  let script = null;
  let depois = resto;
  if (['run', 'run-script', 'rum', 'urn'].includes(sub.t)) {
    const k = primeiro(resto, NPM_COM_VALOR);
    if (resto[k]?.din) return 'npm run com script em variável: o hook não consegue conferir';
    script = resto[k]?.t ?? null;
    depois = resto.slice(k + 1);
  } else if (['test', 't', 'tst'].includes(sub.t)) script = 'test';
  if (script === null || !SCRIPT_DE_SUITE.test(script)) return null;
  return temEscopo(textos(depois), [...JEST_ESCOPO, ...VITEST_ESCOPO]) ? null : SEM_ESCOPO;
}

/** `npx`, `npm exec`, `pnpm dlx` e parentes: o programa de verdade é o pacote. */
function executorDePacote(args, st) {
  let i = 0;
  while (i < args.length && args[i].t.startsWith('-')) {
    const t = args[i].t;
    if (t === '--') { i++; break; }
    if (t === '-c' || t === '--call') return avaliarTexto(args[i + 1]?.t ?? '', 'bash', st);
    i += ['-p', '--package', '-w', '--workspace'].includes(t) ? 2 : 1;
  }
  const pacote = args[i];
  if (!pacote) return null;
  const semVersao = pacote.t.replace(/(?<=.)@[^/@]*$/, '');
  return executar([{ ...pacote, t: semVersao }, ...args.slice(i + 1)], st);
}

function noNode(prog, args, st) {
  const i = primeiro(args, COM_VALOR_NODE);
  const script = args[i]?.t.replace(/\\/g, '/') ?? '';
  const resto = args.slice(i + 1);
  if (/(?:^|\/)heavy-slot\.cjs$/.test(script)) {
    const corte = resto.findIndex((w) => w.t === '--');
    return corte < 0 ? null : executar(resto.slice(corte + 1), st);
  }
  if (/\/jest(?:-cli)?\/bin\/jest\.js$|\.bin\/jest$/.test(script)) return executar([palavraDe('jest'), ...resto], st);
  if (/\/vitest\/vitest\.mjs$|\.bin\/vitest$/.test(script)) return executar([palavraDe('vitest'), ...resto], st);
  if (/\/prisma\/build\/index\.js$|\.bin\/prisma$/.test(script)) return executar([palavraDe('prisma'), ...resto], st);
  if (/\/npm\/bin\/npm-cli\.js$/.test(script)) return npm(resto, st);
  const antes = textos(args);
  const run = antes.indexOf('--run');
  if (prog === 'node' && run >= 0) return npm([palavraDe('run'), ...args.slice(run + 1)], st);
  if (antes.includes('--test') && posicionais(args, COM_VALOR_NODE).length === 0) return SEM_ESCOPO;
  return null;
}

const COM_VALOR_DO_ENVOLTORIO = {
  sudo: ['-u', '-g', '-C', '-h', '-p', '-r', '-t', '-U'], doas: ['-u', '-C'], env: ['-u', '-C', '--unset', '--chdir'],
  nice: ['-n', '--adjustment'], ionice: ['-c', '-n', '-p'], stdbuf: ['-i', '-o', '-e'], time: ['-o', '-f'],
  timeout: ['-s', '-k', '--signal', '--kill-after'], nohup: [], setsid: [], winpty: [], builtin: [], exec: ['-a'],
  command: [], call: [], wsl: ['-d', '-u', '--cd', '--distribution', '--user'],
  xargs: ['-I', '-n', '-P', '-L', '-d', '-E', '-s', '-a', '--arg-file', '--delimiter', '--max-args', '--max-procs'],
};

function shellFilho(prog, args, st, redirs) {
  const daEntrada = () => {
    const texto = redirs.find((r) => r.op === '<<<');
    if (texto) return avaliarTexto(texto.t, SHELLS_PWSH.has(prog) ? 'pwsh' : 'bash', st);
    return redirs.some((r) => r.op === '<<') ? null : `${prog} lendo da entrada: o hook não vê o que roda`;
  };
  if (SHELLS_POSIX.has(prog)) {
    const c = args.findIndex((w) => /^-[a-z]*c[a-z]*$/.test(w.t));
    if (c >= 0) return avaliarTexto(posicionais(args.slice(c + 1))[0]?.t ?? '', 'bash', st);
    return posicionais(args).length ? null : daEntrada();
  }
  if (prog === 'cmd') {
    const c = args.findIndex((w) => /^\/\/?[ck]$/i.test(w.t));
    return c >= 0 ? avaliarTexto(textos(args.slice(c + 1)).join(' '), 'cmd', st) : daEntrada();
  }
  const comValor = /^-(?:ex|ep|executionpolicy|workingdirectory|wd|version|windowstyle|w|inputformat|outputformat|configurationname)/i;
  for (let i = 0; i < args.length; i++) {
    const f = args[i].t.toLowerCase();
    if (f.length > 1 && f.startsWith('-')) {
      if (f === '-ec' || '-encodedcommand'.startsWith(f)) return 'powershell -EncodedCommand esconde o comando: barrado';
      if ('-command'.startsWith(f)) return avaliarTexto(textos(args.slice(i + 1)).join(' '), 'pwsh', st);
      if ('-file'.startsWith(f)) return null;
      if (comValor.test(f)) i++;
    } else if (f === '-') return daEntrada();
    else return avaliarTexto(textos(args.slice(i)).join(' '), 'pwsh', st);
  }
  return daEntrada();
}

function find(args, st) {
  const inicio = [];
  for (const w of args) { if (/^[-(!]/.test(w.t)) break; inicio.push(w); }
  if (args.some((w) => w.t === '-delete')) {
    for (const alvo of inicio.length ? inicio : [palavraDe('.')]) {
      const m = apagarForaDaWorktree(alvo, st);
      if (m) return m;
    }
  }
  for (let i = 0; i < args.length; i++) {
    if (!/^-(?:exec|execdir|ok|okdir)$/.test(args[i].t)) continue;
    let fim = i + 1;
    while (fim < args.length && args[fim].t !== ';' && args[fim].t !== '+') fim++;
    const m = executar(args.slice(i + 1, fim), { ...st, alvosDeFora: true });
    if (m) return m;
    i = fim;
  }
  return null;
}

/** Um comando simples já sem atribuição nem palavra reservada: desembrulha e aplica o D3 e o segredo. */
function executar(ws, st, redirs = []) {
  if (ws.length === 0) return null;
  if (++st.passos.n > 200) return 'comando aninhado demais para conferir';
  const [cabeca, ...args] = ws;
  const base = cabeca.t.replace(/\\/g, '/').split('/').pop();
  if (cabeca.din && /[$`%]/.test(base)) return `o programa vem de variável ou substituição ("${cabeca.t}"): o hook não consegue conferir`;
  const prog = nomeDe(cabeca.t);
  const segredo = () => segredoNos(prog, args, st);

  if (prog in COM_VALOR_DO_ENVOLTORIO) {
    if (prog === 'command' && args.some((w) => /^-[vV]$/.test(w.t))) return null;
    const comValor = new Set(COM_VALOR_DO_ENVOLTORIO[prog]);
    let i = primeiro(args, comValor);
    if (prog === 'env') while (/^[A-Za-z_]\w*=/.test(args[i]?.t ?? '')) i++;
    if (prog === 'timeout') i++;
    return segredoNos(prog, args.slice(0, i), st)
      ?? executar(args.slice(i), { ...st, alvosDeFora: st.alvosDeFora || prog === 'xargs' }, redirs);
  }
  if (prog === '.' || prog === 'source') return segredo() ?? (st.dialeto === 'pwsh' ? executar(args, st) : null);
  if (SHELLS_POSIX.has(prog) || SHELLS_PWSH.has(prog) || prog === 'cmd') return segredo() ?? shellFilho(prog, args, st, redirs);
  if (['eval', 'iex', 'invoke-expression'].includes(prog)) {
    const corpo = args.filter((w) => !/^-command$/i.test(w.t));
    if (corpo.length === 0 || corpo.some((w) => w.din)) return `${prog} com texto que o hook não vê: barrado`;
    return avaliarTexto(textos(corpo).join(' '), prog === 'eval' ? 'bash' : 'pwsh', st);
  }
  if (['start-process', 'saps'].includes(prog) || (prog === 'start' && st.dialeto === 'pwsh')) {
    const linha = args.filter((w) => !/^-(?:filepath|argumentlist|args|nonewwindow|wait|passthru)$/i.test(w.t));
    return segredo() ?? avaliarTexto(textos(linha).join(' ').replace(/,/g, ' '), 'pwsh', st);
  }
  if (prog === 'npx' || prog === 'bunx') return executorDePacote(args, st);
  if ((prog === 'pnpm' || prog === 'yarn') && ['exec', 'dlx'].includes(args[0]?.t)) return executorDePacote(args.slice(1), st);
  if (prog === 'find') return segredo() ?? find(args, st);

  const s = segredo();
  if (s) return s;
  if (REDE.has(prog)) return `${prog} é barrado (D3)`;
  if (GRAVADORES.has(prog)) {
    const alvo = args.find((w) => ehEntrada(relativo(normalizar(w.t, st.cwd ?? st.ctx.raiz), st.ctx.raiz)));
    if (alvo) return ENTRADA_E_DO_MOTOR;
  }
  if (APAGAR.has(prog)) return apagar(prog, args, st);
  if (prog === 'git') return git(args, st);
  if (prog === 'gh') {
    const p = posicionais(args, new Set(['-R', '--repo']));
    if (p.slice(0, 2).some((w) => w.din)) return 'subcomando do gh em variável: o hook não consegue conferir';
    return p[0]?.t === 'pr' && p[1]?.t === 'merge' ? 'gh pr merge é barrado (D3)' : null;
  }
  if (prog === 'npm') return npm(args, st);
  if (prog === 'prisma') {
    const p = posicionais(args, new Set(['--schema', '--config']));
    if (p[0]?.t !== 'migrate') return null;
    if (p[1]?.din) return 'prisma migrate com subcomando em variável: o hook não consegue conferir';
    return ['reset', 'deploy'].includes(p[1]?.t) ? `prisma migrate ${p[1].t} é barrado (D3)` : null;
  }
  if (prog === 'jest' || prog === 'vitest') return testeSemEscopo(prog, textos(args)) ? SEM_ESCOPO : null;
  if (prog === 'turbo') return textos(args).some((a) => SCRIPT_DE_SUITE.test(a)) ? SEM_ESCOPO : null;
  if (prog === 'node' || prog === 'tsx') return noNode(prog, args, st);
  return null;
}

const RESERVADAS = new Set(['if', 'then', 'elif', 'else', 'fi', 'do', 'done', 'while', 'until', '!', 'coproc']);

/** Tira palavra reservada e atribuição da frente e troca variável de valor literal conhecido na mesma linha. */
function preparar(palavras, st) {
  const ws = [...palavras];
  const guardar = (nome, valor) => { if (valor && !valor.din) st.vars.set(nome, valor.t); else st.vars.delete(nome); };
  for (;;) {
    const t = ws[0]?.t ?? '';
    if (ws.length === 0) break;
    if (!ws[0].aspas && RESERVADAS.has(t)) ws.shift();
    else if (st.dialeto === 'bash' && /^[A-Za-z_]\w*\+?=/.test(t)) {
      const [, nome, valor] = /^([A-Za-z_]\w*)\+?=(.*)$/s.exec(t);
      guardar(nome, { ...ws[0], t: valor });
      ws.shift();
    } else if (st.dialeto === 'pwsh' && t.startsWith('$') && /^\+?=$/.test(ws[1]?.t ?? '')) {
      guardar(t.slice(1), ws.length === 3 ? ws[2] : null);
      ws.splice(0, 2);
      if (ws.length === 1 && (ws[0].aspas || ws[0].din || /^\d/.test(ws[0].t))) ws.shift();
    } else if (st.dialeto === 'pwsh' && /^\$[\w:]+\+?=./.test(t)) ws[0] = { ...ws[0], t: t.slice(t.indexOf('=') + 1) };
    else break;
  }
  return ws.flatMap((w) => {
    if (!w.din) return [w];
    const ref = /^\$(?:\{([\w:]+)\}|([\w:]+))$/.exec(w.t);
    const valor = ref && st.vars.get(ref[1] ?? ref[2]);
    if (valor === undefined || valor === null) return [w];
    return (w.aspas ? [valor] : valor.split(/\s+/).filter(Boolean)).map(palavraDe);
  });
}

const MUDA_DIRETORIO = new Set(['cd', 'chdir', 'set-location', 'sl', 'pushd', 'push-location']);

function mudarDiretorio(args, st) {
  const alvo = posicionais(args).find((w) => !/^\/d$/i.test(w.t));
  if (!alvo || alvo.din || alvo.t === '-' || /[~%$]/.test(alvo.t) || (!absoluto(alvo.t) && st.cwd === null)) st.cwd = null;
  else st.cwd = normalizar(alvo.t, st.cwd ?? '');
}

const NADA = new Set(['/dev/null', 'nul', '$null']);

function naAllowlist(ws, ctx) {
  const papel = ctx.paths.papeis[ctx.envelope.role];
  const [cabeca, ...args] = ws;
  const prog = nomeDe(cabeca.t);
  let resto = textos(args);
  if (prog === 'git') resto = resto.slice(opcoesGlobaisDoGit(args).i);
  if (prog === 'npm' && ['run-script', 'rum', 'urn'].includes(resto[0])) resto = ['run', ...resto.slice(1)];
  const palavras = [prog, ...resto.map((t) => t.replace(/\\/g, '/').replace(/^\.\//, ''))];
  if (papel?.shell.some((entrada) => entrada.split(' ').every((p, i) => palavras[i] === p))) return null;
  return `"${textos(ws).slice(0, 3).join(' ')}" não está na allowlist de shell do papel ${ctx.envelope.role} (harness/paths.json)`;
}

/** Avalia um texto de shell (o da ferramenta ou o miolo de `bash -c`, `powershell -Command`, `cmd /c`…). */
function avaliarTexto(texto, dialeto, pai, aplicarAllowlist = false) {
  if (++pai.passos.n > 200) return 'comando aninhado demais para conferir';
  const st = { ...pai, dialeto, vars: new Map(pai.vars) };
  const pilha = [];
  for (const item of analisarShell(texto, dialeto)) {
    if (item.abre) { pilha.push(st.cwd); continue; }
    if (item.fecha) { if (pilha.length) st.cwd = pilha.pop(); continue; }
    const ws = preparar(item.palavras, st);
    for (const r of item.redirs) {
      if (r.op === '<<' || r.op === '<<<' || NADA.has(r.t.toLowerCase())) continue;
      if (apontaSegredo(r.t, st.ctx.paths)) return `"${r.t}" é caminho de segredo (D1)`;
      if (r.op.includes('>') && ehEntrada(relativo(normalizar(r.t, st.cwd ?? st.ctx.raiz), st.ctx.raiz))) {
        return ENTRADA_E_DO_MOTOR;
      }
    }
    if (ws.length === 0) continue;
    // No PowerShell, linha que começa em `$x` ou texto entre aspas é expressão; só vira comando com `&` ou `.`.
    if (dialeto === 'pwsh' && !item.chamada && ws[0].t.startsWith('$')) {
      const s = segredoNos('', ws, st);
      if (s) return s;
    } else {
      const m = executar(ws, st, item.redirs);
      if (m) return m;
    }
    if (aplicarAllowlist) {
      const m = naAllowlist(ws, st.ctx);
      if (m) return m;
    }
    if (MUDA_DIRETORIO.has(nomeDe(ws[0].t))) mudarDiretorio(ws.slice(1), st);
    else if (['popd', 'pop-location'].includes(nomeDe(ws[0].t))) st.cwd = null;
  }
  return null;
}

function decidirShell(comando, dialeto, ctx) {
  if (typeof comando !== 'string') return 'comando de shell ausente: o hook não consegue conferir';
  if (ctx.envelope?.invalido) return ilegivel(ctx.envelope.invalido, 'sem shell');
  const st = { ctx, cwd: normalizar(ctx.cwd), vars: new Map(), passos: { n: 0 }, alvosDeFora: false, dialeto };
  return avaliarTexto(comando, dialeto, st, ctx.envelope !== null);
}

// ───────────────────────────── leitura ─────────────────────────────

// Nomes contra os quais o `glob` do Grep é provado. `.env.test.local` fica de fora para a busca em `*.test.*` seguir.
const AMOSTRAS_DE_BUSCA = [...AMOSTRAS.filter((a) => a !== '.env.test.local'),
  'x.pfx', 'x.p12', 'x.pem', 'x.key', 'x.crt', 'x.cer'];

/** O `--glob` do ripgrep vence o `.gitignore`: um glob que casa o nome de um segredo o traz para a busca. */
function globAlcancaSegredo(glob, paths) {
  const padroes = glob.split(/\s+/).flatMap((g) => (g.includes('{') ? [g] : g.split(',')));
  return padroes.filter((g) => g !== '' && !g.startsWith('!')).flatMap((g) => chaves(g)).some((g) => {
    const nome = g.replace(/\\/g, '/').split('/').pop();
    if (!/[*?[]/.test(nome)) return ehSegredo(normalizar(g), paths);
    if (CURINGA_DE_ENV.test(nome)) return true;
    const re = nome.replace(/[.+^${}()|\\]/g, '\\$&').replace(/\*+/g, '.*').replace(/\?/g, '.');
    try {
      const regex = new RegExp(`^${re}$`, 'i');
      return AMOSTRAS_DE_BUSCA.some((a) => regex.test(a));
    } catch {
      return true;
    }
  });
}

/** `Read` e `Grep` abrem conteúdo. `Glob` só lista nomes e segue. */
function decidirLeitura(nome, dados, ctx) {
  const alvo = nome === 'Read' ? dados.file_path : dados.path;
  if (typeof alvo === 'string' && alvo !== '') {
    const abs = normalizar(alvo, ctx.cwd);
    if (ehSegredo(abs, ctx.paths) || ehSegredo(real(abs), ctx.paths)) return `${alvo} é caminho de segredo (D1)`;
  } else if (nome === 'Read') return 'leitura sem caminho: o hook não consegue conferir';
  if (nome === 'Grep' && typeof dados.glob === 'string' && globAlcancaSegredo(dados.glob, ctx.paths)) {
    return `o glob "${dados.glob}" alcança arquivo de segredo (D1): filtre pela extensão ou use path`;
  }
  return null;
}

// ───────────────────────────── decisão e entrada ─────────────────────────────

const ESCRITA = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit']);
const SHELL = new Set(['Bash', 'PowerShell', 'Monitor']);

/** `null` = segue; texto = motivo do bloqueio. `ctx`: `{raiz, cwd, branch, envelope, paths}`. */
export function decidir(entrada, ctx) {
  const nome = entrada?.tool_name;
  const dados = entrada?.tool_input ?? {};
  if (ESCRITA.has(nome)) return decidirEscrita(dados.file_path ?? dados.notebook_path, ctx);
  if (nome === 'Read' || nome === 'Grep') return decidirLeitura(nome, dados, ctx);
  if (nome === 'Monitor' && dados.command === undefined) return null;
  if (SHELL.has(nome)) return decidirShell(dados.command, nome === 'PowerShell' ? 'pwsh' : 'bash', ctx);
  return null;
}

/** `null` sem arquivo; `{invalido}` quando existe e não dá para ler. */
export function lerEnvelope(raiz) {
  let texto;
  try {
    texto = readFileSync(join(raiz, '.harness', 'entrada.json'), 'utf8');
  } catch (erro) {
    return erro.code === 'ENOENT' ? null : { invalido: erro.code ?? 'erro de leitura' };
  }
  try {
    const e = JSON.parse(texto);
    const lista = (v) => Array.isArray(v) && v.every((s) => typeof s === 'string');
    if (typeof e?.role !== 'string' || typeof e.spec_id !== 'string' || !lista(e.allowed_paths) || !lista(e.forbidden_paths)) {
      return { invalido: 'faltam role, spec_id, allowed_paths ou forbidden_paths' };
    }
    return e;
  } catch {
    return { invalido: 'não é JSON' };
  }
}

export function branchDe(raiz) {
  try {
    let git = join(raiz, '.git');
    if (statSync(git).isFile()) git = resolve(raiz, /^gitdir:\s*(.+)$/m.exec(readFileSync(git, 'utf8'))[1].trim());
    return /^ref: refs\/heads\/(.+)$/m.exec(readFileSync(join(git, 'HEAD'), 'utf8'))?.[1].trim() ?? null;
  } catch {
    return null;
  }
}

function raizDe(cwd) {
  for (let d = resolve(cwd); ; d = dirname(d)) {
    try { statSync(join(d, '.git')); return d; } catch { if (dirname(d) === d) return resolve(cwd); }
  }
}

export const lerPaths = () => JSON.parse(readFileSync(new URL('../paths.json', import.meta.url), 'utf8'));

async function principal() {
  let texto = '';
  for await (const parte of process.stdin) texto += parte;
  const entrada = JSON.parse(texto);
  const cwd = entrada.cwd ?? process.cwd();
  const raiz = process.env.CLAUDE_PROJECT_DIR || raizDe(cwd);
  return decidir(entrada, { raiz, cwd, branch: branchDe(raiz), envelope: lerEnvelope(raiz), paths: lerPaths() });
}

function chamadoDireto() {
  if (!process.argv[1]) return false;
  const mesmo = (p) => realpathSync.native(p).toLowerCase();
  try { return mesmo(process.argv[1]) === mesmo(fileURLToPath(import.meta.url)); } catch { return false; }
}

if (chamadoDireto()) {
  principal().then(
    (motivo) => { if (motivo) { process.stderr.write(`BLOQUEADO pelo harness: ${motivo}\n`); process.exitCode = 2; } },
    (erro) => { process.stderr.write(`BLOQUEADO pelo harness: o hook falhou (${erro?.message ?? erro})\n`); process.exitCode = 2; },
  );
}
