import prisma from '../../lib/prisma';
import { Prisma, type ReconcilePendingItem } from 'generated/prisma';
import type { IReconcilePendingRepository } from '../../features/accounting/repositories/IReconcilePendingRepository';
import {
  PAYABLE_CANCEL_PENDING_SOURCE_TYPE,
  PAYMENT_CANCEL_PENDING_SOURCE_TYPE,
  SUBLEDGER_SETTLEMENT_PENDING_SOURCE_TYPE,
} from '../../features/accounting/models/Payable.model';
import { RECEIPT_CANCEL_PENDING_SOURCE_TYPE } from '../../features/accounting/models/Receivable.model';

/** Um item preso, de qualquer dono: a chave da bandeja (`sourceType` + `sourceId`) e o escopo dele. */
export interface StuckItem {
  userId: string;
  unitId: string;
  sourceType: string;
  sourceId: string;
}
/** O que procurar no JCP e na distribuição. Com `ledgerSourceType`, a linha cujo lançamento foi estornado fica de fora. */
export interface StuckByStatus {
  status: 'CANCELLING' | 'PENDING_POST';
  sourceType: string;
  ledgerSourceType?: string;
}
type Row = { id: string; userId: string; unitId: string };
type Window = { skip: number; take: number };

const PAGE = 200;
const ROW = { id: true, userId: true, unitId: true } as const;
const BY_AGE = [{ updatedAt: 'asc' }, { id: 'asc' }] satisfies Prisma.PayableOrderByWithRelationInput[];

/**
 * Leituras do job de re-drive (CANCELLING PR-2, 2.2/2.3): ENTRE donos, por isso fora dos repositórios de escopo. Mesma exceção do
 * `JobWatermarkRepository` (infra de job, sem rota). Só lê; a escrita da bandeja continua com `IReconcilePendingRepository` (`tray`), e a do
 * subrazão, com o serviço de cada um. Cada busca devolve o preso há mais tempo que a carência e SEM pendência aberta.
 */
export class SubledgerRedriveRepository {
  constructor(public readonly tray: IReconcilePendingRepository) {}

  /** AP em `CANCELLING`. */
  payablesCancelling = (before: Date, limit: number): Promise<StuckItem[]> =>
    this.withoutPending(PAYABLE_CANCEL_PENDING_SOURCE_TYPE, limit, (w) =>
      prisma.payable.findMany({ where: { status: 'CANCELLING', updatedAt: { lt: before }, deletedAt: null }, select: ROW, orderBy: BY_AGE, ...w }),
    );

  /** Título em trânsito: AP em `PAYING` e AR em `RECEIVING`. */
  async settlementsInTransit(before: Date, limit: number): Promise<StuckItem[]> {
    const ap = await this.withoutPending(SUBLEDGER_SETTLEMENT_PENDING_SOURCE_TYPE, limit, (w) =>
      prisma.payable.findMany({ where: { status: 'PAYING', updatedAt: { lt: before }, deletedAt: null }, select: ROW, orderBy: BY_AGE, ...w }),
    );
    const ar = await this.withoutPending(SUBLEDGER_SETTLEMENT_PENDING_SOURCE_TYPE, limit, (w) =>
      prisma.receivable.findMany({ where: { status: 'RECEIVING', updatedAt: { lt: before }, deletedAt: null }, select: ROW, orderBy: BY_AGE, ...w }),
    );
    return interleave(ap, ar).slice(0, limit);
  }

  /**
   * Direção reversa: baixa ainda ATIVA cujo lançamento o razão já estornou. A junção devolve só as presas (a lista de ativas nunca vem inteira);
   * a carência é a idade do ESTORNO. O estorno que foi ele próprio estornado fica de fora: o lançamento voltou a valer.
   */
  async settlementsReversedInLedger(before: Date, limit: number): Promise<StuckItem[]> {
    const payments = await this.reversedRows(Prisma.sql`payable_payments`, before);
    const receipts = await this.reversedRows(Prisma.sql`receivable_receipts`, before);
    const ap = await this.withoutPending(PAYMENT_CANCEL_PENDING_SOURCE_TYPE, limit, async (w) => payments.slice(w.skip, w.skip + w.take));
    const ar = await this.withoutPending(RECEIPT_CANCEL_PENDING_SOURCE_TYPE, limit, async (w) => receipts.slice(w.skip, w.skip + w.take));
    return interleave(ap, ar).slice(0, limit);
  }

  jcp = (what: StuckByStatus, before: Date, limit: number): Promise<StuckItem[]> =>
    this.withoutPending(
      what.sourceType,
      limit,
      (w) => prisma.interestOnEquityCalculation.findMany({ where: { status: what.status, updatedAt: { lt: before }, deletedAt: null }, select: ROW, orderBy: BY_AGE, ...w }),
      what.ledgerSourceType,
    );

  distributions = (what: StuckByStatus, before: Date, limit: number): Promise<StuckItem[]> =>
    this.withoutPending(
      what.sourceType,
      limit,
      (w) => prisma.profitDistributionEvent.findMany({ where: { status: what.status, updatedAt: { lt: before }, deletedAt: null }, select: ROW, orderBy: BY_AGE, ...w }),
      what.ledgerSourceType,
    );

  /** Pendências abertas que `where` seleciona, a parada há mais tempo primeiro (rodízio por `lastSeenAt`). */
  async pending(where: Prisma.ReconcilePendingItemWhereInput, limit: number): Promise<ReconcilePendingItem[]> {
    return prisma.reconcilePendingItem.findMany({ where: { ...where, resolvedAt: null }, orderBy: [{ lastSeenAt: 'asc' }, { id: 'asc' }], take: limit });
  }

  async countPending(where: Prisma.ReconcilePendingItemWhereInput): Promise<number> {
    return prisma.reconcilePendingItem.count({ where: { ...where, resolvedAt: null } });
  }

  private async reversedRows(table: Prisma.Sql, before: Date): Promise<Row[]> {
    const rows = await prisma.$queryRaw<(Row & { reversalId: string })[]>(
      Prisma.sql`SELECT s.id, s.userId, s.unitId, e.reversedById AS reversalId FROM ${table} s JOIN journal_entries e ON e.id = s.entryId
                 WHERE s.status = 'ACTIVE' AND e.reversedById IS NOT NULL ORDER BY s.updatedAt, s.id`,
    );
    const due = await prisma.journalEntry.findMany({
      where: { id: { in: rows.map((r) => r.reversalId) }, createdAt: { lt: before }, reversedById: null },
      select: { id: true },
    });
    const ids = new Set(due.map((e) => e.id));
    return rows.filter((r) => ids.has(r.reversalId));
  }

  /**
   * Percorre as linhas em páginas até juntar `limit` sem pendência aberta: N presos já registrados não escondem o novo.
   */
  private async withoutPending(sourceType: string, limit: number, page: (window: Window) => Promise<Row[]>, ledgerSourceType?: string): Promise<StuckItem[]> {
    const found: StuckItem[] = [];
    for (let skip = 0; found.length < limit; skip += PAGE) {
      const rows = await page({ skip, take: PAGE });
      const sourceId = { in: rows.map((r) => r.id) };
      const open = await prisma.reconcilePendingItem.findMany({ where: { sourceType, sourceId, resolvedAt: null }, select: { sourceId: true } });
      const reversed = ledgerSourceType
        ? await prisma.journalEntry.findMany({ where: { sourceType: ledgerSourceType, sourceId, reversedById: { not: null } }, select: { sourceId: true } })
        : [];
      const skipIds = new Set([...open, ...reversed].map((x) => x.sourceId));
      for (const r of rows) if (!skipIds.has(r.id)) found.push({ userId: r.userId, unitId: r.unitId, sourceType, sourceId: r.id });
      if (rows.length < PAGE) break;
    }
    return found.slice(0, limit);
  }
}

/** Um de cada lado por vez: AP cheio não deixa o AR de fora da passada. */
function interleave(a: readonly StuckItem[], b: readonly StuckItem[]): StuckItem[] {
  return Array.from({ length: Math.max(a.length, b.length) }, (_, i) => [a[i], b[i]]).flat().filter((x): x is StuckItem => x !== undefined);
}
