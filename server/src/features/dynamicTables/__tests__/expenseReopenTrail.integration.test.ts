/**
 * L-20261225-171723-c64b (dono 25/12: "Sim, com registro"): reabrir despesa paga continua permitido e o ledger de
 * versões das DynamicTables guarda quem, quando, antes e depois. Banco real, API real, schema real do preset.
 */
import request from 'supertest';
import prisma from '@/lib/prisma';
import { makeApp, pushTestSchema, resetDb, disconnectDb, seedUser, seedDynamicTable, seedUnit, authHeader } from '@test/helpers';
import { expensesModule } from '../domain/presets/modules/finance/ExpensesModule';

const app = makeApp();
const PAID = {
  description: 'Aluguel', amount: 100, paymentDate: '2026-12-10', category: 'Fixed Cost', paymentStatus: 'Paid',
};

beforeAll(() => {
  pushTestSchema();
}, 120000);
afterEach(async () => {
  await resetDb();
});
afterAll(async () => {
  await disconnectDb();
});

async function paidExpense() {
  const user = await seedUser({ username: 'owner' });
  const auth = authHeader({ id: user.id, username: user.username });
  const unit = await seedUnit({ id: 'cmunidadedespesa00000001', userId: user.id });
  const schema = {
    ...expensesModule.schema,
    fields: expensesModule.schema.fields.map(f => (f.name === 'unitId' ? { ...f, relation: { targetTable: unit.dynamicTableId } } : f)),
  };
  const table = await seedDynamicTable({ userId: user.id, name: 'Despesas', internalName: 'expenses', category: 'finance', schema });
  const created = await request(app).post(`/api/dynamic-tables/${table.id}/data`).set(auth).send({ data: { ...PAID, unitId: unit.id } });
  expect(created.status).toBe(201);
  const rowUrl = `/api/dynamic-tables/${table.id}/data/${created.body.data.id as string}`;
  const put = (data: Record<string, unknown>) => request(app).put(rowUrl).set(auth).send({ data });
  const versions = () => prisma.dynamicTableRowVersion.findMany({ where: { dataId: created.body.data.id }, orderBy: { version: 'asc' } });
  const current = async () => (await prisma.dynamicTableData.findUniqueOrThrow({ where: { id: created.body.data.id } })).data as Record<string, unknown>;
  return { user, auth, rowUrl, put, versions, current };
}

describe('despesa paga: reabertura com trilha', () => {
  it('reabrir grava quem, quando e o registro de antes e de depois', async () => {
    const e = await paidExpense();
    const startedAt = Date.now();
    expect((await e.put({ paymentStatus: 'Pending' })).status).toBe(200);

    const [before, after, ...rest] = await e.versions();
    expect(rest).toEqual([]);
    expect(before.data).toMatchObject({ paymentStatus: 'Paid', amount: 100 });
    expect(after).toMatchObject({ op: 'UPDATE', origin: 'DIRECT', actorUserId: e.user.id });
    expect(after.data).toMatchObject({ paymentStatus: 'Pending', amount: 100 });
    expect(after.createdAt.getTime()).toBeGreaterThanOrEqual(startedAt - 1000);

    const diff = await request(app).get(`${e.rowUrl}/versions/2/diff`).set(e.auth);
    expect(diff.body.data.changes).toEqual([expect.objectContaining({ field: 'paymentStatus', before: 'Paid', after: 'Pending' })]);
  });

  it.each([
    ['com o status continuando Paga', { amount: 200 }],
    ['com o status repetido como Paga', { amount: 200, paymentStatus: 'Paid' }],
    ['no mesmo pedido que reabre', { amount: 200, paymentStatus: 'Pending' }],
  ])('valor novo %s é recusado e nada é gravado', async (_label, data) => {
    const e = await paidExpense();
    const res = await e.put(data);
    expect(res.status).toBe(400);
    expect(await e.current()).toMatchObject({ amount: 100, paymentStatus: 'Paid' });
    expect(await e.versions()).toHaveLength(1);
  });

  it('primeiro reabre, depois edita: cada passo vira uma versão', async () => {
    const e = await paidExpense();
    expect((await e.put({ paymentStatus: 'Pending' })).status).toBe(200);
    expect((await e.put({ amount: 200 })).status).toBe(200);
    expect((await e.put({ paymentStatus: 'Paid' })).status).toBe(200);
    const trail = (await e.versions()).map(v => v.data as Record<string, unknown>);
    expect(trail.map(d => [d.paymentStatus, d.amount])).toEqual([['Paid', 100], ['Pending', 100], ['Pending', 200], ['Paid', 200]]);
  });

  it('restaurar uma versão antiga não troca o valor de despesa paga', async () => {
    const e = await paidExpense();
    await e.put({ paymentStatus: 'Pending' });
    await e.put({ amount: 200 });
    await e.put({ paymentStatus: 'Paid' });
    const res = await request(app).post(`${e.rowUrl}/versions/1/restore`).set(e.auth).send({});
    expect(res.status).toBe(400);
    expect(await e.current()).toMatchObject({ amount: 200, paymentStatus: 'Paid' });
    expect(await e.versions()).toHaveLength(4);
  });
});
