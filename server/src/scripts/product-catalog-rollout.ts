/**
 * CP-2 (BE-INCR-CADASTRO-PRODUTO) — leva os campos novos do cadastro de produto a cada conta que já existe. Idempotente.
 *
 * Run: npx ts-node -r tsconfig-paths/register src/scripts/product-catalog-rollout.ts
 * (aponta para o banco do `DATABASE_URL`; rode antes sobre uma cópia do banco real).
 *
 * Erro numa conta entra em `failures` e as outras seguem; com alguma falha, o processo sai 1.
 */
import prisma from '../lib/prisma';
import { dynamicTableSchemaValidator, getFactory } from '../lib/factory';
import { DynamicTableRepository } from '../features/dynamicTables/repositories/DynamicTableRepository';
import { DynamicTablePolicy } from '../features/dynamicTables/policies/DynamicTablePolicy';
import { DynamicTableService } from '../features/dynamicTables/services/DynamicTableService';
import { PresetSyncService } from '../features/dynamicTables/services/PresetSyncService';
import type { IDynamicTableWriteEffects } from '../features/integration/services/IDynamicTableWriteEffects';
import { PRODUCT_CATALOG_TABLES, ProductCatalogRolloutService } from '../features/integration/services/ProductCatalogRolloutService';
import { ownerContext } from './scheduling-rollout';

export interface ProductCatalogRolloutReport {
  accounts: Array<{ userId: string; synced: Record<string, string[]> }>;
  failures: Array<{ userId: string; error: string }>;
}

export async function runProductCatalogRollout(effects?: IDynamicTableWriteEffects): Promise<ProductCatalogRolloutReport> {
  const repo = new DynamicTableRepository();
  const policy = new DynamicTablePolicy();
  const presets = new PresetSyncService(new DynamicTableService(repo, policy, dynamicTableSchemaValidator), repo, policy);
  const rollout = new ProductCatalogRolloutService(presets, repo, effects ?? getFactory().getDynamicTableWriteEffects());

  const installed = await prisma.dynamicTable.findMany({
    where: { internalName: { in: [...PRODUCT_CATALOG_TABLES] } },
    select: { user: { select: { id: true, username: true, email: true, createdAt: true, updatedAt: true } } },
    distinct: ['userId'],
    orderBy: { userId: 'asc' },
  });
  const report: ProductCatalogRolloutReport = { accounts: [], failures: [] };
  for (const { user } of installed) {
    try {
      report.accounts.push({ userId: user.id, synced: await rollout.syncAccount(ownerContext(user)) });
    } catch (e) {
      report.failures.push({ userId: user.id, error: String(e) });
    }
  }
  return report;
}

if (require.main === module) {
  runProductCatalogRollout()
    .then((report) => {
      process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
      if (report.failures.length > 0) process.exitCode = 1;
    })
    .catch((e) => {
      process.stderr.write(`${String(e)}\n`);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}
