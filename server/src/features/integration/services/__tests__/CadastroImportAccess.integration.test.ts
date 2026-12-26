/**
 * BE-INCR-IMPORTACAO-PLANILHA IP-7 (acesso), critério 16: lista, resumo e linhas pela pilha real (auth, gate, resolver de
 * unidade e SQLite). 404 para outro dono ou outra unidade, 403 para o funcionário.
 *
 * Run: npx jest src/features/integration/services/__tests__/CadastroImportAccess --selectProjects integration --runInBand
 */
import request from 'supertest';
import prisma from '@/lib/prisma';
import { makeApp, pushTestSchema, resetDb, disconnectDb, seedUser, seedUnit, authHeader } from '@test/helpers';
import { encodeRowIssues } from '@/features/integration/dtos/CadastroImportDto';
import { getFactory } from '@/lib/factory';
import { CoreSystemPreset } from '@/features/dynamicTables/domain/presets';
import { MODULE_TABLE_SOURCES } from '@/features/dynamicTables/domain/presets/modules/registry';

const app = makeApp();
const UNIT = 'unit-acesso';
const OTHER_UNIT = 'unit-acesso-2';

async function seedOwner(username = 'dona') {
  const owner = await seedUser({ username });
  await getFactory()
    .getDynamicTableService()
    .installPresetAsSystem(owner.id, {
      tables: { units: CoreSystemPreset.tables.units, customers: MODULE_TABLE_SOURCES['PES-0'].customers } as never,
    });
  return owner;
}

const seedJob = (ownerId: string, unitId: string, over: Record<string, unknown> = {}) =>
  prisma.accountingDataExchangeJob.create({
    data: {
      userId: ownerId, unitId, direction: 'IMPORT', kind: 'IMPORT_CUSTOMERS', status: 'VALIDATED',
      requestedById: ownerId, originalName: 'clientes.csv', ...over,
    },
  });

type RowSeed = { status?: string; action?: string | null; rawJson?: string; errorMessage?: string | null };

const seedRows = (ownerId: string, jobId: string, rows: RowSeed[]) =>
  prisma.accountingDataExchangeRow.createMany({
    data: rows.map((r, i) => ({
      userId: ownerId, unitId: UNIT, jobId, rowNumber: i + 2, rawJson: r.rawJson ?? '{}',
      status: r.status ?? 'VALID', action: r.action === undefined ? 'CREATE' : r.action, errorMessage: r.errorMessage ?? null,
    })),
  });

const url = (unitId: string, rest = '') => `/api/cadastro-imports/${unitId}/jobs${rest}`;

beforeAll(() => {
  pushTestSchema();
}, 120000);
afterEach(async () => {
  await resetDb();
});
afterAll(async () => {
  await disconnectDb();
});

async function setup() {
  const owner = await seedOwner();
  await seedUnit({ userId: owner.id, id: UNIT });
  await seedUnit({ userId: owner.id, id: OTHER_UNIT });
  return { owner, auth: authHeader({ id: owner.id, username: owner.username }) };
}

describe('lista, resumo e linhas', () => {
  it('lista da mais nova para a mais antiga, filtra por tipo e conta por ação e estado', async () => {
    const { owner, auth } = await setup();
    const antigo = await seedJob(owner.id, UNIT, { createdAt: new Date('2026-01-01T10:00:00Z'), kind: 'IMPORT_SERVICES' });
    const novo = await seedJob(owner.id, UNIT, { totalRows: 4, validRows: 3, invalidRows: 1, committedRows: 1 });
    await seedRows(owner.id, novo.id, [
      { status: 'COMMITTED', action: 'CREATE' },
      { status: 'VALID', action: 'UPDATE' },
      { status: 'FAILED', action: 'SKIP' },
      { status: 'INVALID', action: null },
    ]);
    await prisma.accountingDataExchangeJob.create({
      data: { userId: owner.id, unitId: UNIT, direction: 'IMPORT', kind: 'IMPORT_JOURNAL_ENTRIES', status: 'VALIDATED', requestedById: owner.id },
    });

    const all = await request(app).get(url(UNIT)).set(auth);
    expect(all.status).toBe(200);
    expect(all.body.data.items.map((j: { id: string }) => j.id)).toEqual([novo.id, antigo.id]);
    expect(all.body.data).toMatchObject({ total: 2, page: 1, limit: 20 });
    expect(all.body.data.items[0]).toMatchObject({
      totalRows: 4, toCreate: 1, toUpdate: 1, toSkip: 1, committedRows: 1, failedRows: 1, remaining: 1,
      undoneRows: 0, keptRows: 0, personalDataPurged: false, originalName: 'clientes.csv',
    });
    const created = new Date(all.body.data.items[1].createdAt).getTime();
    expect(new Date(all.body.data.items[1].previewExpiresAt).getTime() - created).toBe(30 * 24 * 60 * 60 * 1000);

    const only = await request(app).get(url(UNIT)).query({ kind: 'IMPORT_SERVICES' }).set(auth);
    expect(only.body.data.items.map((j: { id: string }) => j.id)).toEqual([antigo.id]);
    expect((await request(app).get(url(UNIT)).query({ limit: 51 }).set(auth)).status).toBe(400);
  });

  it('linhas: 201 registros com limite 200 trazem o total e a segunda página; limite 201 é recusado', async () => {
    const { owner, auth } = await setup();
    const job = await seedJob(owner.id, UNIT, { totalRows: 201 });
    await seedRows(owner.id, job.id, Array.from({ length: 201 }, () => ({})));

    const first = await request(app).get(url(UNIT, `/${job.id}/rows`)).query({ limit: 200 }).set(auth);
    expect(first.body.data.items).toHaveLength(200);
    expect(first.body.data.total).toBe(201);
    const second = await request(app).get(url(UNIT, `/${job.id}/rows`)).query({ limit: 200, page: 2 }).set(auth);
    expect(second.body.data.items.map((r: { rowNumber: number }) => r.rowNumber)).toEqual([202]);
    expect((await request(app).get(url(UNIT, `/${job.id}/rows`)).query({ limit: 201 }).set(auth)).status).toBe(400);
  });

  it('job que ainda guarda qualquer dado pessoal não aparece como limpo', async () => {
    const { owner, auth } = await setup();
    const raw = await seedJob(owner.id, UNIT);
    await seedRows(owner.id, raw.id, [{ rawJson: '' }, { rawJson: '[["nome","Ana"]]' }]);
    const normalized = await seedJob(owner.id, UNIT);
    await seedRows(owner.id, normalized.id, [{ rawJson: '' }]);
    await prisma.accountingDataExchangeRow.updateMany({ where: { jobId: normalized.id }, data: { normalizedJson: '{}' } });

    const res = await request(app).get(url(UNIT)).set(auth);
    expect(res.body.data.items.map((j: { personalDataPurged: boolean }) => j.personalDataPurged)).toEqual([false, false]);
  });

  it('linhas: filtra por estado e devolve erros e avisos; job limpo aparece como sem dados pessoais', async () => {
    const { owner, auth } = await setup();
    const job = await seedJob(owner.id, UNIT);
    const issues = encodeRowIssues([{ field: 'email', code: 'INVALID_VALUE', message: 'A coluna "email" não é válida.' }]);
    await seedRows(owner.id, job.id, [
      { status: 'VALID', rawJson: '' },
      { status: 'INVALID', action: null, rawJson: '', errorMessage: issues.errorMessage },
    ]);

    const rows = await request(app).get(url(UNIT, `/${job.id}/rows`)).query({ status: 'INVALID' }).set(auth);
    expect(rows.body.data.total).toBe(1);
    expect(rows.body.data.items[0]).toEqual({
      rowNumber: 3, status: 'INVALID', action: null, externalCode: null, warnings: [],
      errors: [{ field: 'email', code: 'INVALID_VALUE', message: 'A coluna "email" não é válida.' }],
    });
    const summary = await request(app).get(url(UNIT, `/${job.id}`)).set(auth);
    expect(summary.body.data.personalDataPurged).toBe(true);
  });
});

describe('quem não pode', () => {
  it('404 para outra unidade do mesmo dono, para outro dono e para unidade que não é dele', async () => {
    const { owner, auth } = await setup();
    const job = await seedJob(owner.id, UNIT);
    const other = await seedOwner('outra');
    await seedUnit({ userId: other.id, id: 'unit-da-outra' });
    const otherAuth = authHeader({ id: other.id, username: other.username });

    for (const rest of [`/${job.id}`, `/${job.id}/rows`]) {
      expect((await request(app).get(url(OTHER_UNIT, rest)).set(auth)).status).toBe(404);
      expect((await request(app).get(url('unit-da-outra', rest)).set(otherAuth)).status).toBe(404);
      expect((await request(app).get(url(UNIT, rest)).set(otherAuth)).status).toBe(404);
    }
    expect((await request(app).get(url(UNIT)).set(otherAuth)).status).toBe(404);
    expect((await request(app).get(url('unit-da-outra')).set(otherAuth)).body.data.total).toBe(0);
  });

  it('funcionário: 403 MEMBER_ROUTE_NOT_ENABLED em toda rota; sem sessão: 401', async () => {
    const { owner } = await setup();
    const job = await seedJob(owner.id, UNIT);
    const member = await seedUser({ username: 'ana' });
    await prisma.tenantMembership.create({
      data: { tenantUserId: owner.id, memberUserId: member.id, status: 'ACTIVE', invitedById: owner.id },
    });
    const memberAuth = authHeader({ id: member.id, username: member.username });

    for (const rest of ['', `/${job.id}`, `/${job.id}/rows`]) {
      const res = await request(app).get(url(UNIT, rest)).set(memberAuth);
      expect({ rest, status: res.status, code: res.body.code }).toEqual({ rest, status: 403, code: 'MEMBER_ROUTE_NOT_ENABLED' });
      expect((await request(app).get(url(UNIT, rest))).status).toBe(401);
    }
  });
});
