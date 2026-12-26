/**
 * Teste-guarda da lacuna L-20261222-123506-8d5b — a movimentação manual gravava o saldo fora da transação da linha.
 *
 * A intercalação é forçada: a primeira leitura do saldo fica presa até o segundo pedido ler o mesmo saldo (ou
 * terminar, ou 1 s — o caso em que ele espera o primeiro). Sem isso o SQLite do Windows esconde a corrida.
 */
import request from 'supertest';
import prisma from '@/lib/prisma';
import { makeApp, pushTestSchema, authHeader } from '@test/helpers';
import { DynamicTableRepository } from '@/features/dynamicTables/repositories/DynamicTableRepository';

const app = makeApp();

type Actor = { id: string; username: string };
let user: Actor;
let unitId: string;
let tables: Record<'products' | 'productUnits' | 'stockMovements', string>;
let seq = 0;

const post = (tableId: string, data: Record<string, unknown>) =>
  request(app).post(`/api/dynamic-tables/${tableId}/data`).set(authHeader(user)).send({ data });
const put = (tableId: string, dataId: string, data: Record<string, unknown>) =>
  request(app).put(`/api/dynamic-tables/${tableId}/data/${dataId}`).set(authHeader(user)).send({ data });
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function intercalado(a: () => request.Test, b: () => request.Test) {
  const original = DynamicTableRepository.prototype.findRowsByFieldValue;
  let primeiraPresa!: () => void;
  let segundaLeu!: () => void;
  let liberar!: () => void;
  const presa = new Promise<void>((r) => (primeiraPresa = r));
  const segunda = new Promise<void>((r) => (segundaLeu = r));
  const solta = new Promise<void>((r) => (liberar = r));
  let leituras = 0;
  const spy = jest.spyOn(DynamicTableRepository.prototype, 'findRowsByFieldValue').mockImplementation(async function (this: DynamicTableRepository, tableId, field, value) {
    const rows = await original.call(this, tableId, field, value);
    if (tableId === tables.productUnits) {
      leituras += 1;
      if (leituras === 1) {
        primeiraPresa();
        await solta;
      } else segundaLeu();
    }
    return rows;
  });
  try {
    const pa = a().then((r) => r);
    await presa;
    const pb = b().then((r) => r);
    await Promise.race([segunda, pb, sleep(1000)]);
    liberar();
    return await Promise.all([pa, pb]);
  } finally {
    spy.mockRestore();
  }
}

async function stockOf(productId: string): Promise<number> {
  const rows = await prisma.dynamicTableData.findMany({ where: { dynamicTableId: tables.productUnits, deletedAt: null } });
  const row = rows.map((r) => r.data as Record<string, unknown>).find((d) => d.productId === productId && d.unitId === unitId);
  if (!row) throw new Error(`productUnits sem linha para (${productId}, ${unitId})`);
  return Number(row.stock ?? 0);
}

const movement = (productId: string, type: 'In' | 'Out', quantity: number) =>
  post(tables.stockMovements, { productId, unitId, type, quantity, reason: 'Adjustment' });

/** Produto com estoque 10. */
async function newProduct(): Promise<string> {
  // Uso interno: a entrada e a saída manuais seguem livres (EV-22).
  const product = await post(tables.products, { name: `Produto ${++seq}`, usageType: 'Internal Use' });
  expect(product.status).toBe(201);
  const productId = product.body.data.id as string;
  expect((await movement(productId, 'In', 10)).status).toBe(201);
  return productId;
}

beforeAll(async () => {
  pushTestSchema();
  const u = await prisma.user.create({ data: { name: 'Dona', username: 'mov-simult', email: 'mov-simult@test.local', password: 'x', role: 'USER' } });
  user = { id: u.id, username: u.username };
  const created = await request(app).post('/api/dashboard/create').set(authHeader(user)).send({ suiteKey: 'beautySalon', unit: { name: 'Matriz' } });
  expect(created.status).toBe(201);
  unitId = created.body.data.unitId;
  const byName = async (n: string) => (await prisma.dynamicTable.findFirstOrThrow({ where: { userId: user.id, internalName: n } })).id;
  tables = { products: await byName('products'), productUnits: await byName('productUnits'), stockMovements: await byName('stockMovements') };
}, 120000);

afterAll(async () => {
  await prisma.$disconnect();
});

// A intercalação segura uma leitura por até 3 s: o teto padrão de 5 s estoura com a máquina cheia.
jest.setTimeout(30_000);

describe('L-20261222-123506-8d5b — movimentação manual grava o saldo junto com a linha', () => {
  it('duas saídas ao mesmo tempo: as duas baixas entram no saldo', async () => {
    const productId = await newProduct();

    const res = await intercalado(() => movement(productId, 'Out', 3), () => movement(productId, 'Out', 3));

    expect({ statuses: res.map((r) => r.status), stock: await stockOf(productId) }).toEqual({ statuses: [201, 201], stock: 4 });
  });

  it('quando só uma cabe, a outra é recusada', async () => {
    const productId = await newProduct();

    const res = await intercalado(() => movement(productId, 'Out', 6), () => movement(productId, 'Out', 6));

    expect({ statuses: res.map((r) => r.status).sort(), stock: await stockOf(productId) }).toEqual({ statuses: [201, 400], stock: 4 });
    expect(JSON.stringify(res.find((r) => r.status === 400)?.body)).toContain('Operação inválida: estoque insuficiente.');
  });

  it('falha ao gravar o movimento: o saldo fica como estava', async () => {
    const productId = await newProduct();
    const original = DynamicTableRepository.prototype.createData;
    const spy = jest.spyOn(DynamicTableRepository.prototype, 'createData').mockImplementation(async function (this: DynamicTableRepository, tableId, data) {
      if (tableId === tables.stockMovements) throw new Error('falha forçada na gravação do movimento');
      return original.call(this, tableId, data);
    });
    try {
      expect((await movement(productId, 'Out', 3)).status).toBe(500);
    } finally {
      spy.mockRestore();
    }

    expect(await stockOf(productId)).toBe(10);
  });

  it('falha ao regravar o movimento: o saldo fica como estava', async () => {
    const productId = await newProduct();
    const out = await movement(productId, 'Out', 3);
    expect(out.status).toBe(201);
    const movementId = out.body.data.id as string;
    const original = DynamicTableRepository.prototype.updateData;
    const spy = jest.spyOn(DynamicTableRepository.prototype, 'updateData').mockImplementation(async function (this: DynamicTableRepository, id, data) {
      if (id === movementId) throw new Error('falha forçada na gravação do movimento');
      return original.call(this, id, data);
    });
    try {
      expect((await put(tables.stockMovements, movementId, { quantity: 5 })).status).toBe(500);
    } finally {
      spy.mockRestore();
    }

    expect(await stockOf(productId)).toBe(7);
  });
});
