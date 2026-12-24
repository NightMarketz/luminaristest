/**
 * BE-INCR-ESCALA-BASE PR-2 — o rollout numa instância de antes da escala: itens 22 (migração), 23 (readOnly), 27
 * (noOverlap novo) e F-ESC-18 (fuso padrão da borda), pelo script `scheduling-rollout.ts`. Idempotente.
 *
 * Run: npx jest src/features/scheduling/__tests__/schedulingRollout.integration.test.ts --selectProjects integration --runInBand
 */
import prisma from '@/lib/prisma';
import { pushTestSchema, resetDb, disconnectDb } from '@test/helpers';
import { DynamicTableRepository } from '@/features/dynamicTables/repositories/DynamicTableRepository';
import { DynamicTablePolicy } from '@/features/dynamicTables/policies/DynamicTablePolicy';
import { DynamicTableService } from '@/features/dynamicTables/services/DynamicTableService';
import { dynamicTableSchemaValidator } from '../../../lib/factory';
import { CoreSystemPreset } from '@/features/dynamicTables/domain/presets';
import { composeModuleTables } from '@/features/dynamicTables/domain/presets/modules/registry';
import { resolveModuleSelection } from '@/features/dynamicTables/domain/presets/modules/moduleSelection';
import type { ITableSchema } from '@/features/dynamicTables/models/DynamicTable.model';
import { runSchedulingRollout, SchedulingRolloutFailedError } from '@/scripts/scheduling-rollout';
import { Role } from '@/features/users/models/User.model';
import type { UserContext } from '@/lib/authUtils';

const repo = new DynamicTableRepository();
const service = new DynamicTableService(repo, new DynamicTablePolicy(), dynamicTableSchemaValidator);
const A = 'ownerA';
const ctx: UserContext = { id: A, userId: A, tenantUserId: A, actorKind: 'OWNER', access: null, name: A, username: A, email: 'a@t.co', userEmail: 'a@t.co', role: Role.USER, userRole: Role.USER, createdAt: new Date(), updatedAt: new Date() };

async function tableOf(internalName: string) {
  const t = await repo.findTableByInternalName(A, internalName);
  if (!t) throw new Error(`tabela ${internalName} ausente`);
  return t;
}
type Row = Record<string, unknown> & { id: string };
const rows = async (internalName: string): Promise<Row[]> =>
  (await repo.findAllDataByTableId((await tableOf(internalName)).id)).map((r) => ({ ...(r.data as Record<string, unknown>), id: r.id }));

/** Instância de antes da escala: Core e agenda no formato antigo (sem as 4 tabelas, sem os campos novos, noOverlap antigo). */
async function seedLegacyInstance() {
  await prisma.user.create({ data: { id: A, username: A, email: 'a@t.co', password: 'x', role: Role.USER } });
  const { resources, schedules, scheduleShifts, scheduleExceptions, ...core } = CoreSystemPreset.tables;
  void resources; void schedules; void scheduleShifts; void scheduleExceptions;
  const strip = (t: { schema: ITableSchema }, drop: string[], extra: Partial<ITableSchema> = {}) => ({
    ...t,
    schema: { ...t.schema, fields: t.schema.fields.filter((f) => !drop.includes(f.name)).map((f) => (f.name === 'workSchedule' ? { ...f, readOnly: undefined } : f)), ...extra },
  });
  const agenda = composeModuleTables(resolveModuleSelection(['VEN-SERV', 'AGE-0']));
  const legacy = {
    ...core,
    ...agenda,
    units: strip(core.units, ['timeZone']),
    employees: strip(core.employees, [], { deleteConstraints: [] }),
    appointments: strip(agenda.appointments, ['resourceId', 'availabilityOverride', 'availabilityOverrideReason'], {
      noOverlap: [{ startField: 'startAt', endField: 'endAt', scopeFields: ['unitId', 'responsibleEmployeeId'] }],
    }),
  };
  await service.installPresetAsSystem(A, { tables: legacy as never });
  const mk = async (t: string, data: Record<string, unknown>) => service.createTableData(ctx, (await tableOf(t)).id, { data } as never);
  const unit = await mk('units', { name: 'Loja' });
  // Formatos reais do FE: `active` ausente, `active: false` com horário, `start` vazio.
  const ana = await mk('employees', {
    name: 'Ana', role: 'x', email: 'ana@a.co', unitId: unit.id,
    workSchedule: { monday: { start: '09:00', end: '18:00' }, tuesday: { start: '09:00', end: '18:00', active: false }, wednesday: { start: '', end: '' } },
  });
  const bia = await mk('employees', { name: 'Bia', role: 'x', email: 'bia@a.co', workSchedule: { friday: { start: '10:00', end: '14:00', active: true } } });
  const caio = await mk('employees', { name: 'Caio', role: 'x', email: 'caio@a.co', unitId: unit.id });
  return { unitId: unit.id, ana: ana.id, bia: bia.id, caio: caio.id };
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

describe('L-20261127-123355-d189 — erro numa instância não interrompe as outras', () => {
  it('as demais rodam e o erro sai no fim, com o dono que falhou', async () => {
    for (const id of ['ownerA', 'ownerB', 'ownerC']) {
      await prisma.user.create({ data: { id, username: id, email: `${id}@t.co`, password: 'x', role: Role.USER } });
      await service.installPresetAsSystem(id, { tables: CoreSystemPreset.tables });
    }
    const seen: string[] = [];
    const effects = {
      afterDataWrite: () => undefined,
      afterStructureWrite: async (owner: string) => {
        seen.push(owner);
        if (seen.length === 1) throw new Error('falha de teste');
      },
    };

    const error = await runSchedulingRollout(new Date('2026-11-27T12:00:00Z'), effects).then(
      () => null,
      (e: SchedulingRolloutFailedError) => e,
    );

    expect(seen).toHaveLength(3);
    expect(error).toBeInstanceOf(SchedulingRolloutFailedError);
    expect(error!.failures).toEqual([{ userId: seen[0], error: 'Error: falha de teste' }]);
    expect(error!.instances.map((i) => i.userId)).toEqual(seen.slice(1));
  });
});

describe('rollout da escala numa instância de antes dela', () => {
  it('instala, aplica o esquema, grava o fuso padrão e migra o workSchedule; a 2ª rodada não muda nada', async () => {
    const s = await seedLegacyInstance();
    const now = new Date('2026-11-27T12:00:00Z');
    const structureWrites: string[] = [];
    const effects = { afterDataWrite: () => undefined, afterStructureWrite: async (owner: string) => void structureWrites.push(owner) };
    const [first] = await runSchedulingRollout(now, effects);
    // O script orquestra as escritas: chama o efeito pós-escrita (KPI + KnowledgeGraph) do dono.
    expect(structureWrites).toEqual([A]);
    expect(first.installed).toEqual(['resources', 'schedules', 'scheduleShifts', 'scheduleExceptions']);
    expect(first.patched).toEqual(['employees', 'appointments']);
    expect(first.unitsWithDefaultTimeZone).toBe(1);
    expect(first.migration).toEqual({ migrated: 2, alreadyMigrated: 0, withoutWorkDays: 1, shifts: 2 });

    // F-ESC-18: a unidade sem fuso recebeu o da borda BR.
    expect((await rows('units'))[0].timeZone).toBe('America/Sao_Paulo');
    // Item 23: workSchedule readOnly; item 27: noOverlap por pessoa e por recurso, com a flag.
    const emp = (await tableOf('employees')).schema as unknown as ITableSchema;
    expect(emp.fields.find((f) => f.name === 'workSchedule')?.readOnly).toBe(true);
    const appt = (await tableOf('appointments')).schema as unknown as ITableSchema;
    expect(appt.noOverlap).toEqual([
      expect.objectContaining({ scopeFields: ['responsibleEmployeeId'], skipWhenScopeEmpty: true }),
      expect.objectContaining({ scopeFields: ['resourceId'], skipWhenScopeEmpty: true }),
    ]);
    // Item 22: um padrão semanal por funcionário com dia de trabalho; `active: false` e `start` vazio não viram turno.
    const sch = await rows('schedules');
    expect(sch).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ employeeId: s.ana, unitId: s.unitId, cycleLengthDays: 7, origin: 'DECLARED', migratedFrom: 'workSchedule' }),
        expect.objectContaining({ employeeId: s.bia, cycleLengthDays: 7, migratedFrom: 'workSchedule' }),
      ]),
    );
    expect(sch.find((x) => x.employeeId === s.bia)?.unitId ?? null).toBeNull();
    const shifts = await rows('scheduleShifts');
    const anaSchedule = sch.find((x) => x.employeeId === s.ana)!;
    expect(shifts.filter((x) => x.scheduleId === anaSchedule.id).map((x) => [x.dayOfCycle, x.startMinute, x.durationMinutes])).toEqual([[1, 540, 540]]);
    expect(shifts.filter((x) => x.scheduleId !== anaSchedule.id).map((x) => [x.dayOfCycle, x.startMinute, x.durationMinutes])).toEqual([[5, 600, 240]]);

    const [second] = await runSchedulingRollout(now, effects);
    expect(second).toMatchObject({ installed: [], patched: [], unitsWithDefaultTimeZone: 0, migration: { migrated: 0, alreadyMigrated: 2 } });
    expect(await rows('schedules')).toHaveLength(2);
  });

  it('turno que falha desfaz o padrão já criado (uma transação só); a rodada seguinte migra todos', async () => {
    await seedLegacyInstance();
    const now = new Date('2026-11-27T12:00:00Z');
    const effects = { afterDataWrite: () => undefined, afterStructureWrite: async () => undefined };
    const create = DynamicTableService.prototype.createTableData;
    // A migração grava padrão e turnos dentro de `runInTransaction` (scripts/scheduling-rollout.ts): o turno recusado
    // faz o banco desfazer o padrão. A asserção de `schedules` vazio mostra o efeito; o spy de `deleteTableData` que não é
    // chamado mostra que não houve compensação (uma migração que apagasse o padrão com `deleteTableData` também deixaria vazio).
    const createSpy = jest.spyOn(DynamicTableService.prototype, 'createTableData').mockImplementation(async function (this: DynamicTableService, ...args) {
      if (args[1] === (await tableOf('scheduleShifts')).id) throw new Error('turno recusado');
      return create.apply(this, args);
    });
    const deleteSpy = jest.spyOn(DynamicTableService.prototype, 'deleteTableData');
    try {
      await expect(runSchedulingRollout(now, effects)).rejects.toThrow();
      expect(deleteSpy).not.toHaveBeenCalled();
    } finally {
      createSpy.mockRestore();
      deleteSpy.mockRestore();
    }
    expect(await rows('schedules')).toEqual([]);

    const [again] = await runSchedulingRollout(now, effects);
    expect(again.migration).toEqual({ migrated: 2, alreadyMigrated: 0, withoutWorkDays: 1, shifts: 2 });
    expect(await rows('scheduleShifts')).toHaveLength(2);
  });

  it('L-20261127-014552-faaa: noOverlap instalado sem onlyWhen passa a tê-lo na rodada seguinte', async () => {
    await seedLegacyInstance();
    const now = new Date('2026-11-27T12:00:00Z');
    const effects = { afterDataWrite: () => undefined, afterStructureWrite: async () => undefined };
    await runSchedulingRollout(now, effects);
    const table = await tableOf('appointments');
    const current = table.schema as unknown as ITableSchema;
    const noOverlap = (current.noOverlap ?? []).map(({ onlyWhen, ...rule }) => (void onlyWhen, rule));
    await service.updateTableSchemaAsSystem(table.id, { schema: { ...current, noOverlap } } as never, 'none');

    const [again] = await runSchedulingRollout(now, effects);
    expect(again.patched).toEqual(['appointments']);
    const patched = (await tableOf('appointments')).schema as unknown as ITableSchema;
    expect(patched.noOverlap?.map((r) => r.onlyWhen)).toEqual([
      { field: 'status', in: ['Scheduled'] },
      { field: 'status', in: ['Scheduled'] },
    ]);
  });

  it('par que já se sobrepunha continua editável; remarcar para horário ocupado é recusado', async () => {
    const s = await seedLegacyInstance();
    const create = async (t: string, data: Record<string, unknown>) => service.createTableData(ctx, (await tableOf(t)).id, { data } as never);
    const other = await create('units', { name: 'Filial' });
    const svc = await create('services', { name: 'Corte', category: 'Hair', price: 50, duration: 60 });
    const client = { serviceId: svc.id, simpleCustomer: true, simpleCustomerName: 'Cliente' };
    // O plugin recusa agendar no passado: o dia é sempre futuro, para o teste não vencer.
    const day = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
    // Caio não tem escala: só o noOverlap decide.
    const base = { responsibleEmployeeId: s.caio, startAt: `${day}T13:00:00Z`, endAt: `${day}T14:00:00Z` };
    const a = await create('appointments', { ...client, unitId: s.unitId, ...base });
    const b = await create('appointments', { ...client, unitId: other.id, ...base });
    await runSchedulingRollout(new Date('2026-11-27T12:00:00Z'), { afterDataWrite: () => undefined, afterStructureWrite: async () => undefined });

    const edit = (id: string, data: Record<string, unknown>) => service.updateTableData(ctx, id, { data } as never);
    await expect(edit(a.id, { notes: 'x' })).resolves.toBeTruthy();
    // O formulário devolve o horário inteiro, no mesmo instante: não é remarcação.
    await expect(edit(a.id, { ...base, startAt: `${day}T10:00:00-03:00` })).resolves.toBeTruthy();
    await expect(edit(b.id, { startAt: `${day}T13:30:00Z` })).rejects.toMatchObject({ errorCode: 'VALIDATION_ERROR' });
    await expect(edit(b.id, { status: 'Cancelled' })).resolves.toBeTruthy();
  });
});
