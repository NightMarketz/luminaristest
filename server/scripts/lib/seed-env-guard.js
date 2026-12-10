/**
 * Trava dos seeds de `server/scripts/`: só rodam em ambiente de desenvolvimento, contra o banco do repositório.
 * Os seeds gravam direto pelo Prisma, sem policy nem motor de regras; rodar um deles no lugar errado apaga ou
 * suja dado real. Lacuna L-20261202-002836-23cb (dono, chat, 01/12/2026: "Fail-closed no #1469").
 *
 * Recusa (exit 2, mensagem no stderr) quando:
 *   1. `NODE_ENV` não está definido no processo nem em `server/.env`, ou alguma fonte que o define diz outra coisa
 *      que não `development` ou `test`. O cliente Prisma só carrega o `server/.env` depois do `require`, então a
 *      trava lê o arquivo por conta própria, antes de qualquer `require` do seed.
 *   2. O banco-alvo não é um arquivo dentro de `server/`. O alvo é o `DATABASE_URL` do processo; sem ele, o de
 *      `server/.env` (mesma precedência do cliente Prisma). Arquivo fora de `server/` só com
 *      `--confirma-banco=<caminho do arquivo>`; URL que não é `file:` é sempre recusada.
 *
 * Só usa módulos do Node: o teste-guarda (`scripts/seeds-trava-producao.test.mjs`) roda sem `npm ci`.
 */
const fs = require('fs');
const path = require('path');

const PERMITIDOS = ['development', 'test'];
const SERVER_DIR = path.resolve(__dirname, '..', '..');
const FLAG = '--confirma-banco=';

/**
 * Todas as definições de `chave` no texto de um `.env`, na ordem do arquivo. Linha que cita a chave e não tem a
 * forma `CHAVE=valor` volta crua: o chamador a trata como valor não permitido, nunca como ausência.
 */
function definicoes(texto, chave) {
  const valores = [];
  for (const linha of texto.split(/\r?\n/)) {
    const m = linha.match(/^\s*(?:export\s+)?([\w.-]+)(.*)$/);
    if (!m || m[1] !== chave) continue;
    const atribuicao = m[2].match(/^(?:\s*=\s*|:\s+)(.*)$/);
    if (!atribuicao) {
      valores.push(m[2].trim());
      continue;
    }
    const bruto = atribuicao[1].trim();
    const entreAspas = bruto.match(/^(['"`])((?:(?!\1).)*)\1/);
    valores.push(entreAspas ? entreAspas[2] : bruto.replace(/\s+#.*$/, '').trim());
  }
  return valores;
}

/** Caminho absoluto do arquivo SQLite de uma URL `file:`; `null` quando a URL não é `file:`. */
function arquivoDoBanco(url, serverDir) {
  if (!/^file:/i.test(url)) return null;
  const caminho = url.slice('file:'.length).replace(/\?.*$/, '');
  // Caminho relativo de SQLite é resolvido a partir da pasta do schema (`server/prisma`).
  return path.resolve(serverDir, 'prisma', caminho);
}

function dentroDe(dir, alvo) {
  const rel = path.relative(dir, alvo);
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
}

function mesmoArquivo(a, b) {
  const [x, y] = [path.resolve(a), path.resolve(b)];
  return process.platform === 'win32' ? x.toLowerCase() === y.toLowerCase() : x === y;
}

/** Host de uma URL de servidor, sem usuário nem senha, para a mensagem de recusa. */
function semCredencial(url) {
  try {
    const u = new URL(url);
    return `${u.protocol}//${u.host}`;
  } catch {
    return '(URL ilegível)';
  }
}

/** Motivo da recusa, ou `null` quando o seed pode rodar. */
function motivoDaRecusa({ env, argv, serverDir }) {
  let dotenv = '';
  try {
    dotenv = fs.readFileSync(path.join(serverDir, '.env'), 'utf8');
  } catch (erro) {
    if (erro.code !== 'ENOENT') return `não consegui ler server/.env (${erro.code}).`;
  }

  const nodeEnvs = [
    ...(env.NODE_ENV !== undefined ? [{ valor: env.NODE_ENV, fonte: 'processo' }] : []),
    ...definicoes(dotenv, 'NODE_ENV').map((valor) => ({ valor, fonte: 'server/.env' })),
  ];
  if (nodeEnvs.length === 0) {
    return 'NODE_ENV não está definido no processo nem em server/.env. Este seed só roda com NODE_ENV=development ou NODE_ENV=test.';
  }
  const fora = nodeEnvs.find((d) => !PERMITIDOS.includes(d.valor));
  if (fora) {
    return `NODE_ENV=${fora.valor} (${fora.fonte}). Este seed só roda com NODE_ENV=development ou NODE_ENV=test, e não roda em produção.`;
  }

  const urls = env.DATABASE_URL !== undefined ? [env.DATABASE_URL] : definicoes(dotenv, 'DATABASE_URL');
  if (urls.length === 0) return 'DATABASE_URL não está definido no processo nem em server/.env: não sei qual é o banco-alvo.';
  const confirmados = argv.filter((a) => a.startsWith(FLAG)).map((a) => a.slice(FLAG.length));
  for (const url of urls) {
    const arquivo = arquivoDoBanco(url, serverDir);
    if (arquivo === null) return `o banco-alvo não é um arquivo SQLite (${semCredencial(url)}). Este seed só grava em banco file:.`;
    if (dentroDe(serverDir, arquivo)) continue;
    if (confirmados.some((c) => c !== '' && mesmoArquivo(c, arquivo))) continue;
    return `o banco-alvo está fora de server/: ${arquivo}. Para rodar contra ele, repita o comando com ${FLAG}${arquivo}`;
  }
  return null;
}

/** Primeira instrução do seed, antes de qualquer `require` que abra o banco. */
function exigirAmbienteDeSeed(nomeDoSeed) {
  const motivo = motivoDaRecusa({ env: process.env, argv: process.argv.slice(2), serverDir: SERVER_DIR });
  if (motivo === null) return;
  console.error(`${nomeDoSeed} recusado: ${motivo}`);
  process.exit(2);
}

module.exports = { exigirAmbienteDeSeed };
