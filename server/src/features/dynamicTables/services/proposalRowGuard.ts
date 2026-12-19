import { isDeepStrictEqual } from 'node:util';
import type { Prisma } from 'generated/prisma';
import type { UserContext } from '../../../lib/authUtils';
import { ConflictError } from '../../../lib/errors';

/** Código do 409 de quem confirma um UPDATE cujo campo mudou no registro depois da proposta (valor de referência `before`). */
export const PROPOSTA_REGISTRO_ALTERADO = 'PROPOSTA_REGISTRO_ALTERADO';

/** O que a guarda precisa do `DynamicTableService`: a linha lida pela tx de quem confirma. */
export interface IRowDataReader {
  getRowDataInTx(user: UserContext, dataId: string, tx: Prisma.TransactionClient): Promise<Record<string, unknown> | null>;
}

/**
 * `payload.before` de uma proposta de linha de tabela (valor de referência de cada campo que o UPDATE altera, gravado
 * pelo teammate ao criar a proposta). `undefined` para proposta do chat, anterior à guarda ou de outro `kind`: não há
 * com o que comparar.
 */
export function proposalBeforeOf(payload: unknown): Record<string, unknown> | undefined {
  if (typeof payload !== 'object' || payload === null) return undefined;
  const { kind, before } = payload as { kind?: unknown; before?: unknown };
  if (kind !== 'TABLE_ROW') return undefined;
  if (typeof before !== 'object' || before === null || Array.isArray(before)) return undefined;
  return before as Record<string, unknown>;
}

/**
 * O `before` que a proposta de UPDATE grava: o que cada campo de `changes` tem agora em `currentData` (campo ausente
 * vira `null`). O único construtor do formato, usado por teammate e chat; quem lê é `proposalBeforeOf`.
 */
export function proposalBeforeFrom(currentData: unknown, changes: Record<string, unknown>): Record<string, unknown> {
  const current = (typeof currentData === 'object' && currentData !== null ? currentData : {}) as Record<string, unknown>;
  return Object.fromEntries(Object.keys(changes).map((field) => [field, current[field] ?? null]));
}

/**
 * Guarda de proposta velha, a MESMA para a caixa e para o chat. Chamar dentro da tx que grava, logo antes do update:
 * se algum campo da referência tem hoje valor diferente (comparação por valor, não por referência; ausente = null),
 * lança 409 `PROPOSTA_REGISTRO_ALTERADO` e nada é gravado (a tx desfaz e a proposta segue PENDING). Mudança em campo
 * fora da referência não bloqueia. Linha apagada: retorna, quem decide é o update (404).
 *
 * A tx não declara isolamento nem trava de linha: a corrida entre a leitura e a escrita não foi reproduzida em SQLite
 * e não há garantia se o banco mudar.
 */
export async function assertRowUnchangedSinceProposal(
  rows: IRowDataReader,
  user: UserContext,
  dataId: string,
  before: Record<string, unknown>,
  tx: Prisma.TransactionClient,
): Promise<void> {
  const current = await rows.getRowDataInTx(user, dataId, tx);
  if (!current) return;
  const changed = Object.keys(before).some((field) => !isDeepStrictEqual(current[field] ?? null, before[field] ?? null));
  if (changed) {
    throw new ConflictError(
      'O registro mudou depois que a proposta foi criada. Rejeite esta proposta e peça uma nova conferência ao teammate.',
      PROPOSTA_REGISTRO_ALTERADO,
    );
  }
}
