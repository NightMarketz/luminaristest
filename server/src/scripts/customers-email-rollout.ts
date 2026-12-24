/**
 * BE-INCR-IMPORTACAO-PLANILHA IP-21 — deixa o e-mail do cliente opcional em cada tabela `customers` instalada.
 * Idempotente. A saída é JSON com a contagem por resultado e o id de cada conta (sem nome, e-mail nem CPF); sai com
 * código diferente de zero se alguma conta falhou (as demais seguem).
 *
 * Rode antes sobre uma cópia do banco, primeiro com `--dry-run` (só lista, não grava):
 *   npx ts-node -r tsconfig-paths/register src/scripts/customers-email-rollout.ts --dry-run
 *   node dist/scripts/customers-email-rollout.js --dry-run      (produção)
 * Fora dos testes o `server/.env` vence a variável de ambiente (`config/env.ts`): para rodar numa cópia, o
 * `DATABASE_URL` da cópia tem de estar no `.env` de onde o script roda.
 */
import prisma from '../lib/prisma';
import { DynamicTableRepository } from '../features/dynamicTables/repositories/DynamicTableRepository';
import { DynamicTablePolicy } from '../features/dynamicTables/policies/DynamicTablePolicy';
import { DynamicTableService } from '../features/dynamicTables/services/DynamicTableService';
import { CustomersEmailRolloutService, type CustomersEmailOutcome } from '../features/integration/services/CustomersEmailRolloutService';
import type { IDynamicTableWriteEffects } from '../features/integration/services/IDynamicTableWriteEffects';
import { dynamicTableSchemaValidator, getFactory } from '../lib/factory';

export interface CustomersEmailRolloutReport {
  dryRun: boolean;
  counts: Partial<Record<CustomersEmailOutcome | 'failed', number>>;
  accounts: Array<{ userId: string; result: CustomersEmailOutcome }>;
  failures: Array<{ userId: string; error: string }>;
}

/** Argumento desconhecido (ex.: `--dryrun`) para o script em vez de virar gravação. */
export function parseRolloutArgs(argv: string[]): { dryRun: boolean } {
  const unknown = argv.filter((a) => a !== '--dry-run');
  if (unknown.length > 0) throw new Error(`Argumento desconhecido: ${unknown.join(' ')}. Aceito só --dry-run.`);
  return { dryRun: argv.includes('--dry-run') };
}

export async function runCustomersEmailRollout(
  options: { dryRun?: boolean; effects?: IDynamicTableWriteEffects } = {},
): Promise<CustomersEmailRolloutReport> {
  const dryRun = options.dryRun ?? false;
  const effects = options.effects ?? getFactory().getDynamicTableWriteEffects();
  const repo = new DynamicTableRepository();
  const tables = new DynamicTableService(repo, new DynamicTablePolicy(), dynamicTableSchemaValidator);
  const rollout = new CustomersEmailRolloutService(repo, tables);
  const report: CustomersEmailRolloutReport = { dryRun, counts: {}, accounts: [], failures: [] };
  const count = (key: CustomersEmailOutcome | 'failed') => (report.counts[key] = (report.counts[key] ?? 0) + 1);

  const owners = await prisma.dynamicTable.findMany({ where: { internalName: 'customers' }, select: { userId: true }, distinct: ['userId'] });
  for (const { userId } of owners) {
    try {
      const result = await rollout.rollout(userId, { dryRun });
      if (result === 'changed') await effects.afterStructureWrite(userId);
      report.accounts.push({ userId, result });
      count(result);
    } catch (e) {
      report.failures.push({ userId, error: String(e) });
      count('failed');
    }
  }
  return report;
}

if (require.main === module) {
  Promise.resolve()
    .then(() => runCustomersEmailRollout(parseRolloutArgs(process.argv.slice(2))))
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
