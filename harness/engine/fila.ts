import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { infra } from './erros.ts';

/** Item da fila do dono, no formato da skill `fila-do-dono`: um por decisão; repetido, atualiza. */
export interface ItemDaFila {
  tipo: 'fork' | 'gate-humano' | 'outro';
  alvo: string;
  travou: string;
  opcoes: readonly string[];
  destrava: string;
}

const dois = (n: number): string => String(n).padStart(2, '0');
const umaLinha = (texto: string): string => texto.replace(/\s+/g, ' ').trim();

export function anotarNaFila(turno: string, item: ItemDaFila, agora: Date): string {
  const dia = `${agora.getFullYear()}-${dois(agora.getMonth() + 1)}-${dois(agora.getDate())}`;
  const arquivo = join(turno, `dono-${dia}.md`);
  let atual = '';
  try {
    atual = readFileSync(arquivo, 'utf8').replace(/\r\n/g, '\n');
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw infra(`não li a fila do dono: ${(e as Error).message}`);
  }
  const chave = `## ${item.tipo} · ${item.alvo} · `;
  const secao = [
    `${chave}aberto por harness em ${dois(agora.getHours())}:${dois(agora.getMinutes())} · grau verificado`,
    '',
    `- Travou: ${umaLinha(item.travou)}`,
    ...item.opcoes.map((o, i) => `- Opção ${i + 1}: ${umaLinha(o)}`),
    `- Destrava: ${umaLinha(item.destrava)}`,
    '',
    '',
  ].join('\n');
  const partes = atual.split(/^(?=## )/m);
  const i = partes.findIndex((p) => p.startsWith(chave));
  if (i >= 0) partes[i] = secao;
  else partes.push(atual && !atual.endsWith('\n\n') ? `\n${secao}` : secao);
  mkdirSync(turno, { recursive: true });
  writeFileSync(arquivo, partes.join(''));
  return arquivo;
}
