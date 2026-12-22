// Corpo das respostas de erro da API na evidência do runbook (L-20261209-052632-f8dd). Sem isto, um 400 deixava na
// pasta só o print: a mensagem de validação ficava no stdout, ou em lugar nenhum sem `netFile`.
// A pasta de evidência é versionada: só entram método, caminho, status e o corpo da resposta, nunca cabeçalhos, e o
// corpo é limpo ANTES de cortar (cortar primeiro pode deixar metade de um segredo sem o fecho que o identifica).
import fs from 'node:fs';
import path from 'node:path';

export const ARQUIVO_ERROS = 'erros-api.txt';
const LIMITE = 2000;
const NOME = 'password|senha|token|secret|cookie|authorization|api[-_]?key|session';
const CHAVE = new RegExp(NOME, 'i');
const PAR = new RegExp(`((?:${NOME})[\\w-]*["']?\\s*[:=]\\s*)("[^"]*"?|'[^']*'?|(?:Bearer|Basic)\\s+[^\\s,;&]+|[^\\s,;&}<]+)`, 'gi');
const SOLTO = /\b(?:Bearer|Basic)\s+[\w.~+/=-]{8,}|\beyJ[\w-]+\.[\w-]+\.[\w-]*/g;

export function limpar(texto, segredos = []) {
  const literais = (s) => segredos.filter(Boolean).reduce((t, v) => t.split(v).join('<redigido>'), s);
  const solto = (s) => literais(s).replace(SOLTO, '<redigido>');
  try {
    return JSON.stringify(JSON.parse(texto), (k, v) => (CHAVE.test(k) ? '<redigido>' : typeof v === 'string' ? solto(v) : v));
  } catch {
    return solto(texto).replace(PAR, '$1<redigido>');
  }
}

export function registrarErro(pasta, { metodo, url, status, corpo }, segredos) {
  if (status < 400) return;
  const limpo = limpar(corpo, segredos).replace(/\s+/g, ' ');
  const cortado = limpo.length > LIMITE ? `${limpo.slice(0, LIMITE)} …(cortado)` : limpo;
  fs.appendFileSync(path.join(pasta, ARQUIVO_ERROS), `${metodo} ${limpar(url, segredos)} -> ${status}\n   res: ${cortado}\n`, 'utf8');
}
