import prisma from '../../../lib/prisma';
import type { IssUniprofissionalEnquadramento, Prisma } from 'generated/prisma';
import type { AccountingScope } from '../scope/AccountingScope';
import { accountingScopeWhere } from '../scope/AccountingScope';
import type { IIssUniprofissionalRepository, IssUniprofissionalEnquadramentoData } from './IIssUniprofissionalRepository';

/** Prisma-backed `iss_uniprofissional_enquadramentos` (EFICIENCIA-FISCAL PR-5 item 29). */
export class IssUniprofissionalRepository implements IIssUniprofissionalRepository {
  private db(tx?: Prisma.TransactionClient) {
    return tx ?? prisma;
  }

  public async findById(scope: AccountingScope, id: string, tx?: Prisma.TransactionClient): Promise<IssUniprofissionalEnquadramento | null> {
    return this.db(tx).issUniprofissionalEnquadramento.findFirst({ where: { ...accountingScopeWhere(scope), id, deletedAt: null } });
  }

  public async listByScope(scope: AccountingScope, tx?: Prisma.TransactionClient): Promise<IssUniprofissionalEnquadramento[]> {
    return this.db(tx).issUniprofissionalEnquadramento.findMany({ where: { ...accountingScopeWhere(scope), deletedAt: null }, orderBy: [{ vigenteDesde: 'asc' }, { id: 'asc' }] });
  }

  public async create(scope: AccountingScope, data: IssUniprofissionalEnquadramentoData, tx?: Prisma.TransactionClient): Promise<IssUniprofissionalEnquadramento> {
    const { userId, unitId } = accountingScopeWhere(scope);
    return this.db(tx).issUniprofissionalEnquadramento.create({ data: { userId, unitId, createdById: scope.actorUserId, updatedById: scope.actorUserId, ...data } });
  }

  public async softDelete(scope: AccountingScope, id: string, tx?: Prisma.TransactionClient): Promise<void> {
    await this.db(tx).issUniprofissionalEnquadramento.update({ where: { id }, data: { deletedAt: new Date(), updatedById: scope.actorUserId } });
  }

  public async sourceDocumentDoEscopo(scope: AccountingScope, id: string, tx?: Prisma.TransactionClient): Promise<boolean> {
    return (await this.db(tx).sourceDocument.findFirst({ where: { id, ...accountingScopeWhere(scope), deletedAt: null }, select: { id: true } })) !== null;
  }

  public async runTransaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return prisma.$transaction(fn);
  }
}
