// Papéis do front (BRIEF HARNESS-COBERTURA-FRONT §2.1 e §2.2): o que fica fora da cobertura, e por qual prova, e que regra
// vale para o resto. A lista é dado (front-cobertura.json); os predicados só negam: na dúvida, o arquivo é medido.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { globToRegex } from '../../scripts/paralelo.mjs';

export const CONFIG = 'harness/gates/front-cobertura.json';

// comentário vira só as quebras de linha dele, para o número das linhas não andar
export const semComentariosNasLinhas = (texto) =>
  texto.replace(/("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (m, cadeia) => cadeia ?? m.replace(/[^\n]/g, ''));

const IMPORT_DE_VALOR = /^\s*import\s+(?!type\s)/m;
const REEXPORTA = /^\s*export\s+(\*|\{)[^;]*?\sfrom\s*['"]/m;
const EXPRESSAO_SOLTA = /^(?!(?:import|export|type|interface|declare)\b)[\w$]+(\.[\w$]+)*\s*[(=]/m;

/** Sem `const`, `let`, `var`, `function`, `class`, `enum`, import de valor, reexport de valor nem expressão solta. */
export function soTipos(texto, caminho = '') {
  if (caminho.endsWith('.d.ts')) return true;
  const codigo = semComentariosNasLinhas(texto);
  if (/\b(const|let|var|function|class|enum)\b|^\s*export\s+default\s+(?!interface\b)/m.test(codigo)) return false;
  return !IMPORT_DE_VALOR.test(codigo) && !REEXPORTA.test(codigo) && !EXPRESSAO_SOLTA.test(codigo);
}

/** `index.ts(x)` cujo conteúdo são só `export … from`. */
export function barril(texto, caminho) {
  if (!/(^|\/)index\.tsx?$/.test(caminho)) return false;
  const codigo = semComentariosNasLinhas(texto).replace(/^\s*['"]use \w+['"];?/, '');
  const reexport = /\bexport\s+(?:type\s+)?(?:\*(?:\s+as\s+[\w$]+)?|\{[^}]*\})\s*from\s*['"][^'"]+['"]\s*;?/g;
  return reexport.test(codigo) && codigo.replace(reexport, '').trim() === '';
}

// hook, desvio, laço, `.map`, e função cujo corpo faz mais que devolver
const DECIDE = [
  /\buse[A-Z]\w*\s*(<[^>(]*>)?\(/,
  /\b(if|switch|for|while)\s*\(|\bdo\s*\{/,
  /&&|\|\||\?\?|\?\./,
  /\?(?![.?:)])/,
  /\.(map|flatMap|forEach|filter|reduce)\s*\(/,
  /=>\s*\{(?!\s*return\b)/,
  /\)\s*(:\s*[\w.<>[\] |]+?)?\s*\{(?!\s*return\b)/,
];

/** Desenha e não decide. */
export function soVisual(texto) {
  const codigo = semComentariosNasLinhas(texto);
  return !DECIDE.some((re) => re.test(codigo));
}

const PREDICADOS = { soTipos, barril, soVisual };

// o globToRegex não conhece a classe `[A-Z]`, de que o papel hook precisa
export const regexDe = (glob) => new RegExp(globToRegex(glob.replaceAll('[A-Z]', '\u0001')).source.replaceAll('\u0001', '[A-Z]'));
const casa = (globs, caminho) => globs.some((g) => regexDe(g).test(caminho));

const textos = (v) => Array.isArray(v) && v.every((s) => typeof s === 'string' && s);
const soChaves = (o, chaves) => Boolean(o) && typeof o === 'object' && Object.keys(o).every((k) => chaves.includes(k));

const foraValida = (f) => soChaves(f, ['nome', 'motivo', 'globs', 'predicado'])
  && ['teste', 'gerado', 'so-tipos', 'barril', 'so-visual'].includes(f.nome) && Boolean(f.motivo)
  && (f.globs === undefined ? f.predicado in PREDICADOS : textos(f.globs) && f.predicado === undefined);

const papelValido = (p) => soChaves(p, ['papel', 'globs', 'regra'])
  && ['hook', 'logica', 'pagina', 'componente'].includes(p.papel) && textos(p.globs) && ['teste-direto', 'alcance'].includes(p.regra);

/** Mesma forma do `harness/schemas/front-cobertura.ts`, sem dependência. Lança com o motivo. */
export function validarConfig(c) {
  const valido = soChaves(c, ['versao', 'escopo', 'fora', 'soVisual', 'papeis']) && c.versao === 1
    && textos(c.escopo) && textos(c.soVisual)
    && Array.isArray(c.fora) && c.fora.every(foraValida)
    && Array.isArray(c.papeis) && c.papeis.every(papelValido);
  if (!valido) throw new Error(`${CONFIG} fora da forma esperada (harness/schemas/front-cobertura.ts)`);
  return c;
}

export const lerConfig = (raiz = fileURLToPath(new URL('../..', import.meta.url))) =>
  validarConfig(JSON.parse(readFileSync(join(raiz, CONFIG), 'utf8')));

let padrao;
const configPadrao = () => (padrao ??= lerConfig());

function excluido(regra, caminho, texto, config) {
  if (regra.globs) return casa(regra.globs, caminho);
  if (texto === undefined) return false;
  if (regra.predicado === 'soVisual' && !casa(config.soVisual, caminho)) return false;
  return PREDICADOS[regra.predicado](texto, caminho);
}

/**
 * `null` = fora do escopo. Sem o texto, só os globs excluem.
 * @returns {{medido:true, papel:string, regra:'teste-direto'|'alcance'} | {medido:false, fora:string, motivo:string} | null}
 */
export function classificarFront(caminho, texto, config = configPadrao()) {
  if (!casa(config.escopo, caminho)) return null;
  const fora = config.fora.find((f) => excluido(f, caminho, texto, config));
  if (fora) return { medido: false, fora: fora.nome, motivo: fora.motivo };
  const papel = config.papeis.find((p) => casa(p.globs, caminho));
  return papel ? { medido: true, papel: papel.papel, regra: papel.regra } : null;
}

/** Arquivos listados em `soVisual` que decidem: o gate reprova. `arquivos`: Map caminho → texto. */
export const soVisualQueDecide = (arquivos, config = configPadrao()) =>
  [...arquivos].filter(([c, t]) => casa(config.soVisual, c) && !soVisual(t)).map(([c]) => c).sort();
