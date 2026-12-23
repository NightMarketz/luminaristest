import type { Prisma } from 'generated/prisma';
import type { ITeammate, TeammateWrite } from '../models/Teammate.model';

/** Acesso a `teammates`. Toda leitura filtra `deletedAt: null` e o `userId` do dono (outro tenant ⇒ `null` ⇒ 404). */
export interface ITeammateRepository {
  create(userId: string, data: TeammateWrite, tx: Prisma.TransactionClient): Promise<ITeammate>;
  listLive(userId: string): Promise<ITeammate[]>;
  findLiveById(userId: string, id: string, tx?: Prisma.TransactionClient): Promise<ITeammate | null>;
  update(userId: string, id: string, data: Partial<TeammateWrite>, tx: Prisma.TransactionClient): Promise<ITeammate>;
  /** PR-4 item 23: só os limites pausam e só a proposta confirmada retoma; fora do `update` do dono. */
  setStatus(userId: string, id: string, status: 'ACTIVE' | 'PAUSED', tx: Prisma.TransactionClient): Promise<void>;
  softDelete(userId: string, id: string): Promise<void>;
  runTransaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T>;
}
