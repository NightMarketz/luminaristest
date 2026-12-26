/**
 * CP-20 (BE-INCR-CADASTRO-PRODUTO, critério 26) — o repasse do perfil fiscal para o cadastro, em SQLite real.
 * Invariante de todos os casos: o que a nota imprimiria (`itemDoCatalogo`) é igual antes, depois do repasse e depois da volta.
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import prisma from '@/lib/prisma';
import { pushTestSchema, resetDb, disconnectDb } from '@test/helpers';
import { itemDoCatalogo } from '@/features/accounting/public/nfeItemCatalogo';
import { ProductFiscalProfileRepository } from '@/features/accounting/repositories/ProductFiscalProfileRepository';
import { DynamicTableRepository } from '@/features/dynamicTables/repositories/DynamicTableRepository';
import { DynamicTablePolicy } from '@/features/dynamicTables/policies/DynamicTablePolicy';
import { DynamicTableService } from '@/features/dynamicTables/services/DynamicTableService';
import { CoreSystemPreset } from '@/features/dynamicTables/domain/presets';
import { productModule } from '@/features/dynamicTables/domain/presets/modules/product/ProductModule';
import type { ITableSchema } from '@/features/dynamicTables/models/DynamicTable.model';
import { parseArgs, readReport, runProductCatalogFiscalBackfill } from '@/scripts/product-catalog-fiscal-backfill';

const GTIN = '7891000315507';
const OUTRO = '4006381333931';
const repo = new DynamicTableRepository();
const service = new DynamicTableService(repo, new DynamicTablePolicy());
const effects = { afterDataWrite: jest.fn(), afterStructureWrite: jest.fn(async () => undefined) };
let dir: string;
const relatorio = (nome = 'repasse') => path.join(dir, `${nome}.jsonl`);
const run = (dryRun = false, nome?: string) => runProductCatalogFiscalBackfill({ dryRun, reportPath: relatorio(nome) }, effects);

async function account(id: string, fields = productModule.schema.fields): Promise<string> {
  await prisma.user.create({ data: { id, username: id, email: `${id}@t.co`, password: 'x', role: 'USER' } });
  const products = { ...productModule, schema: { ...productModule.schema, fields, deleteConstraints: [] } as ITableSchema };
  await service.installPresetAsSystem(id, { tables: { ...CoreSystemPreset.tables, products } as never });
  return (await repo.findTableByInternalName(id, 'products'))!.id;
}
async function produto(userId: string, tableId: string, id: string, cadastro: Record<string, unknown>, perfil: { cEan: string | null; uCom: string | null } | null) {
  await prisma.dynamicTableData.create({ data: { id, dynamicTableId: tableId, data: { name: `Produto ${id}`, usageType: 'Sale', ...cadastro } as never } });
  if (perfil) await prisma.productFiscalProfile.create({ data: { userId, productRef: id, ncm: '33051000', origem: 0, cfopPadrao: '5102', csosn: '102', cstPis: '49', cstCofins: '49', ...perfil } });
}
/** Cadastro e perfil de cada produto, e o que a nota imprimiria com eles. */
async function estado() {
  const out: Record<string, { barcode: unknown; unidade: unknown; cEan: string | null; uCom: string | null; nota: unknown }> = {};
  for (const p of await prisma.productFiscalProfile.findMany({ orderBy: { productRef: 'asc' } })) {
    const data = ((await prisma.dynamicTableData.findUnique({ where: { id: p.productRef } }))?.data ?? {}) as Record<string, unknown>;
    out[p.productRef] = { barcode: data.barcode ?? null, unidade: data.unitOfMeasure ?? null, cEan: p.cEan, uCom: p.uCom, nota: itemDoCatalogo(p, data) };
  }
  return out;
}
const notas = async () => Object.fromEntries(Object.entries(await estado()).map(([k, v]) => [k, v.nota]));

beforeAll(() => {
  pushTestSchema();
}, 120000);
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp20-'));
  effects.afterDataWrite.mockClear();
});
afterEach(async () => {
  fs.rmSync(dir, { recursive: true, force: true });
  await resetDb();
});
afterAll(async () => {
  await disconnectDb();
});

describe('repasse do perfil fiscal para o cadastro (CP-20)', () => {
  it('critério 26 — igual esvazia, vazio preenche, diferente fica; repetir não grava; --undo volta ao começo', async () => {
    const t = await account('dona');
    await produto('dona', t, 'p1-igual', { barcode: GTIN, unitOfMeasure: 'UN' }, { cEan: GTIN, uCom: 'UN' });
    await produto('dona', t, 'p2-vazio', {}, { cEan: OUTRO, uCom: 'CX' });
    await produto('dona', t, 'p3-difere', { barcode: '96385074', unitOfMeasure: 'KG' }, { cEan: '036000291452', uCom: 'UN' });
    const antes = await estado();
    const notasAntes = await notas();

    // Ensaio: mesmo relatório, banco intacto.
    const ensaio = await run(true, 'ensaio');
    expect(ensaio.byStatus).toEqual({ REPASSADO: 4, DIVERGENTE: 2 });
    expect(await estado()).toEqual(antes);
    expect(effects.afterDataWrite).not.toHaveBeenCalled();

    expect(await run()).toEqual({ lines: 6, byStatus: { REPASSADO: 4, DIVERGENTE: 2 }, skipped: [], failures: [] });
    expect(effects.afterDataWrite).toHaveBeenCalledWith('dona');
    const porCampo = (file: string) => readReport(file).sort((a, b) => `${a.productRef}${a.field}`.localeCompare(`${b.productRef}${b.field}`));
    expect(porCampo(relatorio())).toEqual(porCampo(relatorio('ensaio')));
    expect(await estado()).toMatchObject({
      'p1-igual': { barcode: GTIN, unidade: 'UN', cEan: null, uCom: null },
      'p2-vazio': { barcode: OUTRO, unidade: 'CX', cEan: null, uCom: null },
      'p3-difere': { barcode: '96385074', unidade: 'KG', cEan: '036000291452', uCom: 'UN' },
    });
    expect(await notas()).toEqual(notasAntes);

    const depois = await estado();
    expect((await run(false, 'segunda')).byStatus).toEqual({ DIVERGENTE: 2 });
    expect(await estado()).toEqual(depois);

    expect((await runProductCatalogFiscalBackfill({ undoPath: relatorio() }, effects)).byStatus).toEqual({ DEVOLVIDO: 4 });
    expect(await estado()).toEqual(antes);
    expect((await runProductCatalogFiscalBackfill({ undoPath: relatorio() }, effects)).byStatus).toEqual({ MANTIDO: 4 });
    expect(await estado()).toEqual(antes);
  });

  it('SEM GTIN sem código no cadastro esvazia; com código no cadastro é divergente; código interno fica no perfil', async () => {
    const t = await account('dona');
    await produto('dona', t, 'a-sem', { unitOfMeasure: 'UN' }, { cEan: 'SEM GTIN', uCom: null });
    await produto('dona', t, 'b-sem-com-codigo', { barcode: GTIN, unitOfMeasure: 'UN' }, { cEan: 'SEM GTIN', uCom: null });
    await produto('dona', t, 'c-interno', { unitOfMeasure: 'UN' }, { cEan: '2000000000008', uCom: null });
    await produto('dona', t, 'd-digito-errado', { unitOfMeasure: 'UN' }, { cEan: '7891000315508', uCom: null });
    const notasAntes = await notas();

    expect((await run()).byStatus).toEqual({ REPASSADO: 1, DIVERGENTE: 2, USO_INTERNO: 1 });
    expect(await estado()).toMatchObject({
      'a-sem': { cEan: null },
      'b-sem-com-codigo': { cEan: 'SEM GTIN' },
      'c-interno': { barcode: '2000000000008', cEan: '2000000000008' },
      'd-digito-errado': { barcode: null, cEan: '7891000315508' },
    });
    expect(await notas()).toEqual(notasAntes);
  });

  it('dois perfis com o mesmo código: o segundo é recusado, no ensaio e na vez real, e nada nele muda', async () => {
    const t = await account('dona');
    await produto('dona', t, 'p1', { unitOfMeasure: 'UN' }, { cEan: GTIN, uCom: null });
    await produto('dona', t, 'p2', { unitOfMeasure: 'UN' }, { cEan: GTIN, uCom: null });
    expect((await run(true, 'ensaio')).byStatus).toEqual({ REPASSADO: 1, RECUSADO: 1 });
    expect((await run()).byStatus).toEqual({ REPASSADO: 1, RECUSADO: 1 });
    expect(await estado()).toMatchObject({ p1: { barcode: GTIN, cEan: null }, p2: { barcode: null, cEan: GTIN } });
  });

  it('recusa do motor ou mudança no meio desfaz a linha inteira, e a volta não mexe nela', async () => {
    const curto = productModule.schema.fields.map((f) => (f.name === 'unitOfMeasure' ? { ...f, validation: { minLength: 1, maxLength: 3 } } : f));
    const t = await account('dona', curto);
    await produto('dona', t, 'p1', {}, { cEan: GTIN, uCom: 'CAIXA' });
    const antes = await estado();
    // O perfil "muda" entre a leitura e a escrita do código de barras: o cadastro já escrito na mesma transação volta.
    const swap = jest.spyOn(ProductFiscalProfileRepository.prototype, 'swapCatalogField').mockResolvedValueOnce(false);

    expect((await run()).byStatus).toEqual({ RECUSADO: 2 });
    expect(swap).toHaveBeenCalledTimes(1);
    swap.mockRestore();
    expect(await estado()).toEqual(antes);
    expect(readReport(relatorio()).map((l) => [l.field, l.status, l.profile, l.catalog])).toEqual([
      ['cEan', 'RECUSADO', { before: GTIN, after: GTIN }, { before: null, after: null }],
      ['uCom', 'RECUSADO', { before: 'CAIXA', after: 'CAIXA' }, { before: null, after: null }],
    ]);
    expect((await runProductCatalogFiscalBackfill({ undoPath: relatorio() }, effects)).lines).toBe(0);
    expect(await estado()).toEqual(antes);
  });

  it('edição depois do repasse fica: a volta devolve só o que ainda vale o que o repasse gravou', async () => {
    const t = await account('dona');
    await produto('dona', t, 'p1', {}, { cEan: GTIN, uCom: 'CX' });
    await run();
    await prisma.productFiscalProfile.updateMany({ where: { productRef: 'p1' }, data: { cEan: OUTRO } });
    const linha = await prisma.dynamicTableData.findUniqueOrThrow({ where: { id: 'p1' } });
    await prisma.dynamicTableData.update({ where: { id: 'p1' }, data: { data: { ...(linha.data as object), unitOfMeasure: 'KG' } as never } });

    expect((await runProductCatalogFiscalBackfill({ undoPath: relatorio() }, effects)).byStatus).toEqual({ MANTIDO: 1, DEVOLVIDO: 1 });
    expect(await estado()).toMatchObject({ p1: { cEan: OUTRO, barcode: GTIN, uCom: 'CX', unidade: 'KG' } });
  });

  it('conta sem os campos novos é pulada, produto apagado é listado, e uma conta não toca a outra', async () => {
    const antiga = await account('antiga', productModule.schema.fields.filter((f) => f.name !== 'barcode'));
    await produto('antiga', antiga, 'x1', {}, { cEan: GTIN, uCom: 'UN' });
    const t = await account('dona');
    await produto('dona', t, 'y1', { unitOfMeasure: 'UN' }, { cEan: null, uCom: 'UN' });
    await prisma.dynamicTableData.update({ where: { id: 'y1' }, data: { deletedAt: new Date() } });
    const antes = await estado();

    expect(await run()).toEqual({ lines: 1, byStatus: { SEM_PRODUTO: 1 }, skipped: [{ userId: 'antiga', reason: 'SEM_CAMPOS' }], failures: [] });
    expect(await estado()).toEqual(antes);
  });

  it('o relatório de uma rodada nunca é sobrescrito, e os argumentos ambíguos são recusados', async () => {
    await run();
    await expect(run()).rejects.toThrow(/EEXIST/);
    expect(parseArgs(['--dry-run', '--report', 'a'])).toEqual({ dryRun: true, reportPath: 'a' });
    expect(parseArgs(['--undo', 'a'])).toEqual({ undoPath: 'a' });
    for (const argv of [[], ['--dry-run'], ['--report'], ['--report', '--dry-run'], ['--undo', 'a', '--report', 'b'], ['--undo', 'a', '--dry-run']]) {
      expect(() => parseArgs(argv)).toThrow('Uso:');
    }
  });
});
