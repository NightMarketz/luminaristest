import { lstatSync, type Stats } from 'node:fs';
import { join } from 'node:path';
import { guarda, infra } from './erros.ts';

/** `undefined` = não existe. */
function olhar(caminho: string): Stats | undefined {
  try {
    return lstatSync(caminho);
  } catch (e) {
    const { code, message } = e as NodeJS.ErrnoException;
    if (code === 'ENOENT' || code === 'ENOTDIR') return undefined;
    throw infra(`não li ${caminho}: ${message}`);
  }
}

/** Nome vazio é caminho absoluto ou barra dobrada; `:` é unidade ou fluxo do Windows, que também ignora ponto e espaço no fim. */
const nomeRuim = (nome: string): boolean => nome === '' || nome.includes(':') || /[. ]$/.test(nome);

/**
 * O caminho de um arquivo pedido por opção, relativo à worktree em que o comando roda. Confere o lugar antes de abrir: sem
 * `..`, sem caminho absoluto, e nem as pastas nem o arquivo podem ser link. Quem lê é que trata o arquivo ausente.
 */
export function arquivoDaWorktree(repo: string, pedido: string, oque: string): string {
  const nomes = pedido.split(/[\\/]/).filter((nome, i) => i > 0 || nome !== '.');
  if (nomes.length === 0 || nomes.some(nomeRuim)) throw guarda(`${oque} só é lido por caminho relativo, dentro da worktree: ${pedido}`);
  let caminho = repo;
  let info: Stats | undefined;
  for (const nome of nomes) {
    caminho = join(caminho, nome);
    info = olhar(caminho);
    if (info?.isSymbolicLink()) throw guarda(`${caminho} é um link; ${oque} não é lido por link`);
  }
  if (info && !info.isFile()) throw guarda(`${caminho} não é um arquivo`);
  if (info && info.nlink > 1) throw guarda(`${caminho} é um link físico; ${oque} não é lido por link`);
  return caminho;
}
