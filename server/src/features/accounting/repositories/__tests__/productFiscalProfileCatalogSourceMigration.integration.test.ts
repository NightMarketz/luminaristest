/**
 * CP-18 (BE-INCR-CADASTRO-PRODUTO, critério 27) — a migração `20261226120000_product_fiscal_profile_catalog_source` sobre
 * um banco com linhas: a tabela é recriada, e nenhum perfil, nem a filha `br_product_fiscal_profiles`, pode se perder.
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { applyMigrations, MIGRATIONS_DIR } from '@test/helpers/migrations';
import { PrismaClient } from 'generated/prisma';

const TARGET = '20261226120000_product_fiscal_profile_catalog_source';
const dirs = fs.readdirSync(MIGRATIONS_DIR).filter((d) => fs.existsSync(path.join(MIGRATIONS_DIR, d, 'migration.sql'))).sort();

describe(`migração ${TARGET}`, () => {
  const db = path.join(os.tmpdir(), `cp18-${process.pid}-${Date.now()}.db`);
  let client: PrismaClient;
  const linhas = (tabela: string) => client.$queryRawUnsafe<Record<string, unknown>[]>(`SELECT * FROM "${tabela}" ORDER BY "id"`);

  beforeAll(() => {
    expect(dirs.indexOf(TARGET)).toBeGreaterThan(0);
    applyMigrations(db, dirs.slice(0, dirs.indexOf(TARGET)));
  }, 180000);
  afterAll(async () => {
    await client?.$disconnect();
    for (const f of [db, `${db}-journal`]) fs.rmSync(f, { force: true, maxRetries: 10, retryDelay: 200 }); // Windows: o engine solta o arquivo com atraso
  });

  it('critério 27 — os perfis e a filha seguem iguais, o índice único volta e uCom/cEan aceitam nulo', async () => {
    client = new PrismaClient({ datasourceUrl: `file:${db}` });
    const perfil = (id: string, ref: string, resto: string) =>
      client.$executeRawUnsafe(
        `INSERT INTO "product_fiscal_profiles" ("id","userId","productRef","ncm","cest","origem","cfopPadrao","csosn","cstIcms","uCom","cEan","cstPis","cstCofins","ibsCbsCst","ibsCbsClassTrib","xProd","createdById","updatedById","createdAt","updatedAt","deletedAt") VALUES ('${id}','u1','${ref}',${resto})`,
      );
    await perfil('a', 'prod-1', `'33051000','2001000',3,'5405','500','00','FR','7891000315507','49','04','000','000001','Nome na nota','c1','c2',1700000000000,1700000001000,NULL`);
    await perfil('b', 'deleted:b:prod-2', `'34012010',NULL,0,'5102','102',NULL,'UN','SEM GTIN','49','49',NULL,NULL,NULL,NULL,NULL,1700000002000,1700000003000,1700000004000`);
    await client.$executeRawUnsafe(`INSERT INTO "br_product_fiscal_profiles" ("id","productFiscalProfileId","cAtivSN","updatedAt") VALUES ('br1','a','02',1700000001000)`);
    const [perfis, filhas] = [await linhas('product_fiscal_profiles'), await linhas('br_product_fiscal_profiles')];
    expect([perfis.length, filhas.length]).toEqual([2, 1]);
    await client.$disconnect();

    applyMigrations(db, [TARGET]);

    client = new PrismaClient({ datasourceUrl: `file:${db}` });
    expect(await linhas('product_fiscal_profiles')).toEqual(perfis);
    expect(await linhas('br_product_fiscal_profiles')).toEqual(filhas);
    expect(await client.$queryRawUnsafe('PRAGMA foreign_key_check')).toEqual([]);
    await client.productFiscalProfile.update({ where: { id: 'a' }, data: { uCom: null, cEan: null } });
    expect(await client.productFiscalProfile.findUnique({ where: { id: 'a' }, include: { br: true } })).toMatchObject({ uCom: null, cEan: null, br: { cAtivSN: '02' } });
    await expect(
      client.productFiscalProfile.update({ where: { id: 'b' }, data: { productRef: 'prod-1' } }),
    ).rejects.toMatchObject({ code: 'P2002' });
  }, 120000);
});
