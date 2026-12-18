/**
 * USUARIOS-DO-TENANT UT-1.1 (item 1) — a migração `20261222120000_tenant_access_models` contra SQLite real, lida do disco.
 *   • aplicada sobre o histórico anterior cria as 4 tabelas e os índices únicos (aditiva: nada existente é tocado);
 *   • reaplicada sobre si mesma não falha (prólogo defensivo; memória migracao-sqlite-nao-e-transacional);
 *   • `dismissedGrants` sem valor lê `[]` (o Prisma emite `DEFAULT []`, que o SQLite lê como texto vazio; a migração usa `'[]'`).
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { applyMigrations, MIGRATIONS_DIR } from '@test/helpers/migrations';
import { PrismaClient } from 'generated/prisma';

const TARGET = '20261222120000_tenant_access_models';

function preMigrationDirs(): string[] {
  const todas = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((d) => fs.existsSync(path.join(MIGRATIONS_DIR, d, 'migration.sql')))
    .sort();
  const idx = todas.indexOf(TARGET);
  expect(idx).toBeGreaterThanOrEqual(0);
  return todas.slice(0, idx);
}

describe(`migração ${TARGET}`, () => {
  const db = path.join(os.tmpdir(), `tenant-access-${process.pid}-${Date.now()}.db`);
  let client: PrismaClient | undefined;

  beforeAll(() => {
    applyMigrations(db, preMigrationDirs());
  }, 180000);

  afterAll(async () => {
    await client?.$disconnect();
    for (const f of [db, `${db}-journal`]) fs.rmSync(f, { force: true, maxRetries: 10, retryDelay: 200 }); // Windows: o engine solta o arquivo com atraso
  });

  const tabelas = async (c: PrismaClient) =>
    (
      await c.$queryRawUnsafe<Array<{ name: string }>>(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'tenant\\_%' ESCAPE '\\' ORDER BY name",
      )
    ).map((t) => t.name);

  it('antes: as tabelas não existem; depois de aplicar: as 4 existem com os índices únicos', async () => {
    client = new PrismaClient({ datasourceUrl: `file:${db}` });
    expect(await tabelas(client)).toEqual([]);
    await client.$disconnect();
    client = undefined;

    applyMigrations(db, [TARGET]);
    client = new PrismaClient({ datasourceUrl: `file:${db}` });
    expect(await tabelas(client)).toEqual(['tenant_invites', 'tenant_member_roles', 'tenant_memberships', 'tenant_roles']);
    const idx = await client.$queryRawUnsafe<Array<{ name: string }>>(
      "SELECT name FROM sqlite_master WHERE type = 'index' AND name IN ('tenant_memberships_memberUserId_key','tenant_memberships_inviteId_key','tenant_roles_tenantUserId_key_key','tenant_invites_tokenHash_key') ORDER BY name",
    );
    expect(idx.map((i) => i.name)).toEqual([
      'tenant_invites_tokenHash_key',
      'tenant_memberships_inviteId_key',
      'tenant_memberships_memberUserId_key',
      'tenant_roles_tenantUserId_key_key',
    ]);
  }, 120000);

  it('dismissedGrants sem valor lê [] e version começa em 0', async () => {
    client ??= new PrismaClient({ datasourceUrl: `file:${db}` });
    await client.$executeRawUnsafe(
      `INSERT INTO "tenant_roles" ("id","tenantUserId","key","label","capabilities","tableGrants","updatedAt")
       VALUES ('r1','t1','caixa','Caixa','["sales.operate"]','[]', CURRENT_TIMESTAMP)`,
    );
    const rows = await client.$queryRawUnsafe<Array<Record<string, unknown>>>(
      'SELECT dismissedGrants, version, deletedAt FROM tenant_roles WHERE id = \'r1\'',
    );
    expect(rows).toEqual([{ dismissedGrants: [], version: 0, deletedAt: null }]);
  }, 60000);

  it('reaplicar a migração não falha e os dados seguem no lugar', async () => {
    await client?.$disconnect();
    client = undefined;
    expect(() => applyMigrations(db, [TARGET])).not.toThrow();
    client = new PrismaClient({ datasourceUrl: `file:${db}` });
    expect(await tabelas(client)).toHaveLength(4);
    const n = await client.$queryRawUnsafe<Array<{ n: number | bigint }>>('SELECT COUNT(*) AS n FROM tenant_roles');
    expect(Number(n[0].n)).toBe(1);
  }, 120000);
});
