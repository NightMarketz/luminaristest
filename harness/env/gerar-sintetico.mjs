// Ambiente sintético (BRIEF HARNESS fase D, item 6): gera `server/.env` e `my-app/.env.local` a partir dos
// `.env.example`, com chaves de teste. Nunca lê o arquivo de destino: só pergunta se ele existe.
//
//   node harness/env/gerar-sintetico.mjs [--raiz <dir>] [--forcar]
//
// Saídas: 0 gerou, 1 recusa (destino existe, exemplo ausente ou falha de disco), 2 uso errado.
import { randomBytes } from 'node:crypto';
import { lstatSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ARQUIVOS = [
  { exemplo: 'server/.env.example', destino: 'server/.env' },
  { exemplo: 'my-app/.env.example', destino: 'my-app/.env.local' },
];

// Cumpre a política de senha: maiúscula, minúscula e número.
function senhaDeTeste() {
  return `Sint-9aA-${randomBytes(12).toString('hex')}`;
}

// As chaves que no exemplo são só um marcador de segredo. O resto é copiado do exemplo, que é versionado.
const CHAVES_DE_TESTE = {
  JWT_SECRET: () => `sintetico-${randomBytes(32).toString('hex')}`,
  OPENAI_API_KEY: () => 'ci-dummy-openai-key',
  SEED_ADMIN_PASSWORD: senhaDeTeste,
  SEED_ACCOUNTING_PASSWORD: senhaDeTeste,
};

/** O texto do arquivo gerado: mantém comentários e ordem, tira o comentário de fim de linha e troca os segredos. */
export function sintetizar(exemplo) {
  const linhas = exemplo.replace(/\r\n/g, '\n').split('\n').map((linha) => {
    // a única chave de teste que o exemplo traz comentada (vazia, ela venceria a variável exportada)
    if (linha === '# SEED_ACCOUNTING_PASSWORD=') return `SEED_ACCOUNTING_PASSWORD=${CHAVES_DE_TESTE.SEED_ACCOUNTING_PASSWORD()}`;
    const par = /^([A-Z][A-Z0-9_]*)=(.*)$/.exec(linha);
    if (!par) return linha;
    const [, chave, bruto] = par;
    if (Object.hasOwn(CHAVES_DE_TESTE, chave)) return `${chave}=${CHAVES_DE_TESTE[chave]()}`;
    const valor = /^\s*["']/.test(bruto) ? bruto : bruto.replace(/(^|\s)#.*$/, '');
    return `${chave}=${valor.trim()}`;
  });
  return `# Gerado por harness/env/gerar-sintetico.mjs: valores de teste, sem segredo real.\n${linhas.join('\n')}`;
}

function existe(caminho) {
  try {
    lstatSync(caminho);
    return true;
  } catch (e) {
    if (e.code === 'ENOENT') return false;
    throw e;
  }
}

export function executar(argv, escrever, raizPadrao = fileURLToPath(new URL('../..', import.meta.url))) {
  let raiz = raizPadrao;
  let forcar = false;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--forcar') forcar = true;
    else if (argv[i] === '--raiz' && argv[i + 1] && !argv[i + 1].startsWith('--')) raiz = argv[++i];
    else {
      escrever('uso: node harness/env/gerar-sintetico.mjs [--raiz <dir>] [--forcar]');
      return 2;
    }
  }
  raiz = resolve(raiz);
  try {
    // tudo é conferido e lido antes da primeira escrita: recusa não deixa o ambiente pela metade
    const ocupados = ARQUIVOS.filter((a) => existe(join(raiz, a.destino))).map((a) => a.destino);
    if (ocupados.length > 0 && !forcar) {
      escrever(`RECUSA já existe: ${ocupados.join(', ')} (use --forcar para sobrescrever)`);
      return 1;
    }
    const prontos = ARQUIVOS.map((a) => ({ ...a, texto: sintetizar(readFileSync(join(raiz, a.exemplo), 'utf8')) }));
    for (const a of prontos) {
      const destino = join(raiz, a.destino);
      // apaga e recria: se o destino for um link, o alvo dele não é sobrescrito
      if (forcar) rmSync(destino, { force: true });
      writeFileSync(destino, a.texto, { flag: 'wx', mode: 0o600 });
      escrever(`gerado: ${a.destino}`);
    }
    return 0;
  } catch (e) {
    escrever(`RECUSA ${e.message}`);
    return 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  process.exitCode = executar(process.argv.slice(2), (l) => console.log(l));
}
