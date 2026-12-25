import prisma from '../../../lib/prisma';
import type { CollectionCharge, Prisma } from 'generated/prisma';
import type { AccountingScope } from '../../platform/public/accountingScope.types';
import { accountingScopeWhere } from '../../platform/public/accountingScope';
import type {
  CollectionChargeWithReceivableNumber,
  CreateCollectionChargeData,
  ICollectionChargeRepository,
} from './ICollectionChargeRepository';

/** Repositório Prisma de `collection_charges`. Zero regra de negócio (ver o contrato). */
export class CollectionChargeRepository implements ICollectionChargeRepository {
  public async create(data: CreateCollectionChargeData, tx?: Prisma.TransactionClient): Promise<CollectionCharge> {
    return (tx ?? prisma).collectionCharge.create({ data });
  }

  public async findById(scope: AccountingScope, id: string, tx?: Prisma.TransactionClient): Promise<CollectionCharge | null> {
    return (tx ?? prisma).collectionCharge.findFirst({ where: { id, ...accountingScopeWhere(scope), deletedAt: null } });
  }

  public async findByIdAnyScope(id: string, tx?: Prisma.TransactionClient): Promise<CollectionCharge | null> {
    return (tx ?? prisma).collectionCharge.findFirst({ where: { id, deletedAt: null } });
  }

  public async findByProviderRefAnyScope(
    paymentAccountId: string,
    providerRef: string,
    tx?: Prisma.TransactionClient,
  ): Promise<CollectionCharge | null> {
    return (tx ?? prisma).collectionCharge.findFirst({ where: { paymentAccountId, providerRef, deletedAt: null } });
  }

  public async findForReleaseLine(
    scope: AccountingScope,
    paymentAccountId: string,
    key: { id: string } | { providerPaymentRef: string },
    tx?: Prisma.TransactionClient,
  ): Promise<CollectionCharge | null> {
    return (tx ?? prisma).collectionCharge.findFirst({
      where: { ...accountingScopeWhere(scope), paymentAccountId, deletedAt: null, ...key },
    });
  }

  public async findLiveByReceivable(
    scope: AccountingScope,
    receivableId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<CollectionCharge | null> {
    return (tx ?? prisma).collectionCharge.findFirst({
      where: { ...accountingScopeWhere(scope), receivableId, status: { in: ['CREATING', 'PENDING'] }, deletedAt: null },
    });
  }

  public async findManyByReceivable(
    scope: AccountingScope,
    receivableId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<CollectionCharge[]> {
    return (tx ?? prisma).collectionCharge.findMany({
      where: { ...accountingScopeWhere(scope), receivableId, deletedAt: null },
      orderBy: [{ createdAt: 'desc' }],
    });
  }

  public async findPageByUnit(
    scope: AccountingScope,
    params: { status?: string; kind?: string; page: number; limit: number },
  ): Promise<{ items: CollectionChargeWithReceivableNumber[]; total: number }> {
    const where: Prisma.CollectionChargeWhereInput = {
      ...accountingScopeWhere(scope),
      deletedAt: null,
      ...(params.status ? { status: params.status } : {}),
      ...(params.kind ? { kind: params.kind } : {}),
    };
    const [items, total] = await Promise.all([
      prisma.collectionCharge.findMany({
        where,
        include: { receivable: { select: { documentNumber: true, deletedAt: true } } },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (params.page - 1) * params.limit,
        take: params.limit,
      }),
      prisma.collectionCharge.count({ where }),
    ]);
    return { items, total };
  }

  public async findLastByCounterparty(scope: AccountingScope, counterpartyId: string): Promise<CollectionCharge | null> {
    return prisma.collectionCharge.findFirst({
      where: { ...accountingScopeWhere(scope), counterpartyId, deletedAt: null },
      orderBy: [{ createdAt: 'desc' }],
    });
  }

  public async findPollable(staleBefore: Date, now: Date, limit: number): Promise<CollectionCharge[]> {
    return prisma.collectionCharge.findMany({
      where: {
        deletedAt: null,
        // Conta parada não é consultada (P2-4): fora da busca, senão ocuparia para sempre o começo da fila.
        paymentAccount: { status: 'ACTIVE' },
        // Onda 4 / 4.3: a PENDING em backoff (`nextPollAt` no futuro) fica fora até vencer; a que o job abandonou, até um webhook/ação manual a reabilitar.
        OR: [
          { status: 'PENDING', pollGaveUpAt: null, OR: [{ nextPollAt: null }, { nextPollAt: { lte: now } }] },
          { status: 'CREATING', updatedAt: { lt: staleBefore } },
        ],
      },
      orderBy: [{ nextPollAt: { sort: 'asc', nulls: 'first' } }, { createdAt: 'asc' }],
      take: limit,
    });
  }

  public async casStatus(
    id: string,
    from: string,
    data: Prisma.CollectionChargeUncheckedUpdateInput,
    tx?: Prisma.TransactionClient,
  ): Promise<number> {
    const r = await (tx ?? prisma).collectionCharge.updateMany({ where: { id, status: from, deletedAt: null }, data });
    return r.count;
  }

  public async updatePollState(
    id: string,
    patch: { pollAttempts?: number; pollPermanentCount?: number; nextPollAt?: Date | null; pollGaveUpAt?: Date | null; pollLastError?: string | null },
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    await (tx ?? prisma).collectionCharge.updateMany({ where: { id, deletedAt: null }, data: patch });
  }

  public async markPollGaveUp(ids: readonly string[], minPermanentCount: number, at: Date): Promise<number> {
    const r = await prisma.collectionCharge.updateMany({
      where: { id: { in: [...ids] }, deletedAt: null, status: 'PENDING', pollGaveUpAt: null, pollPermanentCount: { gte: minPermanentCount } },
      data: { pollGaveUpAt: at, nextPollAt: null },
    });
    return r.count;
  }

  public async findCompanyName(userId: string): Promise<string | null> {
    const profile = await prisma.companyFiscalProfile.findFirst({
      where: { userId, deletedAt: null },
      orderBy: [{ anoCalendario: 'desc' }],
      select: { declarante: true },
    });
    const d = profile?.declarante;
    if (d && typeof d === 'object' && !Array.isArray(d) && typeof (d as Record<string, unknown>).nome === 'string') {
      return (d as Record<string, unknown>).nome as string;
    }
    return null;
  }

  public async runTransaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return prisma.$transaction(fn);
  }
}
