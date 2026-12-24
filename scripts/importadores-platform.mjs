// Troca os imports dos caminhos antigos da contabilidade pela pasta comum `features/platform` (PAIS-NA-BORDA F2, item 16).
//
// Uso:  node scripts/importadores-platform.mjs [--escrever]     lista o que muda; com --escrever, grava e tira as pontes
//       node scripts/importadores-platform.mjs --conferir <ref>  prova que, desde <ref>, só mudou de onde se importa
//
// Rodar de novo não muda nada. PR que ficou aberto com caminho antigo: junte a branch de base e rode com --escrever.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ts = createRequire(path.join(RAIZ, 'server/package.json'))('typescript');

const FEATURES = 'server/src/features';
const ACC = `${FEATURES}/accounting`;
const PLAT = `${FEATURES}/platform`;

/**
 * Caminho antigo → destino de cada nome. `*` vale para o módulo inteiro; `fica` é o nome que continua no arquivo antigo.
 * `porta` é o arquivo em `platform/public/`; `lib/` só importa `models/` (regras X1 e F1), daí o `model`.
 */
export const MAPA = {
  [`${ACC}/models/dates`]: { '*': { porta: 'dates', model: 'dates' } },
  [`${ACC}/models/money`]: { '*': { porta: 'money', model: 'money' } },
  [`${ACC}/public/money.types`]: { '*': { porta: 'money', model: 'money' } },
  [`${ACC}/services/AuditService`]: { '*': { porta: 'audit' } },
  [`${ACC}/models/resolveAccountingScopeInternal`]: {
    '*': { porta: 'resolveAccountingScopeInternal', model: 'resolveAccountingScopeInternal' },
  },
  // Portas da contabilidade que só repassavam o que mudou de pasta: o vizinho passa a importar da `platform`.
  [`${ACC}/public/dates`]: { '*': { porta: 'dates', model: 'dates' } },
  [`${ACC}/public/accountingScope`]: { '*': { porta: 'accountingScope', model: 'AccountingScope' } },
  [`${ACC}/public/accountingScope.types`]: { '*': { porta: 'accountingScope.types', model: 'AccountingScope', tipo: true } },
  [`${ACC}/public/resolveAccountingScopeInternal`]: {
    '*': { porta: 'resolveAccountingScopeInternal', model: 'resolveAccountingScopeInternal' },
  },
  [`${ACC}/models/AccountingScope`]: {
    AccountingScope: { porta: 'accountingScope.types', model: 'AccountingScope', tipo: true },
    accountingScopeWhere: { porta: 'accountingScope', model: 'AccountingScope' },
    scopeCan: 'fica',
    scopeIsNotMember: 'fica',
  },
};
/** Pontes que só reexportam: o arquivo some. A do escopo perde só as linhas marcadas. */
const PONTES_INTEIRAS = Object.keys(MAPA).filter((m) => MAPA[m]['*']).map((m) => `${m}.ts`);
const PONTE_DO_ESCOPO = `${ACC}/models/AccountingScope.ts`;

const semExtensao = (p) => p.replace(/\.(ts|js)$/, '');
const ehLib = (arquivo) => arquivo.startsWith('server/src/lib/') && arquivo !== 'server/src/lib/factory.ts';

/** O módulo (caminho a partir da raiz do repositório, sem extensão) a que um especificador se refere, ou `null` se é pacote. */
export function modulo(arquivo, espec) {
  if (espec.startsWith('.')) return semExtensao(path.posix.normalize(path.posix.join(path.posix.dirname(arquivo), espec)));
  if (espec.startsWith('@/')) return semExtensao(`server/src/${espec.slice(2)}`);
  if (espec.startsWith('src/')) return semExtensao(`server/${espec}`);
  return null;
}

/** Escreve o especificador do módulo novo no mesmo estilo do antigo (relativo, `@/` ou `src/`). */
function especificador(arquivo, antigo, alvo) {
  if (antigo.startsWith('@/')) return `@/${alvo.slice('server/src/'.length)}`;
  if (antigo.startsWith('src/')) return alvo.slice('server/'.length);
  const rel = path.posix.relative(path.posix.dirname(arquivo), alvo);
  return rel.startsWith('.') ? rel : `./${rel}`;
}

/** Módulo de destino de `nome` importado de `mod` por `arquivo`; o próprio `mod` quando o nome fica ou o módulo não está no mapa. */
function destino(arquivo, mod, nome) {
  const regra = MAPA[mod]?.['*'] ?? MAPA[mod]?.[nome];
  if (!MAPA[mod] || regra === 'fica') return mod;
  if (!regra) throw new Error(`${arquivo}: '${nome}' não está no mapa de ${mod}`);
  if (!ehLib(arquivo)) return `${PLAT}/public/${regra.porta}`;
  if (!regra.model) throw new Error(`${arquivo}: \`lib/\` não importa ${mod} (regra X1)`);
  return `${PLAT}/models/${regra.model}`;
}

const abre = (arquivo, texto) => ts.createSourceFile(arquivo, texto, ts.ScriptTarget.Latest, true);
const cita = (no) => no.getText()[0];

/** `jest.mock('…')`, `jest.requireActual('…')`, `require('…')` e `import('…')`: o literal do módulo, ou `null`. */
function literalDeChamada(no) {
  if (!ts.isCallExpression(no) || !no.arguments[0] || !ts.isStringLiteralLike(no.arguments[0])) return null;
  const f = no.expression;
  const vale =
    f.kind === ts.SyntaxKind.ImportKeyword ||
    (ts.isIdentifier(f) && f.text === 'require') ||
    (ts.isPropertyAccessExpression(f) && /^(jest|require)\b/.test(f.getText()));
  return vale ? no.arguments[0] : null;
}

/** Os nomes de um `import {…} from` ou `export {…} from`; `null` se importa o módulo todo (`* as`, padrão, `export *`, efeito). */
function nomeados(decl) {
  if (ts.isExportDeclaration(decl)) return decl.exportClause && ts.isNamedExports(decl.exportClause) ? decl.exportClause.elements : null;
  const c = decl.importClause;
  return c && !c.name && c.namedBindings && ts.isNamedImports(c.namedBindings) ? c.namedBindings.elements : null;
}
const nomeDe = (el) => (el.propertyName ?? el.name).text;
const soTipo = (decl) => (ts.isExportDeclaration(decl) ? decl.isTypeOnly : Boolean(decl.importClause?.isTypeOnly));

/** Reescreve um arquivo. Devolve o texto novo e quantas trocas fez por forma; o que não souber trocar, lança. */
export function reescrever(arquivo, texto) {
  const fonte = abre(arquivo, texto);
  const eol = texto.includes('\r\n') ? '\r\n' : '\n';
  const trocas = [];
  const conta = { import: 0, dividido: 0, tipo: 0, jest: 0, dinamico: 0 };
  const trocaLiteral = (lit, alvo) =>
    trocas.push([lit.getStart(), lit.getEnd(), `${cita(lit)}${especificador(arquivo, lit.text, alvo)}${cita(lit)}`]);
  const unico = (mod) => {
    if (!MAPA[mod]['*']) throw new Error(`${arquivo}: importa ${mod} inteiro, e os nomes dele vão para lugares diferentes`);
    return destino(arquivo, mod, '*');
  };

  const visita = (no) => {
    if ((ts.isImportDeclaration(no) || ts.isExportDeclaration(no)) && no.moduleSpecifier) {
      const mod = modulo(arquivo, no.moduleSpecifier.text);
      if (MAPA[mod]) declaracao(no, mod);
      return;
    }
    if (ts.isImportTypeNode(no) && ts.isLiteralTypeNode(no.argument)) {
      const lit = no.argument.literal;
      const mod = modulo(arquivo, lit.text);
      if (MAPA[mod]) {
        const nome = no.qualifier ? no.qualifier.getText().split('.')[0] : null;
        const alvo = nome ? destino(arquivo, mod, nome) : unico(mod);
        if (alvo !== mod) { trocaLiteral(lit, alvo); conta.tipo++; }
      }
    }
    const lit = literalDeChamada(no);
    const mod = lit && modulo(arquivo, lit.text);
    if (mod && MAPA[mod]) {
      trocaLiteral(lit, unico(mod));
      conta[no.expression.getText().startsWith('jest') ? 'jest' : 'dinamico']++;
    }
    ts.forEachChild(no, visita);
  };

  const declaracao = (decl, mod) => {
    const els = nomeados(decl);
    if (!els) { trocaLiteral(decl.moduleSpecifier, unico(mod)); conta.import++; return; }
    const grupos = new Map();
    for (const el of els) {
      const alvo = destino(arquivo, mod, nomeDe(el));
      grupos.set(alvo, [...(grupos.get(alvo) ?? []), el]);
    }
    if (grupos.size === 1) {
      const [alvo] = grupos.keys();
      if (alvo !== mod) { trocaLiteral(decl.moduleSpecifier, alvo); conta.import++; }
      return;
    }
    if (/\/[/*]/.test(decl.getText().replace(decl.moduleSpecifier.getText(), ''))) throw new Error(`${arquivo}: comentário dentro do import de ${mod}`);
    const q = cita(decl.moduleSpecifier);
    const verbo = ts.isExportDeclaration(decl) ? 'export' : 'import';
    const linhas = [...grupos].map(([alvo, lista]) => {
      const tipo = soTipo(decl) || lista.every((el) => el.isTypeOnly || MAPA[mod][nomeDe(el)]?.tipo);
      const nomes = lista.map((el) => (tipo ? el.getText().replace(/^type\s+/, '') : el.getText())).join(', ');
      const de = alvo === mod ? decl.moduleSpecifier.text : especificador(arquivo, decl.moduleSpecifier.text, alvo);
      return `${verbo}${tipo ? ' type' : ''} { ${nomes} } from ${q}${de}${q};`;
    });
    trocas.push([decl.getStart(), decl.getEnd(), linhas.join(eol)]);
    conta.dividido++;
  };

  visita(fonte);
  let novo = texto;
  for (const [ini, fim, por] of trocas.sort((a, b) => b[0] - a[0])) novo = novo.slice(0, ini) + por + novo.slice(fim);
  return { texto: novo, conta };
}

/**
 * O arquivo sem a origem dos imports: o conjunto dos nomes importados, cada um com o módulo já traduzido pelo mapa, e o resto do
 * texto com os imports fora. Duas versões com a mesma forma só diferem em de onde importam.
 */
export function forma(arquivo, texto) {
  const fonte = abre(arquivo, texto);
  const nomes = [];
  const cortes = [];
  const visita = (no) => {
    if ((ts.isImportDeclaration(no) || ts.isExportDeclaration(no)) && no.moduleSpecifier) {
      const mod = modulo(arquivo, no.moduleSpecifier.text) ?? no.moduleSpecifier.text;
      const verbo = ts.isExportDeclaration(no) ? 'export' : 'import';
      const els = nomeados(no);
      if (els) for (const el of els) nomes.push(`${verbo} ${destino(arquivo, mod, nomeDe(el))} ${nomeDe(el)} ${el.name.text}`);
      else nomes.push(`${verbo} ${MAPA[mod] ? destino(arquivo, mod, '*') : mod} ${(no.importClause ?? no.exportClause)?.getText() ?? '*'}`);
      cortes.push([no.getStart(), no.getEnd(), '']);
      return;
    }
    const lit = ts.isImportTypeNode(no) && ts.isLiteralTypeNode(no.argument) ? no.argument.literal : literalDeChamada(no);
    const mod = lit && modulo(arquivo, lit.text);
    if (mod) {
      const nome = ts.isImportTypeNode(no) && no.qualifier ? no.qualifier.getText().split('.')[0] : '*';
      cortes.push([lit.getStart(), lit.getEnd(), `«${destino(arquivo, mod, nome)}»`]);
    }
    ts.forEachChild(no, visita);
  };
  visita(fonte);
  let resto = texto;
  for (const [ini, fim, por] of cortes.sort((a, b) => b[0] - a[0])) resto = resto.slice(0, ini) + por + resto.slice(fim);
  return { nomes: nomes.sort(), resto: resto.replace(/\r\n/g, '\n').replace(/\n{2,}/g, '\n') };
}

const git = (...args) => execFileSync('git', args, { cwd: RAIZ, encoding: 'utf8', maxBuffer: 1 << 28 });
const codigo = (arquivo) => /\.(ts|js|mjs|cjs)$/.test(arquivo) && !arquivo.endsWith('.d.ts');
const le = (arquivo) => readFileSync(path.join(RAIZ, arquivo), 'utf8');

function trocar(escrever) {
  const total = { arquivos: 0, import: 0, dividido: 0, tipo: 0, jest: 0, dinamico: 0 };
  const zonas = {};
  for (const arquivo of git('ls-files', '-co', '--exclude-standard', 'server').split('\n').filter(codigo)) {
    if (!existsSync(path.join(RAIZ, arquivo)) || PONTES_INTEIRAS.includes(arquivo)) continue;
    const texto = le(arquivo);
    const { texto: novo, conta } = reescrever(arquivo, texto);
    if (novo === texto) continue;
    total.arquivos++;
    for (const [k, v] of Object.entries(conta)) total[k] += v;
    const zona = arquivo.split('/').slice(2, arquivo.startsWith(FEATURES) ? 4 : 3).join('/');
    zonas[zona] = (zonas[zona] ?? 0) + 1;
    if (escrever) writeFileSync(path.join(RAIZ, arquivo), novo);
  }
  if (escrever) tirarPontes();
  console.log(JSON.stringify({ gravou: escrever, ...total, zonas }, null, 1));
}

function tirarPontes() {
  for (const ponte of PONTES_INTEIRAS.filter((p) => existsSync(path.join(RAIZ, p)))) {
    const linhas = le(ponte).split(/\r?\n/).filter((l) => l.trim() && !/^\s*(\/\*|\*|\/\/)/.test(l));
    if (!linhas.every((l) => /^export .* from '/.test(l))) throw new Error(`${ponte} deixou de ser ponte: tem código próprio`);
    unlinkSync(path.join(RAIZ, ponte));
  }
  const escopo = le(PONTE_DO_ESCOPO);
  const limpo = escopo.replace(/(^export .*\/\/ F2: ponte, sai com os importadores\r?\n)+(\r?\n)?/m, '');
  if (limpo !== escopo) writeFileSync(path.join(RAIZ, PONTE_DO_ESCOPO), limpo);
}

function conferir(ref) {
  const mudados = git('diff', '--name-status', '--no-renames', ref, '--', 'server').split('\n').filter(Boolean).map((l) => l.split('\t'));
  const ler = [];
  const ruins = [];
  let iguais = 0;
  for (const [estado, arquivo] of mudados) {
    if (estado === 'D' && PONTES_INTEIRAS.includes(arquivo)) continue;
    if (estado !== 'M' || !codigo(arquivo) || arquivo === PONTE_DO_ESCOPO) { ler.push(`${estado} ${arquivo}`); continue; }
    const antes = forma(arquivo, git('show', `${ref}:${arquivo}`));
    const depois = forma(arquivo, le(arquivo));
    if (JSON.stringify(antes) === JSON.stringify(depois)) iguais++;
    else ruins.push(arquivo);
  }
  console.log(JSON.stringify({ soImport: iguais, mudouMaisQueImport: ruins, lerAMao: ler }, null, 1));
  if (ruins.length) process.exitCode = 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [modo, ref] = process.argv.slice(2);
  if (modo === '--conferir' && ref) conferir(ref);
  else if (!modo || modo === '--escrever') trocar(modo === '--escrever');
  else { console.error('uso: node scripts/importadores-platform.mjs [--escrever | --conferir <ref>]'); process.exitCode = 2; }
}
