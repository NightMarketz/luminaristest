/**
 * L-20261127-005026-eb36 (dono: "Recusar também ao criar"): campo só de leitura enviado na criação responde 400, como
 * na edição. Padrões e plugins seguem preenchendo, e o caminho de sistema do motor segue gravando.
 */
import request from 'supertest';
import prisma from '@/lib/prisma';
import { getFactory } from '@/lib/factory';
import { makeApp, pushTestSchema, resetDb, disconnectDb, seedUser, seedDynamicTable, authHeader, ctxFor } from '@test/helpers';

const app = makeApp();
const SCHEMA = {
  fields: [
    { name: 'title', label: 'Título', type: 'string', required: true },
    { name: 'reserved', label: 'Reservado', type: 'number', required: false, readOnly: true, defaultValue: 0 },
    { name: 'catalogUnitPrice', label: 'Preço', type: 'number', required: false, readOnly: true },
  ],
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

async function setup(internalName = 'ro_table') {
  const user = await seedUser({ username: 'owner' });
  const auth = authHeader({ id: user.id, username: user.username });
  const table = await seedDynamicTable({ userId: user.id, internalName, schema: SCHEMA });
  const post = (data: Record<string, unknown>) => request(app).post(`/api/dynamic-tables/${table.id}/data`).set(auth).send({ data });
  const count = () => prisma.dynamicTableData.count({ where: { dynamicTableId: table.id } });
  return { user, table, post, count };
}

describe('criação — campo só de leitura', () => {
  it.each([
    ['valor novo', 5],
    ['valor igual ao padrão', 0],
    ['nulo', null],
    ['vazio', ''],
  ])('%s → 400 e nada é gravado', async (_label, reserved) => {
    const s = await setup();
    const res = await s.post({ title: 'a', reserved });
    expect(res.status).toBe(400);
    expect(await s.count()).toBe(0);
  });

  it('o marcador de sistema no corpo do pedido não abre o caminho', async () => {
    const s = await setup();
    expect((await s.post({ title: 'a', reserved: 5, __isSystem: true })).status).toBe(400);
  });

  it('sem o campo, a criação passa e o padrão preenche', async () => {
    const s = await setup();
    const res = await s.post({ title: 'a' });
    expect(res.status).toBe(201);
    expect(res.body.data.data.reserved).toBe(0);
  });

  it('o caminho de sistema grava o campo', async () => {
    const s = await setup();
    const row = await getFactory().getDynamicTableService().createTableData(
      ctxFor({ id: s.user.id, username: s.user.username }), s.table.id, { data: { title: 'a', reserved: 5 } }, { isSystem: true },
    );
    expect((row.data as Record<string, unknown>).reserved).toBe(5);
  });

  it('preço de catálogo do item de venda é gravado por quem cria; em outra tabela é recusado', async () => {
    const items = await setup('saleItems');
    expect((await items.post({ title: 'a', catalogUnitPrice: 50 })).status).toBe(201);
    expect((await items.post({ title: 'a', reserved: 5 })).status).toBe(400);
    await resetDb();
    const other = await setup();
    expect((await other.post({ title: 'a', catalogUnitPrice: 50 })).status).toBe(400);
  });
});
