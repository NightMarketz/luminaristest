/**
 * PAIS-NA-BORDA F4: pela API, com o registro que a factory compõe. Tabela gravada antes da mudança com `cpf`, `cnpj`
 * e `phone` continua conferindo igual; definição com formato que ninguém declara é recusada e nada é gravado.
 *
 * Run via `npm run test:integration`.
 */
import request from 'supertest';
import {
  makeApp, pushTestSchema, resetDb, disconnectDb, seedUser, seedDynamicTable, authHeader,
} from '@test/helpers';
import prisma from '../../../lib/prisma';
import { proposalDataIssue } from '../public/proposalData';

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

const fields = [
  { name: 'title', label: 'Título', type: 'string', required: true },
  { name: 'cpf', label: 'CPF', type: 'string', required: false, format: 'cpf' },
  { name: 'cnpj', label: 'CNPJ', type: 'string', required: false, format: 'cnpj' },
  { name: 'phone', label: 'Telefone', type: 'string', required: false, format: 'phone' },
];

async function owner() {
  const user = await seedUser({ username: 'owner' });
  return { user, auth: authHeader({ id: user.id, username: user.username }) };
}

describe('tabela que já existe continua gravando igual', () => {
  it('cpf, cnpj e phone: valor válido grava; inválido → 400 com a mensagem do formato', async () => {
    const { user, auth } = await owner();
    const table = await seedDynamicTable({ userId: user.id, name: 'Contatos', schema: { fields } });
    const post = (data: Record<string, unknown>) =>
      request(app).post(`/api/dynamic-tables/${table.id}/data`).set(auth).send({ data });

    const ok = await post({ title: 'Ana', cpf: '529.982.247-25', cnpj: '12ABC34501DE35', phone: '(11) 99999-0000' });
    expect(ok.status).toBe(201);
    expect(ok.body.data.data).toMatchObject({ cpf: '529.982.247-25', cnpj: '12ABC34501DE35', phone: '(11) 99999-0000' });

    const cases = [
      ['cpf', '52998224726', 'CPF/CNPJ inválido. CPF deve ter 11 dígitos ou CNPJ deve ter 14 dígitos.'],
      ['cnpj', '12ABC34501DE36', 'CNPJ inválido. Deve conter 14 posições: 12 letras ou números e 2 dígitos'],
      ['phone', '999990000', 'Telefone inválido. Deve conter 10 ou 11 dígitos numéricos.'],
    ] as const;
    for (const [name, value, message] of cases) {
      const bad = await post({ title: 'Ana', [name]: value });
      expect(bad.status).toBe(400);
      expect(JSON.stringify(bad.body)).toContain(message);
    }
    expect(await prisma.dynamicTableData.count({ where: { dynamicTableId: table.id } })).toBe(1);
  });

  it('a conferência de proposta recebe o mesmo registro da factory', () => {
    expect(proposalDataIssue({ title: 'Ana', cpf: '52998224725' }, { fields }, false, 'Contatos')).toBeNull();
  });
});

describe('definição com formato que ninguém declara (criação pelo usuário)', () => {
  const rut = { name: 'chileanRut', label: 'RUT', type: 'string', required: false, format: 'rut' };

  it.each([
    ['campo extra numa tabela do preset', { addedFields: { customers: [rut] } }],
    ['tabela nova', { addedTables: [{ key: 'chileans', name: 'Clientes do Chile', fields: [rut] }] }],
  ])('%s: 400 UNKNOWN_FIELD_FORMAT com o nome do campo, e nada é gravado', async (_case, custom) => {
    const { auth } = await owner();
    const res = await request(app)
      .post('/api/dashboard/create')
      .set(auth)
      .send({ mode: 'custom', presetKey: 'beautySalon', removedTables: [], unit: { name: 'U' }, ...custom });

    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).toContain('UNKNOWN_FIELD_FORMAT');
    expect(JSON.stringify(res.body)).toContain('chileanRut');
    expect(await prisma.dynamicTable.count()).toBe(0);
  });
});
