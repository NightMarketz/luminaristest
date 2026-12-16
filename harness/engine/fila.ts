import { readFileSync } from 'node:fs';
import { join } from 'node:path';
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

/** As linhas que o motor escreve num item. O resto da seção é de outro (a resposta do dono, uma nota) e fica. */
const DO_MOTOR = /^- (Fila|Travou|Opção \d+|Destrava): /;
const deOutros = (secao: string): string[] =>
  secao.split('\n').slice(1).filter((linha) => linha.trim() && !DO_MOTOR.test(linha));

function ler(arquivo: string): string | undefined {
  try {
    return readFileSync(arquivo, 'utf8').replace(/\r\n/g, '\n');
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw infra(`não li a fila do dono: ${(e as Error).message}`);
  }
}

/**
 * Acrescenta ou atualiza o item no arquivo do dia. O arquivo é um só para todas as tarefas: ler, montar e gravar é feito
 * na vez (`naVez`). Quem edita o arquivo à mão, sem a trava, não é protegido por ela.
 */
export function anotarNaFila(turno: string, item: ItemDaFila, agora: Date): string {
  const dia = `${agora.getFullYear()}-${dois(agora.getMonth() + 1)}-${dois(agora.getDate())}`;
  const arquivo = join(turno, `dono-${dia}.md`);
  const chave = `## ${item.tipo} · ${umaLinha(item.alvo)} · `;
  const secao = (outros: readonly string[]): string => [
    `${chave}aberto por harness em ${dois(agora.getHours())}:${dois(agora.getMinutes())} · grau verificado`,
    '',
    `- Fila: \`${item.fila}\``,
    `- Travou: ${umaLinha(item.travou)}`,
    ...item.opcoes.map((o, i) => `- Opção ${i + 1}: ${umaLinha(o)}`),
    `- Destrava: ${umaLinha(item.destrava)}`,
    ...outros,
    '',
    '',
  ].join('\n');
  return naVez(arquivo, () => {
    const partes = (ler(arquivo) ?? `# Fila do dono · ${dia}\n\n`).split(/^(?=## )/m);
    const i = partes.findIndex((p) => p.startsWith(chave));
    const antiga = partes[i];
    if (antiga !== undefined) partes[i] = secao(deOutros(antiga));
    else {
      const fim = partes.length - 1;
      partes[fim] = `${partes[fim]?.trimEnd()}\n\n`.trimStart();
      partes.push(secao([]));
    }
    prepararTexto(arquivo, partes.join('')).publicar();
    return arquivo;
  });
}
