/**
 * Os caminhos que um `gh pr diff` toca, dos cabeçalhos `diff --git` (os dois lados: a origem de um `rename` conta).
 * `undefined` = não houve cabeçalho, ou um deles não se lê (caminho com espaço ou entre aspas): quem chama trata como o
 * pior caso.
 */
export function arquivosDoDiff(texto: string): string[] | undefined {
  const cabecalhos = texto.split(/\r?\n/).filter((l) => l.startsWith('diff --git '));
  if (cabecalhos.length === 0) return undefined;
  const arquivos = new Set<string>();
  for (const linha of cabecalhos) {
    const [, de, para] = /^diff --git a\/(\S+) b\/(\S+)$/.exec(linha) ?? [];
    if (!de || !para) return undefined;
    arquivos.add(de).add(para);
  }
  return [...arquivos];
}
