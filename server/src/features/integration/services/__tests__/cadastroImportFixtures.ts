/** Montagem comum dos testes de integração da importação de cadastro (não é suíte: não termina em `.test.ts`). */
import request from 'supertest';
import prisma from '@/lib/prisma';
import { makeApp, seedUser, seedUnit, authHeader } from '@test/helpers';
import { getFactory } from '@/lib/factory';
import { CoreSystemPreset } from '@/features/dynamicTables/domain/presets';
import { MODULE_TABLE_SOURCES } from '@/features/dynamicTables/domain/presets/modules/registry';

export const app = makeApp();
// Id no formato de registro: o campo de relação `mainUnitId` só aceita cuid.
export const UNIT = 'cimpunit00000000000000001';

const tables = {
  units: CoreSystemPreset.tables.units,
  customers: MODULE_TABLE_SOURCES['PES-0'].customers,
  products: MODULE_TABLE_SOURCES['VEN-PROD'].products,
  productUnits: MODULE_TABLE_SOURCES['EST-0'].productUnits,
  stockMovements: MODULE_TABLE_SOURCES['EST-0'].stockMovements,
  services: MODULE_TABLE_SOURCES['VEN-SERV'].services,
};

export async function setupOwner(username = 'dona', names: Array<keyof typeof tables> = Object.keys(tables) as never) {
  const owner = await seedUser({ username });
  const chosen = Object.fromEntries(names.map((n) => [n, tables[n]]));
  await getFactory().getDynamicTableService().installPresetAsSystem(owner.id, { tables: chosen as never });
  await seedUnit({ userId: owner.id, id: UNIT, name: 'Matriz' });
  const user = {
    id: owner.id, userId: owner.id, tenantUserId: owner.id, actorKind: 'OWNER', access: null, role: 'USER',
  } as never;
  return { owner, user, auth: authHeader({ id: owner.id, username: owner.username }) };
}

export async function tableId(userId: string, internalName: string): Promise<string> {
  const table = await prisma.dynamicTable.findFirstOrThrow({ where: { userId, internalName } });
  return table.id;
}

export async function liveData(userId: string, internalName: string) {
  const rows = await prisma.dynamicTableData.findMany({
    where: { dynamicTableId: await tableId(userId, internalName), deletedAt: null },
    orderBy: { createdAt: 'asc' },
    include: { versions: { orderBy: { version: 'desc' }, take: 1, select: { version: true } } },
  });
  return rows.map((r) => ({ id: r.id, version: r.versions[0]?.version ?? null, data: r.data as Record<string, unknown> }));
}

export const csv = (...lines: string[]): Buffer => Buffer.from(lines.join('\r\n'), 'utf8');

export function upload(
  auth: Record<string, string>,
  kind: string,
  file: Buffer,
  extra: { filename?: string; mode?: string; force?: string; unitId?: string } = {},
) {
  const req = request(app).post(`/api/cadastro-imports/${extra.unitId ?? UNIT}`).set(auth).field('kind', kind);
  if (extra.mode) req.field('mode', extra.mode);
  if (extra.force) req.field('force', extra.force);
  const filename = extra.filename ?? 'planilha.csv';
  return req.attach('file', file, { filename, contentType: 'text/csv' });
}

export const rowsOf = async (auth: Record<string, string>, jobId: string) =>
  (await request(app).get(`/api/cadastro-imports/${UNIT}/jobs/${jobId}/rows`).set(auth)).body.data.items as Array<{
    rowNumber: number;
    status: string;
    action: string | null;
    warnings: Array<{ code: string }>;
    errors: Array<{ field: string; code: string; message: string }>;
  }>;

export const jobUrl = (jobId: string, rest = '') => `/api/cadastro-imports/${UNIT}/jobs/${jobId}${rest}`;

export const commit = (auth: Record<string, string>, jobId: string) => request(app).post(jobUrl(jobId, '/commit')).set(auth);

/** Envia, confere o 201 e devolve o id do job. */
export async function staged(auth: Record<string, string>, kind: string, file: Buffer, extra: Parameters<typeof upload>[3] = {}) {
  const res = await upload(auth, kind, file, extra);
  if (res.status !== 201) throw new Error(`envio recusado: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body.data.job.id as string;
}

export const undo = (auth: Record<string, string>, jobId: string) => request(app).post(jobUrl(jobId, '/undo')).set(auth);
