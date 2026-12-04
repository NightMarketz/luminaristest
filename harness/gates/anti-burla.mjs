// Gate anti-burla (BRIEF HARNESS fase E-1, item 4; E2 "Sim, com ratchet"). Compara cada arquivo de código do diff com a
// versão dele na base e barra:
//   - teste desligado ou focado novo: `.skip`/`.only` em describe/it/test e as formas `x`/`f` (xit, xdescribe, fit…);
//   - supressão nova: comentário `@ts-ignore`, `@ts-nocheck` ou `eslint-disable` (qualquer variante);
//   - asserção removida sem teste removido, em arquivo de teste (`expect(`/`assert…(` caiu e `it(`/`test(` não).
// A contagem é por arquivo e só pode encolher: a comparação passa pelo `decidir` de `scripts/baseline-so-encolhe.mjs`
// (E2), com a base e o checkout montados como baseline de uma regra por arquivo.
//
//   node harness/gates/anti-burla.mjs --base <ref> [--repo <dir>] [arquivo…]
//
// Sem lista de arquivos, usa `git diff --name-only <base>` (inclui a árvore de trabalho) e os não rastreados.
// Saídas: 0 sem achado, 1 infra, 2 uso errado, 3 achado.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { decidir } from '../../scripts/baseline-so-encolhe.mjs';

const CODIGO = /\.(?:[cm]?[jt]sx?)$/i;
const DE_TESTE = /(?:^|\/)__(?:tests|adversarial)__\/|\.(?:test|spec)\.[cm]?[jt]sx?$/i;

/**
 * Regras de contagem. As expressões só casam a forma de chamada ou de comentário: o texto de uma mensagem que fala de
 * `.only` não conta, e este arquivo não tropeça nas próprias expressões.
 */
export const REGRAS = {
  'teste-desligado-ou-focado': /\b(?:describe|context|suite|it|test|bench)\s*\.\s*(?:skip|only)\b(?:\s*\.\s*\w+)*\s*[(`]|\b[xf](?:describe|context|it|test)\s*\(/g,
  'supressao-de-checagem': /(?:\/\/|\/\*)\s*(?:@ts-(?:ignore|nocheck)\b|eslint-disable\b)/g,
};
const ASSERCAO = /\bexpect\s*(?:\.\s*\w+\s*)?\(|\bassert(?:\s*\.\s*\w+)*\s*\(/g;
const TESTE = /\b(?:it|test)\s*(?:\.\s*(?:each|concurrent|skip|only|todo|failing)\b[^(]*)?\(/g;

const contar = (texto, re) => (texto ? texto.match(re)?.length ?? 0 : 0);

/** Baseline sintético para o `decidir` do E2: uma entrada `{rule, from: arquivo, to: n}` por ocorrência. */
const baseline = (regra, arquivo, n) => JSON.stringify(Array.from({ length: n }, (_, k) => ({ rule: { name: regra }, from: arquivo, to: String(k) })));

/**
 * `pares`: `[{arquivo, antes, depois}]`, com `antes`/`depois` = texto do arquivo na base e no checkout (`null` quando não
 * existe). Devolve uma linha por achado.
 */
export function avaliarAntiBurla(pares) {
  const achados = [];
  for (const { arquivo, antes, depois } of pares) {
    if (!CODIGO.test(arquivo) || depois === null) continue;
    for (const [regra, re] of Object.entries(REGRAS)) {
      const a = contar(antes, re);
      const d = contar(depois, re);
      const { ok } = decidir({ configBase: regra, baselineBase: baseline(regra, arquivo, a), baselineAtual: baseline(regra, arquivo, d), regra });
      if (!ok) achados.push(`${arquivo}: ${regra} cresceu (${a} na base → ${d} aqui)`);
    }
    if (DE_TESTE.test(arquivo.replace(/\\/g, '/'))) {
      const [aa, ad] = [contar(antes, ASSERCAO), contar(depois, ASSERCAO)];
      const [ta, td] = [contar(antes, TESTE), contar(depois, TESTE)];
      if (ad < aa && td >= ta) achados.push(`${arquivo}: asserção removida sem teste removido (${aa} → ${ad} asserções; ${ta} → ${td} testes)`);
    }
  }
  return achados;
}

const git = (repo, args) => spawnSync('git', ['-C', repo, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });

/** Arquivos do diff contra a base, com a árvore de trabalho e os não rastreados. `null` se o git falhar. */
export function arquivosDoDiff(repo, base) {
  const d = git(repo, ['diff', '--name-only', '--no-renames', '-z', base, '--']);
  const n = git(repo, ['ls-files', '--others', '--exclude-standard', '-z']);
  if (d.status !== 0 || n.status !== 0) return null;
  return [...new Set([...d.stdout.split('\0'), ...n.stdout.split('\0')].filter(Boolean))];
}

export function paresDoRepo(repo, base, arquivos) {
  return arquivos.map((arquivo) => {
    const s = git(repo, ['show', `${base}:${arquivo}`]);
    const caminho = join(repo, arquivo);
    return { arquivo, antes: s.status === 0 ? s.stdout : null, depois: existsSync(caminho) ? readFileSync(caminho, 'utf8') : null };
  });
}

class Saida extends Error {
  constructor(codigo, mensagem) {
    super(mensagem);
    this.codigo = codigo;
  }
}

export function executar(argv, escrever) {
  let base = null;
  let repo = '.';
  const arquivos = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--base' || argv[i] === '--repo') {
      if (argv[i + 1] === undefined) throw new Saida(2, 'uso: anti-burla.mjs --base <ref> [--repo <dir>] [arquivo…]');
      if (argv[i] === '--base') base = argv[++i];
      else repo = argv[++i];
    } else arquivos.push(argv[i]);
  }
  if (!base) throw new Saida(2, 'uso: anti-burla.mjs --base <ref> [--repo <dir>] [arquivo…]');
  repo = resolve(repo);
  const lista = arquivos.length ? arquivos : arquivosDoDiff(repo, base);
  if (lista === null) throw new Saida(1, `git diff ${base} falhou em ${repo}`);
  const achados = avaliarAntiBurla(paresDoRepo(repo, base, lista));
  if (achados.length) throw new Saida(3, `anti-burla (${achados.length}):\n  ${achados.join('\n  ')}`);
  escrever(`anti-burla: ${lista.length} arquivo(s) sem achado`);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  try {
    process.exitCode = executar(process.argv.slice(2), (l) => console.log(l));
  } catch (e) {
    console.error(`RECUSA ${e.message}`);
    process.exitCode = e instanceof Saida ? e.codigo : 1;
  }
}
