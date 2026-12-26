/**
 * BE-INCR-IMPORTACAO-PLANILHA IP-21, critérios 20 e 21: cliente sem e-mail pela API e o ajuste das tabelas instaladas
 * (`scripts/customers-email-rollout.ts`).
 *
 * Run: npx jest src/features/integration/__tests__/customersEmailOptional --selectProjects integration --runInBand
 */
import request from 'supertest';
import prisma from '@/lib/prisma';
import { makeApp, pushTestSchema, resetDb, disconnectDb, seedUser, authHeader } from '@test/helpers';
import { DynamicTableRepository } from '@/features/dynamicTables/repositories/DynamicTableRepository';
import { DynamicTablePolicy } from '@/features/dynamicTables/policies/DynamicTablePolicy';
import { DynamicTableService } from '@/features/dynamicTables/services/DynamicTableService';
import { CoreSystemPreset } from '@/features/dynamicTables/domain/presets';
import { MODULE_TABLE_SOURCES } from '@/features/dynamicTables/domain/presets/modules/registry';
import type { ITableSchema } from '@/features/dynamicTables/models/DynamicTable.model';
import { parseRolloutArgs, runCustomersEmailRollout } from '@/scripts/customers-email-rollout';
import { dynamicTableSchemaValidator } from '../../../lib/factory';

const app = makeApp();
const repo = new DynamicTableRepository();
const service = new DynamicTableService(repo, new DynamicTablePolicy(), dynamicTableSchemaValidator);

type PresetTable = { name: string; description: string; category: string; schema: ITableSchema };
const customers = MODULE_TABLE_SOURCES['PES-0'].customers as unknown as PresetTable;
const suppliers = MODULE_TABLE_SOURCES['PES-FORN'].suppliers as unknown as PresetTable;
const { employees, units } = CoreSystemPreset.tables as unknown as Record<string, PresetTable>;

const OWNER_FIELD = { name: 'apelido', label: 'Apelido', type: 'string' as const, required: true };

/** A tabela de clientes como era instalada antes: e-mail obrigatório, mais um campo do dono no meio. */
function legacyCustomers(extra: ITableSchema['fields'] = [OWNER_FIELD]): PresetTable {
  const fields = customers.schema.fields.map((f) => (f.name === 'email' ? { ...f, required: true } : f));
  return { ...customers, schema: { ...customers.schema, fields: [...fields.slice(0, 2), ...extra, ...fields.slice(2)] } };
}

async function install(userId: string, tables: Record<string, PresetTable>) {
  await service.installPresetAsSystem(userId, { tables: { units, ...tables } as never });
}
async function schemaOf(userId: string, internalName: string): Promise<ITableSchema> {
  const table = await repo.findTableByInternalName(userId, internalName);
  if (!table) throw new Error(`tabela ${internalName} ausente`);
  return table.schema as unknown as ITableSchema;
}
const updatedAtOf = async (userId: string) =>
  (await prisma.dynamicTable.findMany({ where: { userId }, select: { internalName: true, updatedAt: true }, orderBy: { internalName: 'asc' } }));

function spyEffects() {
  const structure: string[] = [];
  return { structure, effects: { afterDataWrite: () => undefined, afterStructureWrite: async (owner: string) => void structure.push(owner) } };
}

beforeAll(() => {
  pushTestSchema();
}, 120000);
afterEach(async () => {
  await resetDb();
});
afterAll(async () => {
  await disconnectDb();
});

describe('critério 20: clientes sem e-mail pela API', () => {
  it('grava dois sem e-mail, recusa o e-mail repetido e recusa e-mail vazio', async () => {
    const owner = await seedUser({ username: 'owner' });
    await install(owner.id, { customers });
    const tableId = (await repo.findTableByInternalName(owner.id, 'customers'))!.id;
    const unit = await service.createTableData(
      { id: owner.id, userId: owner.id, tenantUserId: owner.id, actorKind: 'OWNER', access: null, role: 'USER' } as never,
      (await repo.findTableByInternalName(owner.id, 'units'))!.id,
      { data: { name: 'Loja' } } as never,
    );
    const post = (data: Record<string, unknown>) =>
      request(app)
        .post(`/api/dynamic-tables/${tableId}/data`)
        .set(authHeader({ id: owner.id, username: owner.username }))
        .send({ data: { unitId: unit.id, ...data } });

    expect((await post({ name: 'Sem um' })).status).toBe(201);
    expect((await post({ name: 'Sem dois' })).status).toBe(201);
    expect((await post({ name: 'Com', email: 'maria@t.co' })).status).toBe(201);
    const repeated = await post({ name: 'Repetido', email: 'maria@t.co' });
    expect(repeated.status).toBe(400);
    expect(repeated.body.message).toMatch(/'Email' already exists and must be unique/);
    expect((await post({ name: 'Vazio', email: '' })).status).toBe(400);
    expect((await repo.findAllDataByTableId(tableId)).length).toBe(3);
  });
});

describe('critério 21: ajuste das tabelas instaladas', () => {
  it('só o required do e-mail de customers muda; rodar de novo não grava nada', async () => {
    const owner = await seedUser({ username: 'owner' });
    await install(owner.id, { customers: legacyCustomers(), employees, suppliers });
    const before = { c: await schemaOf(owner.id, 'customers'), e: await schemaOf(owner.id, 'employees'), s: await schemaOf(owner.id, 'suppliers') };
    const { structure, effects } = spyEffects();

    const dry = await runCustomersEmailRollout({ dryRun: true, effects });
    expect(dry.counts).toEqual({ would_change: 1 });
    expect(await schemaOf(owner.id, 'customers')).toEqual(before.c);
    expect(structure).toEqual([]);

    const first = await runCustomersEmailRollout({ effects });
    expect(first).toMatchObject({ counts: { changed: 1 }, failures: [] });
    const expected = { ...before.c, fields: before.c.fields.map((f) => (f.name === 'email' ? { ...f, required: false } : f)) };
    const after = await schemaOf(owner.id, 'customers');
    expect(after).toEqual(expected);
    expect(after.fields.map((f) => f.name)).toEqual(before.c.fields.map((f) => f.name));
    expect(after.fields).toContainEqual(OWNER_FIELD);
    expect(await schemaOf(owner.id, 'employees')).toEqual(before.e);
    expect(await schemaOf(owner.id, 'suppliers')).toEqual(before.s);
    expect(structure).toEqual([owner.id]);

    const stamps = await updatedAtOf(owner.id);
    const second = await runCustomersEmailRollout({ effects });
    expect(second.counts).toEqual({ already_optional: 1 });
    expect(await updatedAtOf(owner.id)).toEqual(stamps);
    expect(structure).toEqual([owner.id]);
  });

  it('pula conta sem o campo e uma conta com erro não para as outras; o relatório não traz dado pessoal', async () => {
    const semCampo = await seedUser({ username: 'sem-campo', email: 'sem@t.co' });
    const quebrada = await seedUser({ username: 'quebrada', email: 'quebrada@t.co' });
    const boa = await seedUser({ username: 'boa', email: 'boa@t.co' });
    const noEmail = { ...customers, schema: { ...customers.schema, fields: customers.schema.fields.filter((f) => f.name !== 'email') } };
    await install(semCampo.id, { customers: noEmail });
    await install(quebrada.id, { customers: legacyCustomers() });
    await install(boa.id, { customers: legacyCustomers() });
    // Relação apontando para tabela inexistente: o update de esquema desta conta recusa.
    const broken = await schemaOf(quebrada.id, 'customers');
    await prisma.dynamicTable.updateMany({
      where: { userId: quebrada.id, internalName: 'customers' },
      data: {
        schema: { ...broken, fields: [...broken.fields, { name: 'x', label: 'X', type: 'relation', required: false, relation: { targetTable: 'cnaoexiste000000000000000' } }] } as never,
      },
    });

    const report = await runCustomersEmailRollout({ effects: spyEffects().effects });

    expect(report.counts).toEqual({ no_field: 1, changed: 1, failed: 1 });
    expect(report.failures).toEqual([expect.objectContaining({ userId: quebrada.id })]);
    expect((await schemaOf(boa.id, 'customers')).fields.find((f) => f.name === 'email')?.required).toBe(false);
    expect(JSON.stringify(report)).not.toContain('@t.co');
    expect(JSON.stringify(report)).not.toContain('sem-campo@');
  });

  it('argumento desconhecido não vira gravação', () => {
    expect(parseRolloutArgs([])).toEqual({ dryRun: false });
    expect(parseRolloutArgs(['--dry-run'])).toEqual({ dryRun: true });
    expect(() => parseRolloutArgs(['--dryrun'])).toThrow(/--dry-run/);
  });
});
