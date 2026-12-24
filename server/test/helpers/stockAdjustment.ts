/**
 * Salão montado pela API real (mesmo caminho do navegador) para os testes do documento de ajuste de estoque: os plugins de
 * estoque e de venda rodam de verdade, então o físico que os testes leem é o que o usuário veria.
 */
import { randomUUID } from 'crypto';
import request from 'supertest';
import type { Express } from 'express';
import type { Prisma } from '@prisma/client';
import prisma from '@/lib/prisma';
import { getFactory } from '@/lib/factory';
import { StockAdjustmentRepository } from '@/features/accounting/repositories/StockAdjustmentRepository';
import { resolveAccountingScopeInternal } from '@/features/accounting/models/resolveAccountingScopeInternal';
import type { CreateStockAdjustmentInput } from '@/features/accounting/dtos/StockAdjustmentDto';
import { authHeader } from './auth';
import { seedUser } from './seed';
import { systemStockEntry } from './stockEntry';

/** Roda `acao` entre os pré-cheques e a transação da próxima chamada: o que outra pessoa faria naquele intervalo. */
export const entreOPreChequeEATransacao = (acao: () => Promise<unknown>) => {
  const real = StockAdjustmentRepository.prototype.runTransaction;
  jest.spyOn(StockAdjustmentRepository.prototype, 'runTransaction').mockImplementationOnce(async function <T>(this: StockAdjustmentRepository, fn: (tx: Prisma.TransactionClient) => Promise<T>) {
    await acao();
    return real.call(this, fn) as Promise<T>;
  });
};

export const DIA_AJUSTE = '2026-10-15';

export async function abrirSalao(app: Express, username: string) {
  const user = { id: (await seedUser({ username })).id, username };
  const enviar = async (metodo: 'post' | 'put', url: string, body: object, status: number) => {
    const r = await request(app)[metodo](url).set(authHeader(user)).send(body);
    if (r.status !== status) throw new Error(`${metodo} ${url}: ${r.status} ${JSON.stringify(r.body)}`);
    return r.body.data;
  };
  const { unitId } = (await enviar('post', '/api/dashboard/create', { suiteKey: 'beautySalon', unit: { name: 'Matriz' } }, 201)) as { unitId: string };
  const tabelas = Object.fromEntries(
    (await prisma.dynamicTable.findMany({ where: { userId: user.id }, select: { id: true, internalName: true } })).map((t) => [t.internalName, t.id]),
  ) as Record<string, string>;
  await prisma.accountingPeriod.create({ data: { userId: user.id, unitId, year: 2026, month: 10, status: 'OPEN' } });

  const linha = (tabela: string, data: Record<string, unknown>) =>
    enviar('post', `/api/dynamic-tables/${tabelas[tabela]}/data`, { data }, 201).then((r) => r.id as string);
  const linhasDe = async (tabela: string) =>
    (await prisma.dynamicTableData.findMany({ where: { dynamicTableId: tabelas[tabela], deletedAt: null }, orderBy: { createdAt: 'asc' } })).map((r) => r.data as Record<string, unknown>);
  const scope = () => resolveAccountingScopeInternal({ userId: user.id }, unitId);

  return {
    user,
    unitId,
    tabelas,
    scope,
    linha,
    /** O ProductAutoStockPlugin cria a linha `productUnits` com físico zero. */
    produto: (name: string, usageType = 'Sale') => linha('products', { name, usageType }),
    /** Entrada sem valor, como a gravada antes da barreira do EV-22: sobe o físico pela porta do sistema. */
    entradaManual: (productId: string, quantity: number) => systemStockEntry(user.id, tabelas.stockMovements, { productId, unitId, type: 'In', quantity }),
    /** Venda finalizada: a receita lança e o CMV tenta, como em produção. */
    vender: async (productId: string, quantity: number, date = '2026-10-19') => {
      const saleId = await linha('sales', { unitId, date, status: 'Draft', simpleCustomer: true, simpleCustomerName: 'Ana Souza' });
      await linha('saleItems', { saleId, type: 'Product', productId, description: 'item', quantity, unitPrice: 50 });
      await enviar('put', `/api/dynamic-tables/${tabelas.sales}/data/${saleId}`, { data: { status: 'Finalized' } }, 200);
      return saleId;
    },
    devolver: (saleId: string) => enviar('post', '/api/sales/return', { tableId: tabelas.sales, saleId }, 200),
    fisico: async (productId: string) => {
      const row = (await linhasDe('productUnits')).find((d) => d.productId === productId && d.unitId === unitId);
      return row ? Number(row.stock ?? 0) : null;
    },
    movimentosFisicos: async (productId: string) => (await linhasDe('stockMovements')).filter((d) => d.productId === productId),
    /** Saldo valorado, com a amarração conferida: Σ movimentos = saldo gravado. `null` sem item. */
    valorado: async (productRef: string) => {
      const item = await prisma.inventoryItem.findFirst({ where: { userId: user.id, unitId, productRef }, include: { movements: true } });
      if (!item) return null;
      expect(item.movements.reduce((s, m) => s + m.qtyDelta, 0)).toBe(item.qtyOnHand);
      expect(item.movements.reduce((s, m) => s + m.valueCentsDelta, 0n)).toBe(item.totalValueCents);
      return { qty: item.qtyOnHand, cents: Number(item.totalValueCents), movimentos: item.movements.length };
    },
    /** Lançamentos de uma origem, com as pernas `[conta, débito, crédito]` em centavos. */
    lancamentos: async (sourceType: string, sourceId: string) =>
      (
        await prisma.journalEntry.findMany({ where: { userId: user.id, unitId, sourceType, sourceId }, include: { postings: { include: { account: true } } } })
      ).map((e) => e.postings.map((p) => [p.account.code, Number(p.debitCents), Number(p.creditCents)]).sort()),
    /** Saldo devedor da conta no razão, em centavos. */
    saldo: async (code: string) => {
      const r = await prisma.posting.aggregate({
        where: { userId: user.id, unitId, account: { code }, entry: { status: { in: ['Posted', 'Reconciled', 'Reversed'] } } },
        _sum: { debitCents: true, creditCents: true },
      });
      return Number((r._sum.debitCents ?? 0n) - (r._sum.creditCents ?? 0n));
    },
    periodo: (status: 'OPEN' | 'SOFT_CLOSED') => prisma.accountingPeriod.updateMany({ where: { userId: user.id, unitId, year: 2026, month: 10 }, data: { status } }),
    corpo: (kind: 'OPENING' | 'VALUATION', lines: Array<[productRef: string, qty: number, unitCostCents: number]>, over: Partial<CreateStockAdjustmentInput> = {}): CreateStockAdjustmentInput => ({
      unitId,
      clientKey: randomUUID(),
      kind,
      occurredOn: DIA_AJUSTE,
      lines: lines.map(([productRef, qty, unitCostCents]) => ({ productRef, qty, unitCostCents })),
      ...over,
    }),
    ajustar: async (corpo: CreateStockAdjustmentInput) => (await getFactory().getStockAdjustmentService().create(scope(), corpo)).adjustment,
    ajustes: () => prisma.stockAdjustment.count({ where: { userId: user.id } }),
  };
}

export type Salao = Awaited<ReturnType<typeof abrirSalao>>;
