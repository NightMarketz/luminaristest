import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { mascararDadosPessoais } from '../../server/src/lib/pii/mascara.ts';
import { naVez, prepararTexto } from './armazem.ts';
import { infra } from './erros.ts';

/** Item da fila do dono, no formato da skill `fila-do-dono`: um por decisão; repetido, atualiza. */
export interface ItemDaFila {
  tipo: 'fork' | 'gate-humano' | 'outro';
  alvo: string;
  /** Com `fila-produto-fiscal` a resposta não pode ser delegada: quem cria o item tem de dizer. */
  fila: 'fila-processo' | 'fila-produto-fiscal';
  travou: string;
  /** A recomendada primeiro. */
  opcoes: readonly string[];
  destrava: string;
}

const dois = (n: number): string => String(n).padStart(2, '0');
const umaLinha = (texto: string): string => texto.replace(/\s+/g, ' ').trim();
/** Texto livre vai sem dado pessoal (J3). O `alvo` não passa por aqui: é o id pelo qual o item é achado de novo. */
const textoLivre = (texto: string): string => mascararDadosPessoais(umaLinha(texto));

/** O título até ` · aberto por `. Comparado inteiro: `HARNESS` é prefixo de `HARNESS · B-3` e os dois são itens diferentes. */
const tituloDe = (secao: string): string | undefined => /^## (.*) · aberto por /.exec(secao)?.[1];

/** Nada do arquivo é normalizado. O que não é UTF-8 seria trocado ao regravar, então é recusado. */
function ler(arquivo: string): string | undefined {
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(readFileSync(arquivo));
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw infra(`não li a fila do dono: ${(e as Error).message}`);
  }
}

/** Resposta do dono no fim da linha: ` <- DONO: essa`, ` **Dono**: não`. Sem a seta ou o negrito, pode ser outra pergunta. */
const RESPOSTA = /^\s+(?:(?:<-+|←)\s*\**|\*\*)dono\**\s*:/i;

/** O trecho começa por esta pergunta, com ou sem resposta do dono no fim das linhas. */
function comecaPor(trecho: string, pergunta: string, nl: string): boolean {
  const linhas = trecho.split(nl);
  return pergunta.slice(0, -nl.length).split(nl).every((escrita, i) => {
    const atual = linhas[i] ?? '';
    return atual === escrita || (atual.startsWith(escrita) && RESPOSTA.test(atual.slice(escrita.length)));
  });
}

/** A seção com a atualização no fim, ou igual se a pergunta mais recente dela já é esta. */
function atualizar(secao: string, pergunta: string, item: ItemDaFila, quando: string, nl: string): string {
  // A fila só sobe: de processo para produto-fiscal. O contrário liberaria a delegação que o item proíbe.
  const sobe = item.fila === 'fila-produto-fiscal' && !/^- Fila: `?fila-produto-fiscal\b/m.test(secao);
  const ultima = secao.lastIndexOf(`${nl}- Travou: `) + nl.length;
  if (!sobe && comecaPor(secao.slice(ultima), pergunta, nl)) return secao;
  const texto = secao.trimEnd();
  const aviso = `- **Atualização ${quando} (harness)**: vale sobre a pergunta acima.`;
  const fila = sobe ? `- Fila: \`${item.fila}\` (vale sobre a de cima)${nl}` : '';
  return `${texto}${nl}${aviso}${nl}${fila}${pergunta}${secao.slice(texto.length).replace(/^\r?\n/, '')}`;
}

/**
 * Acrescenta o item ao arquivo do dia; se ele já está lá, acrescenta uma atualização no fim dele. O motor nunca reescreve
 * nem apaga o que já está no arquivo, nem o que ele mesmo escreveu: a resposta do dono pode estar em qualquer linha, e
 * trocar as opções mudaria o sentido dela.
 *
 * O arquivo é um só para todas as tarefas: ler, montar e gravar é feito na vez (`naVez`). Quem edita o arquivo à mão, sem
 * a trava, não é protegido por ela.
 */
export function anotarNaFila(turno: string, item: ItemDaFila, agora: Date): string {
  const dia = `${agora.getFullYear()}-${dois(agora.getMonth() + 1)}-${dois(agora.getDate())}`;
  const hora = `${dois(agora.getHours())}:${dois(agora.getMinutes())}`;
  const arquivo = join(turno, `dono-${dia}.md`);
  const titulo = `${item.tipo} · ${umaLinha(item.alvo)}`;
  return naVez(arquivo, () => {
    const texto = ler(arquivo) || `# Fila do dono · ${dia}\n\n`;
    const nl = texto.includes('\r\n') ? '\r\n' : '\n';
    const pergunta = [
      `- Travou: ${textoLivre(item.travou)}`,
      ...item.opcoes.map((o, i) => `- Opção ${i + 1}: ${textoLivre(o)}`),
      `- Destrava: ${textoLivre(item.destrava)}`,
      '',
    ].join(nl);
    const partes = texto.split(/^(?=## )/m);
    const i = partes.findIndex((p) => tituloDe(p) === titulo);
    const achada = partes[i];
    if (achada !== undefined) partes[i] = atualizar(achada, pergunta, item, `${dia.slice(8)}/${dia.slice(5, 7)} ${hora}`, nl);
    else {
      const separa = /\n\r?\n$/.test(texto) ? '' : texto.endsWith('\n') ? nl : nl + nl;
      const cabeca = `## ${titulo} · aberto por harness em ${hora} · grau verificado`;
      partes.push(`${separa}${cabeca}${nl}${nl}- Fila: \`${item.fila}\`${nl}${pergunta}${nl}`);
    }
    const novo = partes.join('');
    if (novo !== texto) prepararTexto(arquivo, novo).publicar();
    return arquivo;
  });
}
