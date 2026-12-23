/**
 * CP-2 (BE-INCR-CADASTRO-PRODUTO, critério 9) — o script de rollout em contas de antes do `isActive`.
 */
import prisma from '@/lib/prisma';
import { pushTestSchema, resetDb, disconnectDb } from '@test/helpers';
import { DynamicTableRepository } from '@/features/dynamicTables/repositories/DynamicTableRepository';
import { DynamicTablePolicy } from '@/features/dynamicTables/policies/DynamicTablePolicy';
import { DynamicTableService } from '@/features/dynamicTables/services/DynamicTableService';
import { CoreSystemPreset } from '@/features/dynamicTables/domain/presets';
import { productModule, productUnitModule } from '@/features/dynamicTables/domain/presets/modules/product/ProductModule';
import type { ITableSchema } from '@/features/dynamicTables/models/DynamicTable.model';
import { runProductCatalogRollout } from '@/scripts/product-catalog-rollout';

const repo = new DynamicTableRepository();
const service = new DynamicTableService(repo, new DynamicTablePolicy());

/** `products` como era antes do CP-1: sem `isActive` e sem as travas que apontam para tabela de venda não instalada. */
const antigo = (fields = productModule.schema.fields.filter((f) => f.name !== 'isActive')) => ({
  ...productModule,
  schema: { ...productModule.schema, fields, deleteConstraints: [] } as ITableSchema,
});
async function account(id: string, tables: Record<string, unknown> = {}) {
  await prisma.user.create({ data: { id, username: id, email: `${id}@t.co`, password: 'x', role: 'USER' } });
  await service.installPresetAsSystem(id, { tables: { ...CoreSystemPreset.tables, ...tables } as never });
}
const fieldsOf = async (id: string) => ((await repo.findTableByInternalName(id, 'products'))?.schema as unknown as ITableSchema).fields;
const dataRows = () => prisma.dynamicTableData.findMany({ orderBy: { id: 'asc' } });
const tableRows = () => prisma.dynamicTable.findMany({ orderBy: { id: 'asc' } });

function recordingEffects() {
  const owners: string[] = [];
  return { owners, effects: { afterDataWrite: () => undefined, afterStructureWrite: async (owner: string) => void owners.push(owner) } };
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

describe('rollout do cadastro de produto', () => {
  it('a conta antiga ganha isActive uma vez, a conta sem a tabela é pulada, nenhuma linha muda e repetir não grava', async () => {
    await account('comProdutos', { products: antigo(), productUnits: productUnitModule });
    await account('semProdutos');
    const products = await repo.findTableByInternalName('comProdutos', 'products');
    await prisma.dynamicTableData.create({ data: { dynamicTableId: products!.id, data: { name: 'Shampoo' } } });
    const linhas = await dataRows();
    const { owners, effects } = recordingEffects();

    expect(await runProductCatalogRollout(effects)).toEqual({ accounts: [{ userId: 'comProdutos', synced: { products: ['isActive'] } }], failures: [] });
    expect((await fieldsOf('comProdutos')).filter((f) => f.name === 'isActive')).toEqual([expect.objectContaining({ type: 'boolean', required: false, defaultValue: true })]);
    expect(await dataRows()).toEqual(linhas);

    const tabelas = await tableRows();
    expect(await runProductCatalogRollout(effects)).toEqual({ accounts: [{ userId: 'comProdutos', synced: {} }], failures: [] });
    expect(await tableRows()).toEqual(tabelas);
    expect(await dataRows()).toEqual(linhas);
    expect(owners).toEqual(['comProdutos']);
  });

  it('campo próprio da conta com o mesmo nome fica como está', async () => {
    const proprio = { name: 'isActive', label: 'Situação', type: 'string', required: false };
    await account('comCampoProprio', { products: antigo([...antigo().schema.fields, proprio as never]), productUnits: productUnitModule });

    expect((await runProductCatalogRollout(recordingEffects().effects)).accounts).toEqual([{ userId: 'comCampoProprio', synced: {} }]);
    expect((await fieldsOf('comCampoProprio')).find((f) => f.name === 'isActive')).toMatchObject(proprio);
  });

  it('erro numa conta entra no relatório e as outras seguem', async () => {
    for (const id of ['a', 'b', 'c']) await account(id, { products: antigo(), productUnits: productUnitModule });
    const effects = {
      afterDataWrite: () => undefined,
      afterStructureWrite: async (owner: string) => {
        if (owner === 'a') throw new Error('falha de teste');
      },
    };

    const report = await runProductCatalogRollout(effects);

    expect(report.failures).toEqual([{ userId: 'a', error: 'Error: falha de teste' }]);
    expect(report.accounts.map((c) => c.userId)).toEqual(['b', 'c']);
  });
});
