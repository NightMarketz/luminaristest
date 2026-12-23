/**
 * L-20261222-150616-c693 — o formulário manda `null` no campo que a pessoa apagou. Prova, com banco real e pela
 * API, que o `null` passa pelo DTO e pelo SchemaValidator de cada tipo e que a leitura seguinte não traz o valor antigo.
 *
 * Run via `npm run test:integration`.
 */
import request from 'supertest';
import {
  makeApp, pushTestSchema, resetDb, disconnectDb, seedUser, seedDynamicTable, seedDynamicTableData, authHeader,
} from '@test/helpers';

const app = makeApp();

beforeAll(() => {
  pushTestSchema();
}, 120000);

afterEach(async () => {
  await resetDb();
});

afterAll(async () => {
  await disconnectDb();
});

describe('PUT de linha com null em campo opcional', () => {
  it('grava null em todos os tipos, a releitura não traz o valor antigo e o que não veio continua', async () => {
    const user = await seedUser({ username: 'owner' });
    const auth = authHeader({ id: user.id, username: user.username });
    const target = await seedDynamicTable({ userId: user.id, name: 'Alvo' });
    const related = await seedDynamicTableData({ dynamicTableId: target.id, data: { title: 'r' } });
    const relation = { targetTable: target.id };
    const table = await seedDynamicTable({
      userId: user.id,
      name: 'Contatos',
      schema: {
        fields: [
          { name: 'title', label: 'Título', type: 'string', required: true },
          { name: 'phone', label: 'Telefone', type: 'string', format: 'phone' },
          { name: 'email', label: 'E-mail', type: 'string', format: 'email', unique: true },
          { name: 'qty', label: 'Qtd', type: 'number', validation: { minValue: 1 } },
          { name: 'birth', label: 'Data', type: 'date' },
          { name: 'nextAt', label: 'Quando', type: 'datetime' },
          { name: 'kind', label: 'Tipo', type: 'select', options: ['a', 'b'] },
          { name: 'owner', label: 'Dono', type: 'relation', relation },
          { name: 'tags', label: 'Marcas', type: 'relation', relation: { ...relation, allowMultiple: true } },
          { name: 'note', label: 'Nota', type: 'string' },
        ],
      },
    });
    const cleared = {
      phone: null, email: null, qty: null, birth: null, nextAt: null, kind: null, owner: null, tags: null,
    };
    const row = await seedDynamicTableData({
      dynamicTableId: table.id,
      data: {
        title: 'Ana', phone: '(11) 99999-0000', email: 'ana@example.com', qty: 3, birth: '2026-01-02',
        nextAt: '2026-10-24T15:30:00.000Z', kind: 'a', owner: related.id, tags: [related.id], note: 'fica',
      },
    });

    const put = await request(app)
      .put(`/api/dynamic-tables/${table.id}/data/${row.id}`)
      .set(auth)
      .send({ data: cleared });
    expect(put.status).toBe(200);

    const list = await request(app).get(`/api/dynamic-tables/${table.id}/data`).set(auth);
    expect(list.status).toBe(200);
    const items = Array.isArray(list.body.data) ? list.body.data : list.body.data.data;
    expect(items.find((r: { id: string }) => r.id === row.id).data).toEqual({ title: 'Ana', note: 'fica', ...cleared });

    // O rótulo de relação não pode virar o texto "null" quando o campo de exibição foi apagado.
    const lookup = await request(app)
      .post('/api/dynamic-tables/lookup')
      .set(auth)
      .send({ lookups: [{ tableId: table.id, recordIds: [row.id], displayField: 'phone' }] });
    expect(lookup.status).toBe(200);
    expect(lookup.body.data[table.id][row.id]).toBe('Ana');
  });
});
