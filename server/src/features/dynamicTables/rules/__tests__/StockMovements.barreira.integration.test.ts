/**
 * ESTOQUE-COM-VALOR PR-5 (EV-22, EV-23; critério 20) — barreira da movimentação manual de produto de venda.
 */
import request from 'supertest';
import prisma from '@/lib/prisma';
import { getFactory } from '@/lib/factory';
import { ProductUnitsStockGuardPlugin } from '../plugins/ProductUnitsStockGuardPlugin';
import { makeApp, pushTestSchema, authHeader } from '@test/helpers';

const app = makeApp();
const AUSENTE = 'cmy0000000000000000000000';

type Actor = { id: string; username: string };
type Tables = Record<'products' | 'productUnits' | 'stockMovements', string>;
let owner: Actor;
let other: Actor;
let unitId: string;
let tables: Tables;
let otherTables: Tables;
let seq = 0;

const post = (tableId: string, data: Record<string, unknown>, who: Actor = owner) =>
  request(app).post(`/api/dynamic-tables/${tableId}/data`).set(authHeader(who)).send({ data });
const put = (tableId: string, dataId: string, data: Record<string, unknown>) =>
  request(app).put(`/api/dynamic-tables/${tableId}/data/${dataId}`).set(authHeader(owner)).send({ data });
const del = (tableId: string, dataId: string) => request(app).delete(`/api/dynamic-tables/${tableId}/data/${dataId}`).set(authHeader(owner));

const rowsOf = async (tableId: string) =>
  (await prisma.dynamicTableData.findMany({ where: { dynamicTableId: tableId, deletedAt: null } })).map((r) => ({ id: r.id, data: r.data as Record<string, unknown> }));
const unitRow = async (productId: string) => (await rowsOf(tables.productUnits)).find((r) => r.data.productId === productId && r.data.unitId === unitId)!;
const stockOf = async (productId: string) => Number((await unitRow(productId)).data.stock ?? 0);
const movementsOf = async (productId: string) => (await rowsOf(tables.stockMovements)).filter((r) => r.data.productId === productId);
const movement = (productId: string, type: 'In' | 'Out', quantity: number, extra: Record<string, unknown> = {}) =>
  post(tables.stockMovements, { productId, unitId, type, quantity, reason: 'Adjustment', ...extra });

/** Entrada do próprio sistema (Contas a Pagar, ajuste de estoque): `isSystem` só existe no contexto da chamada. */
async function systemMovement(productId: string, quantity: number, detailKey: string): Promise<string> {
  const row = await getFactory().getDynamicTableService().createTableData(
    { userId: owner.id, role: 'USER' } as never,
    tables.stockMovements,
    { data: { productId, unitId, type: 'In', quantity, reason: 'Adjustment', detailKey } },
    { isSystem: true },
  );
  return (row as { id: string }).id;
}

async function newProduct(usageType: 'Sale' | 'Internal Use' | 'Both' | null): Promise<string> {
  const res = await post(tables.products, { name: `Produto ${++seq}`, usageType: usageType ?? 'Sale' });
  expect(res.status).toBe(201);
  const id = res.body.data.id as string;
  if (usageType === null) {
    // Linha antiga, sem o campo gravado.
    const row = await prisma.dynamicTableData.findUniqueOrThrow({ where: { id } });
    const data = { ...(row.data as Record<string, unknown>) };
    delete data.usageType;
    await prisma.dynamicTableData.update({ where: { id }, data: { data: data as never } });
  }
  return id;
}

/** Produto de venda com 10 em estoque, dados por uma linha do sistema. */
async function stocked(usageType: 'Sale' | 'Both' | null = 'Sale'): Promise<{ productId: string; movementId: string }> {
  const productId = await newProduct(usageType);
  const movementId = await systemMovement(productId, 10, `ACCOUNTING_ADJUST:adj${seq}:${productId}`);
  return { productId, movementId };
}

/** Linha manual antiga de produto de venda (gravada antes da barreira): sem `detailKey` do sistema. */
async function oldManualRow(): Promise<{ productId: string; movementId: string }> {
  const productId = await newProduct('Sale');
  const movementId = await systemMovement(productId, 10, `seed-${seq}`);
  return { productId, movementId };
}

async function setup(username: string): Promise<{ actor: Actor; unit: string; ids: Tables }> {
  const u = await prisma.user.create({ data: { name: username, username, email: `${username}@test.local`, password: 'x', role: 'USER' } });
  const actor = { id: u.id, username: u.username };
  const created = await request(app).post('/api/dashboard/create').set(authHeader(actor)).send({ suiteKey: 'beautySalon', unit: { name: 'Matriz' } });
  expect(created.status).toBe(201);
  const byName = async (n: string) => (await prisma.dynamicTable.findFirstOrThrow({ where: { userId: actor.id, internalName: n } })).id;
  return {
    actor,
    unit: created.body.data.unitId,
    ids: { products: await byName('products'), productUnits: await byName('productUnits'), stockMovements: await byName('stockMovements') },
  };
}

beforeAll(async () => {
  pushTestSchema();
  ({ actor: owner, unit: unitId, ids: tables } = await setup('barreira-dona'));
  ({ actor: other, ids: otherTables } = await setup('barreira-outra'));
}, 240000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('EV-22 (ii) — produto de venda não aceita entrada manual', () => {
  it.each([['Sale'], ['Both'], [null]] as const)('usageType %s: POST de entrada → 400 apontando o Estoque inicial', async (usageType) => {
    const productId = await newProduct(usageType);

    const res = await movement(productId, 'In', 5);

    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).toContain('Estoque inicial');
    expect(await stockOf(productId)).toBe(0);
    expect(await movementsOf(productId)).toHaveLength(0);
  });

  it('entrada por compra segue apontando o Contas a Pagar', async () => {
    const res = await movement(await newProduct('Sale'), 'In', 5, { reason: 'Purchase' });

    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).toContain('Contas a Pagar');
  });

  it('detailKey e __isSystem forjados no POST não driblam', async () => {
    const productId = await newProduct('Sale');

    const res = await movement(productId, 'In', 5, { detailKey: 'ACCOUNTING_PAYABLE:forjado', __isSystem: true });

    expect([res.status, await stockOf(productId)]).toEqual([400, 0]);
  });

  it('a saída manual continua passando', async () => {
    const { productId } = await stocked();

    expect((await movement(productId, 'Out', 3)).status).toBe(201);
    expect(await stockOf(productId)).toBe(7);
  });
});

describe('EV-22 (iii) — movimento de produto de venda não é editado nem apagado', () => {
  it('PUT → 400 e o saldo não muda', async () => {
    const { productId, movementId } = await oldManualRow();

    const res = await put(tables.stockMovements, movementId, { quantity: 25 });

    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).toContain('Estoque inicial');
    expect(await stockOf(productId)).toBe(10);
  });

  it('DELETE → 400, a linha fica e o saldo não muda', async () => {
    const { productId, movementId } = await oldManualRow();

    const res = await del(tables.stockMovements, movementId);

    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).toContain('Estoque inicial');
    expect(await stockOf(productId)).toBe(10);
    expect(await movementsOf(productId)).toHaveLength(1);
  });

  it('PUT que leva um movimento de uso interno para um produto de venda → 400', async () => {
    const internal = await newProduct('Internal Use');
    const venda = await newProduct('Sale');
    const entrada = await movement(internal, 'In', 5);

    const res = await put(tables.stockMovements, entrada.body.data.id, { productId: venda });

    expect([res.status, await stockOf(internal), await stockOf(venda)]).toEqual([400, 5, 0]);
  });

  it('PUT que leva um movimento de venda para um produto de uso interno → 400', async () => {
    const { productId, movementId } = await oldManualRow();
    const internal = await newProduct('Internal Use');

    const res = await put(tables.stockMovements, movementId, { productId: internal });

    expect([res.status, await stockOf(productId), await stockOf(internal)]).toEqual([400, 10, 0]);
  });

  it('apagar em lote → 400 e nada some', async () => {
    const { productId, movementId } = await oldManualRow();

    const res = await request(app)
      .post(`/api/dynamic-tables/${tables.stockMovements}/data/batch-delete`)
      .set(authHeader(owner))
      .send({ ids: [movementId] });

    expect(res.status).toBe(400);
    expect(await movementsOf(productId)).toHaveLength(1);
  });
});

describe('EV-22 — uso interno passa como hoje', () => {
  it('POST de entrada, PUT e DELETE', async () => {
    const productId = await newProduct('Internal Use');
    const entrada = await movement(productId, 'In', 5);
    expect(entrada.status).toBe(201);

    expect((await put(tables.stockMovements, entrada.body.data.id, { quantity: 8 })).status).toBe(200);
    expect(await stockOf(productId)).toBe(8);

    expect((await del(tables.stockMovements, entrada.body.data.id)).status).toBe(204);
    expect(await stockOf(productId)).toBe(0);
  });
});

describe('EV-22 (i) — linha gerada pelo sistema não muda nem some', () => {
  it.each([['ACCOUNTING_PAYABLE:p1'], ['ACCOUNTING_ADJUST:a1:x']])('%s: PUT e DELETE → 400, mesmo em uso interno', async (detailKey) => {
    const productId = await newProduct('Internal Use');
    const movementId = await systemMovement(productId, 4, `${detailKey}:${seq}`);

    expect((await put(tables.stockMovements, movementId, { quantity: 9 })).status).toBe(400);
    expect((await del(tables.stockMovements, movementId)).status).toBe(400);
    expect(await stockOf(productId)).toBe(4);
    expect(await movementsOf(productId)).toHaveLength(1);
  });

  it('PUT que troca o detailKey de uma linha do sistema, ou que finge ser uma, → 400', async () => {
    const productId = await newProduct('Internal Use');
    const system = await systemMovement(productId, 4, `ACCOUNTING_PAYABLE:troca${seq}`);
    const manual = await movement(productId, 'In', 1);

    expect((await put(tables.stockMovements, system, { detailKey: 'qualquer' })).status).toBe(400);
    expect((await put(tables.stockMovements, manual.body.data.id, { detailKey: 'ACCOUNTING_PAYABLE:forjado' })).status).toBe(400);
  });

  // A chave é o que diz ao Contas a Pagar e ao ajuste que a linha já existe: uma imitação faria o estorno de verdade ser pulado.
  it.each([['Out'], ['In']] as const)('POST de %s que imita uma linha do sistema → 400 e nada é gravado', async (type) => {
    const productId = await newProduct('Internal Use');
    await systemMovement(productId, 4, `ACCOUNTING_PAYABLE:real${seq}`);

    const res = await movement(productId, type, 1, { detailKey: `ACCOUNTING_PAYABLE:real${seq}:reversal` });

    expect([res.status, await stockOf(productId)]).toEqual([400, 4]);
    expect(await movementsOf(productId)).toHaveLength(1);
  });

  it('POST com outra chave qualquer passa', async () => {
    const productId = await newProduct('Internal Use');

    expect((await movement(productId, 'In', 2, { detailKey: 'inventario-dezembro' })).status).toBe(201);
    expect(await stockOf(productId)).toBe(2);
  });
});

describe('EV-22 — produto que não existe ou é de outra conta', () => {
  it('a resposta é a mesma, 400, e não diz se o produto existe', async () => {
    const alheio = (await post(otherTables.products, { name: 'Alheio', usageType: 'Internal Use' }, other)).body.data.id as string;

    const deOutra = await movement(alheio, 'In', 1);
    const inexistente = await movement(AUSENTE, 'In', 1);

    expect([deOutra.status, inexistente.status]).toEqual([400, 400]);
    expect(String(deOutra.body.message).replace(alheio, 'ID')).toBe(String(inexistente.body.message).replace(AUSENTE, 'ID'));
  });

  it('produto apagado → 400, não 500, ao criar e ao apagar o movimento', async () => {
    const productId = await newProduct('Internal Use');
    const entrada = await movement(productId, 'In', 2);
    await prisma.dynamicTableData.update({ where: { id: productId }, data: { deletedAt: new Date() } });

    expect((await movement(productId, 'Out', 1)).status).toBe(400);
    const res = await del(tables.stockMovements, entrada.body.data.id);
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).toContain('Produto não encontrado');
  });
});

describe('EV-23 — linha nova de estoque não nasce com saldo', () => {
  /** O produto novo já ganha a linha da unidade; apaga para poder criar de novo pela API. */
  async function productWithoutRow(): Promise<string> {
    const productId = await newProduct('Sale');
    await prisma.dynamicTableData.delete({ where: { id: (await unitRow(productId)).id } });
    return productId;
  }

  it.each([[50], [-1]])('stock = %s pela API → 400', async (stock) => {
    const productId = await productWithoutRow();

    const res = await post(tables.productUnits, { productId, unitId, stock });

    expect(res.status).toBe(400);
    expect((await rowsOf(tables.productUnits)).filter((r) => r.data.productId === productId)).toHaveLength(0);
  });

  it('reserved diferente de zero pela API → 400', async () => {
    const productId = await productWithoutRow();

    const res = await post(tables.productUnits, { productId, unitId, stock: 0, reserved: 7 });

    expect(res.status).toBe(400);
    expect((await rowsOf(tables.productUnits)).filter((r) => r.data.productId === productId)).toHaveLength(0);
  });

  it('stock = 0 e reserved = 0 passam', async () => {
    const res = await post(tables.productUnits, { productId: await productWithoutRow(), unitId, stock: 0, reserved: 0 });

    expect(res.status).toBe(201);
  });

  // Sem `stock` o schema do preset já recusa (`required`); a guarda em si não pode ser o motivo.
  it('a guarda deixa passar a linha sem stock', () => {
    expect(() => ProductUnitsStockGuardPlugin.beforeCreate?.({ after: { productId: 'p', unitId: 'u' } } as never)).not.toThrow();
  });

  // Já era assim antes (preset `readOnly`); fica presa aqui porque é o outro lado da mesma porta.
  it('PUT mudando stock numa linha existente → 400', async () => {
    const productId = await newProduct('Sale');

    const res = await put(tables.productUnits, (await unitRow(productId)).id, { stock: 50 });

    expect([res.status, await stockOf(productId)]).toEqual([400, 0]);
  });

  it('o sistema cria com saldo', async () => {
    const productId = await productWithoutRow();

    await getFactory().getDynamicTableService().createTableData(
      { userId: owner.id, role: 'USER' } as never,
      tables.productUnits,
      { data: { productId, unitId, stock: 3 } },
      { isSystem: true },
    );

    expect(await stockOf(productId)).toBe(3);
  });
});
