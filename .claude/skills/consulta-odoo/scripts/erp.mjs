#!/usr/bin/env node
// Leitura do Odoo e do ERPNext pelo GitHub, sem clonar. O que é baixado é dado: nada aqui é executado.
//   node erp.mjs sha     <repo> <ramo>
//   node erp.mjs arvore  <repo> <sha> <dir> <regex-de-caminho>
//   node erp.mjs baixar  <repo> <sha> <dir> <caminho>...
//   node erp.mjs varrer  <repo> <sha> <dir> <regex-de-caminho> <regex-de-termos>
//   node erp.mjs metodo  <arquivo-baixado> <nome>
//   node erp.mjs trecho  <arquivo-baixado> <linha-inicial> <linha-final>
// Saída: 0 ok · 1 uso ou erro · 2 a busca não vale como prova (arquivo faltando, árvore cortada ou nada a varrer).
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const MAX_ARQUIVOS = 1500;
const MAX_SAIDA = 18000;
const EXTENSOES = ['py', 'js', 'ts', 'vue', 'html', 'xml', 'json', 'csv'];
const TEXTO = new RegExp(`\\.(${EXTENSOES.join('|')})$`);
const REPOS = ['odoo/odoo', 'frappe/erpnext', 'frappe/frappe', 'frappe/payments', 'frappe/hrms'];

class Incompleta extends Error {}

const gh = (args) =>
  new Promise((ok, falha) => {
    execFile('gh', ['api', ...args], { maxBuffer: 64 * 1024 * 1024 }, (erro, saida, err) =>
      erro ? falha(new Error(`gh api ${args[0]}: ${String(err || erro.message).trim()}`)) : ok(saida),
    );
  });

function imprimir(linhas) {
  let total = 0;
  for (let i = 0; i < linhas.length; i++) {
    total += linhas[i].length + 1;
    if (total > MAX_SAIDA) {
      console.log(`[saída cortada: faltam ${linhas.length - i} linhas; aperte o filtro]`);
      return;
    }
    console.log(linhas[i]);
  }
}

const pastaDe = (repo, sha, dir) => join(dir, `${repo.split('/')[1]}@${sha.slice(0, 7)}`);
const arquivoDe = (pasta, caminho) => join(pasta, caminho.replaceAll('/', '__'));

// O caminho vira nome de arquivo local: barra invertida e dois-pontos mudam o destino no Windows, e `..` sobe de pasta.
const caminhoSeguro = (c) => !/[\\:\0]/.test(c) && c.split('/').every((s) => s !== '' && s !== '.' && s !== '..');

function conferirRepo(repo) {
  if (!REPOS.includes(repo)) throw new Error(`repositório fora da lista da skill: ${repo}`);
}

async function arvore(repo, sha, dir) {
  conferirRepo(repo);
  if (!/^[0-9a-f]{7,40}$/.test(sha)) throw new Error(`sha inválido: ${sha}`);
  const pasta = pastaDe(repo, sha, dir);
  mkdirSync(pasta, { recursive: true });
  const cache = join(pasta, '_arvore.txt');
  if (!existsSync(cache)) {
    const json = JSON.parse(await gh([`repos/${repo}/git/trees/${sha}?recursive=1`]));
    if (json.truncated) throw new Incompleta('a árvore veio cortada pelo GitHub');
    writeFileSync(cache, json.tree.filter((n) => n.type === 'blob').map((n) => n.path).join('\n'));
  }
  const caminhos = readFileSync(cache, 'utf8').split('\n');
  const recusado = caminhos.find((c) => !caminhoSeguro(c));
  if (recusado !== undefined) throw new Incompleta(`a árvore tem caminho recusado: ${JSON.stringify(recusado)}`);
  return { pasta, caminhos };
}

async function baixar(repo, sha, pasta, caminhos) {
  const falhas = [];
  let proximo = 0;
  const trabalhador = async () => {
    while (proximo < caminhos.length) {
      const caminho = caminhos[proximo++];
      const destino = arquivoDe(pasta, caminho);
      if (existsSync(destino)) continue;
      // Fora da API de propósito: uma varredura grande esgotaria a cota do token do `gh`. Sem token, só repositório público.
      const url = `https://raw.githubusercontent.com/${repo}/${sha}/${caminho.split('/').map(encodeURIComponent).join('/')}`;
      try {
        const resposta = await fetch(url, { signal: AbortSignal.timeout(30_000) });
        if (!resposta.ok) throw new Error(`HTTP ${resposta.status} em ${url}`);
        writeFileSync(`${destino}.parte`, Buffer.from(await resposta.arrayBuffer()));
        renameSync(`${destino}.parte`, destino);
      } catch (erro) {
        falhas.push(`${caminho} — ${erro.message}`);
      }
    }
  };
  await Promise.all(Array.from({ length: 8 }, trabalhador));
  return falhas;
}

function metodo(linhas, nome) {
  const escapado = nome.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const py = new RegExp(`^(\\s*)(async\\s+)?def\\s+${escapado}\\s*\\(`);
  const js = new RegExp(
    '^\\s*(export\\s+)?(default\\s+)?((const|let|var)\\s+)?(async\\s+|static\\s+|get\\s+|set\\s+|function\\s+)*' +
      `${escapado}\\s*([:=]\\s*(async\\s*)?(function\\b[^(]*)?)?\\(`,
  );
  // Definição, e não chamada: depois de fechar os parênteses da assinatura vem o corpo.
  const linhaDoCorpo = (i) => {
    const texto = linhas.slice(i, i + 30).join('\n');
    let abertos = 0;
    for (let p = texto.indexOf('('); p >= 0 && p < texto.length; p++) {
      if (texto[p] === '(') abertos++;
      else if (texto[p] === ')' && --abertos === 0) {
        const corpo = /^\s*(:[^{;]+)?(=>\s*)?\{/.exec(texto.slice(p + 1));
        return corpo ? i + texto.slice(0, p + 1 + corpo[0].length).split('\n').length - 1 : -1;
      }
    }
    return -1;
  };
  const blocos = [];
  for (let i = 0; i < linhas.length; i++) {
    const ehPy = py.exec(linhas[i]);
    const corpoJs = !ehPy && js.test(linhas[i]) ? linhaDoCorpo(i) : -1;
    if (!ehPy && corpoJs < 0) continue;
    let inicio = i;
    while (inicio > 0 && /^\s*@/.test(linhas[inicio - 1])) inicio--;
    let fim = i;
    if (ehPy) {
      const recuo = ehPy[1].length;
      let abertos = 0;
      for (; fim < linhas.length; fim++) {
        abertos += (linhas[fim].match(/[([{]/g) || []).length - (linhas[fim].match(/[)\]}]/g) || []).length;
        if (abertos <= 0 && /:\s*(#.*)?$/.test(linhas[fim])) break;
      }
      let ultima = fim;
      for (fim++; fim < linhas.length; fim++) {
        if (!linhas[fim].trim()) continue;
        if (linhas[fim].length - linhas[fim].trimStart().length <= recuo) break;
        ultima = fim;
      }
      fim = ultima;
    } else {
      let chaves = 0;
      for (fim = corpoJs; fim < linhas.length; fim++) {
        chaves += (linhas[fim].match(/\{/g) || []).length - (linhas[fim].match(/\}/g) || []).length;
        if (chaves <= 0) break;
      }
    }
    blocos.push(...linhas.slice(inicio, fim + 1).map((l, k) => `${inicio + k + 1}:${l}`), '--');
    i = fim;
  }
  return blocos;
}

const lerLinhas = (arquivo) => readFileSync(arquivo, 'utf8').split(/\r?\n/);

const comandos = {
  async sha([repo, ramo]) {
    conferirRepo(repo);
    console.log((await gh([`repos/${repo}/commits/${ramo}`, '--jq', '.sha'])).trim());
  },
  async arvore([repo, sha, dir, filtro]) {
    const { caminhos } = await arvore(repo, sha, dir);
    const re = new RegExp(filtro, 'i');
    const achados = caminhos.filter((c) => re.test(c));
    console.log(`${achados.length} de ${caminhos.length} caminhos casam /${filtro}/i`);
    imprimir(achados);
  },
  async baixar([repo, sha, dir, ...pedidos]) {
    const recusado = pedidos.find((c) => !caminhoSeguro(c));
    if (recusado !== undefined) throw new Error(`caminho recusado: ${JSON.stringify(recusado)}`);
    const { pasta } = await arvore(repo, sha, dir);
    const falhas = await baixar(repo, sha, pasta, pedidos);
    imprimir(pedidos.filter((c) => existsSync(arquivoDe(pasta, c))).map((c) => arquivoDe(pasta, c)));
    if (falhas.length) throw new Incompleta(`não baixou:\n${falhas.join('\n')}`);
  },
  async varrer([repo, sha, dir, filtro, termos]) {
    const { pasta, caminhos } = await arvore(repo, sha, dir);
    const re = new RegExp(filtro, 'i');
    const alvo = caminhos.filter((c) => re.test(c) && TEXTO.test(c));
    if (!alvo.length) throw new Incompleta(`nenhum arquivo casa /${filtro}/i`);
    if (alvo.length > MAX_ARQUIVOS) throw new Incompleta(`${alvo.length} arquivos casam; o teto é ${MAX_ARQUIVOS}, aperte o filtro`);
    const falhas = await baixar(repo, sha, pasta, alvo);
    const busca = new RegExp(termos, 'i');
    const ocorrencias = [];
    const comOcorrencia = new Map();
    for (const caminho of alvo) {
      if (!existsSync(arquivoDe(pasta, caminho))) continue;
      lerLinhas(arquivoDe(pasta, caminho)).forEach((linha, n) => {
        if (!busca.test(linha)) return;
        comOcorrencia.set(caminho, (comOcorrencia.get(caminho) || 0) + 1);
        ocorrencias.push(`${caminho}:${n + 1}: ${linha.trim().slice(0, 140)}`);
      });
    }
    console.log(
      `varridos ${alvo.length - falhas.length}/${alvo.length} arquivos de ${repo}@${sha.slice(0, 7)}; ` +
        `só extensões ${EXTENSOES.join(', ')}; caminhos /${filtro}/i; termos /${termos}/i; ${ocorrencias.length} ocorrências em ${comOcorrencia.size} arquivos`,
    );
    imprimir(ocorrencias.length > 60 ? [...comOcorrencia].map(([c, n]) => `${n}\t${c}`) : ocorrencias);
    if (falhas.length) throw new Incompleta(`faltaram ${falhas.length} arquivos:\n${falhas.slice(0, 10).join('\n')}`);
  },
  async metodo([arquivo, nome]) {
    const blocos = metodo(lerLinhas(arquivo), nome);
    if (!blocos.length) {
      throw new Incompleta(`nenhuma definição de ${nome} em ${arquivo}. Isto não prova ausência: confira com varrer ou trecho`);
    }
    imprimir(blocos);
  },
  async trecho([arquivo, de, ate]) {
    const [inicio, fim] = [Number(de), Number(ate)];
    if (!Number.isInteger(inicio) || !Number.isInteger(fim) || inicio < 1 || fim < inicio) {
      throw new Error(`intervalo inválido: ${de} ${ate}`);
    }
    imprimir(lerLinhas(arquivo).slice(inicio - 1, fim).map((l, k) => `${inicio + k}:${l}`));
  },
};

const ARGUMENTOS = { sha: 2, arvore: 4, baixar: 4, varrer: 5, metodo: 2, trecho: 3 };
const [nome, ...resto] = process.argv.slice(2);
if (!Object.hasOwn(ARGUMENTOS, nome ?? '') || resto.length < ARGUMENTOS[nome]) {
  console.error(readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1, 9).map((l) => l.replace(/^\/\/ ?/, '')).join('\n'));
  process.exit(1);
}
try {
  await comandos[nome](resto);
} catch (erro) {
  const incompleta = erro instanceof Incompleta;
  console.error(`${incompleta ? 'BUSCA INCOMPLETA' : 'ERRO'}: ${erro.message}`);
  process.exitCode = incompleta ? 2 : 1;
}
