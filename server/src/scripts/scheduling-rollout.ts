/**
 * BE-INCR-ESCALA-BASE itens 12, 22, 23 e 27 + F-ESC-18 — leva a escala a cada instância existente. Idempotente.
 *
 * Por dono de tabela `employees`, nesta ordem:
 *  1. `ensureInstalled`: as quatro tabelas da escala e os campos novos de `units` e `appointments` (sync aditivo);
 *  2. `applySchemaChanges`: `employees.workSchedule` readOnly e o `noOverlap` por pessoa/recurso (emenda 1db262968);
 *  3. `fillUnitTimeZones`: o fuso padrão da borda BR nas unidades sem fuso (F-ESC-18);
 *  4. `WorkScheduleMigrationService.migrate`: o `workSchedule` vira `schedules` + `scheduleShifts`;
 *  5. o efeito pós-escrita do dono (`afterStructureWrite`: KPI e KnowledgeGraph), porque o script é quem orquestra as
 *     escritas (IDynamicTableWriteEffects). O grafo é persistido, então vale mesmo fora do processo do servidor.
 *
 * Run: npx ts-node -r tsconfig-paths/register src/scripts/scheduling-rollout.ts
 * (aponta para o banco do `DATABASE_URL`; rode antes sobre uma cópia do banco real).
 *
 * O contexto é o do próprio dono com papel ADMIN: é processo interno do servidor, e o `PresetSyncService` exige quem
 * administre preset. As linhas migradas passam pelo `DynamicTableService` e pelo `SchedulesPlugin` como escrita do dono.
 */
import prisma from '../lib/prisma';
import type { UserContext } from '../lib/authUtils';
import { Role } from '../features/users/models/User.model';
import { DynamicTableRepository } from '../features/dynamicTables/repositories/DynamicTableRepository';
import { DynamicTablePolicy } from '../features/dynamicTables/policies/DynamicTablePolicy';
import { DynamicTableService } from '../features/dynamicTables/services/DynamicTableService';
import { PresetSyncService } from '../features/dynamicTables/services/PresetSyncService';
import { SchedulingRolloutService } from '../features/scheduling/services/SchedulingRolloutService';
import { WorkScheduleMigrationService, type WorkScheduleMigrationResult } from '../features/scheduling/services/WorkScheduleMigrationService';
import { isSupportedTimeZone } from '../features/scheduling/models/timeZone';
import { localDay } from '../features/scheduling/models/availability';
import { BR_DEFAULT_TIME_ZONE } from '../features/scheduling/paises/br/models/timeZone';
import type { IDynamicTableWriteEffects } from '../features/integration/services/IDynamicTableWriteEffects';
import { dynamicTableSchemaValidator, getFactory } from '../lib/factory';

export function ownerContext(user: { id: string; username: string; email: string; createdAt: Date; updatedAt: Date }): UserContext {
  return {
    id: user.id,
    userId: user.id,
    name: user.username,
    username: user.username,
    email: user.email,
    userEmail: user.email,
    role: Role.ADMIN,
    userRole: Role.ADMIN,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
    tenantUserId: user.id, // script de dono (UT-1.2)
    actorKind: 'OWNER',
    access: null,
  };
}

export interface InstanceRollout {
  userId: string;
  installed: string[];
  patched: string[];
  unitsWithDefaultTimeZone: number;
  migration: WorkScheduleMigrationResult;
}

/** Alguma instância falhou; as demais seguiram. Leva o resultado das que passaram e o erro de cada uma que não. */
export class SchedulingRolloutFailedError extends Error {
  constructor(
    readonly instances: InstanceRollout[],
    readonly failures: Array<{ userId: string; error: string }>,
  ) {
    super(`scheduling-rollout: ${failures.length} instance(s) failed: ${failures.map((f) => `${f.userId}: ${f.error}`).join('; ')}`);
    this.name = 'SchedulingRolloutFailedError';
  }
}

export async function runSchedulingRollout(now: Date = new Date(), effects?: IDynamicTableWriteEffects): Promise<InstanceRollout[]> {
  const writeEffects = effects ?? getFactory().getDynamicTableWriteEffects();
  // O script chama o efeito uma vez por dono, ao fim; o serviço recebe o efeito sem a estrutura para não disparar em dobro.
  const deferredEffects: IDynamicTableWriteEffects = { afterDataWrite: (owner) => writeEffects.afterDataWrite(owner), afterStructureWrite: async () => undefined };
  const repo = new DynamicTableRepository();
  const policy = new DynamicTablePolicy();
  const tables = new DynamicTableService(repo, policy, dynamicTableSchemaValidator);
  const rollout = new SchedulingRolloutService(new PresetSyncService(tables, repo, policy), repo, deferredEffects, tables, {
    findAllDataByTableId: (id) => repo.findAllDataByTableId(id),
    updateTableData: (user, id, dto, options) => tables.updateTableData(user, id, dto as never, options),
  });
  const migration = new WorkScheduleMigrationService(repo, {
    runInTransaction: (fn) => tables.runInTransaction((tx) => fn((user, tableId, dto) => tables.createTableData(user, tableId, dto as never, { tx }))),
  });
  const today = localDay(now.getTime(), BR_DEFAULT_TIME_ZONE);

  const owners = await prisma.dynamicTable.findMany({ where: { internalName: 'employees' }, select: { userId: true }, distinct: ['userId'] });
  const out: InstanceRollout[] = [];
  const failures: Array<{ userId: string; error: string }> = [];
  const rolloutInstance = async (userId: string): Promise<void> => {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, username: true, email: true, createdAt: true, updatedAt: true } });
    if (!user) return;
    const ctx = ownerContext(user);
    const { installed } = await rollout.ensureInstalled(ctx);
    const patched = await rollout.applySchemaChanges(ctx);
    const unitsWithDefaultTimeZone = await rollout.fillUnitTimeZones(ctx, BR_DEFAULT_TIME_ZONE, isSupportedTimeZone);
    const migrationResult = await migration.migrate(ctx, today);
    await writeEffects.afterStructureWrite(userId);
    out.push({ userId, installed, patched, unitsWithDefaultTimeZone, migration: migrationResult });
  };
  for (const { userId } of owners) {
    try {
      await rolloutInstance(userId);
    } catch (e) {
      failures.push({ userId, error: String(e) });
    }
  }
  if (failures.length > 0) throw new SchedulingRolloutFailedError(out, failures);
  return out;
}

if (require.main === module) {
  runSchedulingRollout()
    .then((rows) => process.stdout.write(`${JSON.stringify({ instances: rows.length, perInstance: rows }, null, 2)}\n`))
    .catch((e) => {
      if (e instanceof SchedulingRolloutFailedError) {
        process.stdout.write(`${JSON.stringify({ instances: e.instances.length, perInstance: e.instances, failures: e.failures }, null, 2)}\n`);
      }
      process.stderr.write(`${String(e)}\n`);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}
