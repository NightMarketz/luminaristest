import { readFileSync } from 'node:fs';
import type { EstadoTarefa } from '../schemas/estado-tarefa.ts';
import type { Evento } from '../schemas/evento.ts';
import { Limites } from '../schemas/limites.ts';
import type { Ambiente } from './ambiente.ts';
import type { Fatos } from './maquina.ts';

/** O que os passos de uma transição compartilham. Fica fora da `transicao`, que os importa, para não haver ciclo. */

export const OPCOES = ['saida', 'pr', 'frase', 'release', 'rotina', 'sessao', 'motivo', 'manifesto'] as const;
export type Opcao = (typeof OPCOES)[number];
export type Opcoes = Partial<Record<Opcao, string>>;

export interface Contexto { amb: Ambiente; tarefa: EstadoTarefa; evento: Evento; opcoes: Opcoes }

/** O que um evento mediu (`fatos`) e o que ele muda na tarefa, se a máquina aceitar. */
export interface Colhido {
  fatos: Omit<Fatos, 'limites'>;
  muda?: Partial<EstadoTarefa>;
  /** A pergunta de uma ambiguidade, que a caixa guarda no destino. */
  pergunta?: string;
}

export const lerLimites = (): Limites =>
  Limites.parse(JSON.parse(readFileSync(new URL('../limits.json', import.meta.url), 'utf8')));
