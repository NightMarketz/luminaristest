// Property-based nos invariantes dos críticos (E-2 item 9), como mais uma regra do ratchet (regras.mjs): o módulo antigo
// sem propriedade fica no baseline, que só encolhe; o novo entra com o seu teste.
// Módulo de invariante = arquivo de produção do server, crítico (harness/criticos.json), que exporta função e está numa
// pasta models/ (regra de domínio) ou é crítico por conversão de dinheiro em centavos.
// Tem propriedade quando algum teste do server o importa por caminho relativo, importa o fast-check e chama property().
// Limites: invariante novo dentro de módulo já no baseline não é cobrado; invariante fora desses lugares não é visto;
// import por barril não conta; o gate não julga se a propriedade assere o invariante (revisão); o my-app não declara o
// fast-check e fica de fora.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join, posix } from 'node:path';
import { globToRegex } from '../../scripts/paralelo.mjs';
import { semComentarios } from './vcr-adapters.mjs';

const TESTE = /(^|\/)__tests__\/|\.(test|spec)\.ts$/;
const EXPORTA_FUNCAO = /^export\s+(default\s+)?(async\s+)?function\b|^export\s+const\s+\w+[^=\n]*=\s*(async\s*)?(\(|<|\w+\s*=>)/m;
const IMPORT = /\bimport\s+(type\s+)?(?:[^;'"]*?\sfrom\s*)?['"]([^'"]+)['"]|\b(?:require|import)\s*\(\s*['"]([^'"]+)['"]\s*\)/g;

const importados = (texto) => [...texto.matchAll(IMPORT)].filter((m) => !m[1]).map((m) => m[2] ?? m[3]);

/** Caminhos que algum teste property-based importa. `arquivos`: Map caminho → texto. */
export function comPropriedade(arquivos) {
  const saida = new Set();
  for (const [caminho, bruto] of arquivos) {
    if (!TESTE.test(caminho)) continue;
    const texto = semComentarios(bruto);
    const modulos = importados(texto);
    if (!modulos.includes('fast-check') || !/\.(property|asyncProperty)\s*\(/.test(texto)) continue;
    for (const m of modulos.filter((x) => x.startsWith('.'))) {
      const alvo = posix.join(posix.dirname(caminho), m);
      for (const c of [alvo, `${alvo}.ts`, `${alvo}/index.ts`]) saida.add(c);
    }
  }
  return saida;
}

/** Módulos de invariante sem propriedade, em ordem. `criticos`: as entradas do criticos.json. */
export function semPropriedade(arquivos, criticos) {
  const criticosRe = criticos.map((e) => ({ re: globToRegex(e.glob), dinheiro: e.motivo.startsWith('conversão de dinheiro') }));
  const cobertos = comPropriedade(arquivos);
  return [...arquivos]
    .filter(([caminho, texto]) => {
      if (!caminho.startsWith('server/src/') || !caminho.endsWith('.ts') || caminho.endsWith('.d.ts') || TESTE.test(caminho)) return false;
      const casam = criticosRe.filter((c) => c.re.test(caminho));
      if (!casam.length || !(caminho.includes('/models/') || casam.some((c) => c.dinheiro))) return false;
      return EXPORTA_FUNCAO.test(semComentarios(texto)) && !cobertos.has(caminho);
    })
    .map(([caminho]) => caminho)
    .sort();
}

/** Entradas no formato de baseline do ratchet. */
export function entradasSemPropriedade(nome, raiz) {
  const lista = execFileSync('git', ['-C', raiz, '-c', 'core.quotepath=false', 'ls-files', '--cached', '--others', '--exclude-standard', '--', 'server/src'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const arquivos = new Map(
    lista.split('\n').filter((c) => c.endsWith('.ts') && existsSync(join(raiz, c))).map((c) => [c, readFileSync(join(raiz, c), 'utf8')]),
  );
  if (!arquivos.size) throw new Error(`${nome}: nenhum arquivo lido em server/src`);
  const { entradas } = JSON.parse(readFileSync(join(raiz, 'harness/criticos.json'), 'utf8'));
  return semPropriedade(arquivos, entradas).map((from) => ({
    rule: { name: nome }, from, to: '#1', linha: 1,
    mensagem: 'módulo de invariante crítico sem teste property-based (fast-check) que o importe',
  }));
}
