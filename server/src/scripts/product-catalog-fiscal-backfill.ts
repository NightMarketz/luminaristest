/**
 * CP-20 (BE-INCR-CADASTRO-PRODUTO) — repassa código de barras e unidade do perfil fiscal para o cadastro, conta a conta.
 * Rode depois do `product-catalog-rollout` e antes sobre uma cópia do banco real (`DATABASE_URL`). É a forma compilada
 * (`npm run build`), a única que existe na imagem de produção, que não leva o `ts-node`.
 *
 *   node dist/scripts/product-catalog-fiscal-backfill.js --dry-run --report ensaio.jsonl
 *   node dist/scripts/product-catalog-fiscal-backfill.js --report repasse.jsonl
 *   node dist/scripts/product-catalog-fiscal-backfill.js --undo repasse.jsonl
 *
 * O relatório é um JSON por linha, gravado antes de cada escrita: guarde-o com o backup do dia, porque a volta do CP-PR-4
 * depende dele. O arquivo não pode existir (uma segunda rodada não apaga o relatório da primeira).
 */
import fs from 'fs';
import prisma from '../lib/prisma';
import { dynamicTableSchemaValidator, getFactory } from '../lib/factory';
import { ProductFiscalProfileRepository } from '../features/accounting/repositories/ProductFiscalProfileRepository';
import { DynamicTablePolicy } from '../features/dynamicTables/policies/DynamicTablePolicy';
import { DynamicTableRepository } from '../features/dynamicTables/repositories/DynamicTableRepository';
import { DynamicTableReaderService } from '../features/dynamicTables/services/DynamicTableReaderService';
import { DynamicTableService } from '../features/dynamicTables/services/DynamicTableService';
import type { IDynamicTableWriteEffects } from '../features/integration/services/IDynamicTableWriteEffects';
import { ProductCatalogFiscalBackfillService, type BackfillLine, type UndoLine } from '../features/integration/services/ProductCatalogFiscalBackfillService';
import { ownerContext } from './scheduling-rollout';

export interface FiscalBackfillSummary {
  lines: number;
  byStatus: Record<string, number>;
  skipped: Array<{ userId: string; reason: string }>;
  failures: Array<{ userId: string; error: string }>;
}
type Mode = { dryRun?: boolean; reportPath: string } | { undoPath: string };

const lineKey = (l: BackfillLine) => `${l.userId}|${l.productRef}|${l.field}`;

/** A última linha de cada campo vale: a recusa vem depois da linha gravada antes da escrita. */
export function readReport(file: string): BackfillLine[] {
  const rows = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as BackfillLine);
  return [...new Map(rows.map((l) => [lineKey(l), l])).values()];
}

export async function runProductCatalogFiscalBackfill(mode: Mode, effects?: IDynamicTableWriteEffects): Promise<FiscalBackfillSummary> {
  const repo = new DynamicTableRepository();
  const service = new ProductCatalogFiscalBackfillService(
    new DynamicTableReaderService(repo),
    new DynamicTableService(repo, new DynamicTablePolicy(), dynamicTableSchemaValidator),
    new ProductFiscalProfileRepository(),
    (fn) => prisma.$transaction(fn),
    effects ?? getFactory().getDynamicTableWriteEffects(),
  );
  const summary: FiscalBackfillSummary = { lines: 0, byStatus: {}, skipped: [], failures: [] };
  const count = (status: string) => {
    summary.lines += 1;
    summary.byStatus[status] = (summary.byStatus[status] ?? 0) + 1;
  };
  const undoing = 'undoPath' in mode ? readReport(mode.undoPath) : null;
  if ('reportPath' in mode) fs.writeFileSync(mode.reportPath, '', { flag: 'wx' });

  const ids = undoing
    ? [...new Set(undoing.map((l) => l.userId))]
    : (await prisma.productFiscalProfile.findMany({ where: { deletedAt: null }, select: { userId: true }, distinct: ['userId'] })).map((p) => p.userId);
  const users = await prisma.user.findMany({
    where: { id: { in: ids } },
    select: { id: true, username: true, email: true, createdAt: true, updatedAt: true },
    orderBy: { id: 'asc' },
  });
  for (const user of users) {
    try {
      if (undoing) {
        const done: UndoLine[] = await service.undoAccount(ownerContext(user), undoing.filter((l) => l.userId === user.id));
        done.forEach((l) => count(l.undo));
        continue;
      }
      const { dryRun = false, reportPath } = mode as Extract<Mode, { reportPath: string }>;
      const append = (line: BackfillLine) => fs.appendFileSync(reportPath, `${JSON.stringify(line)}\n`);
      const result = await service.runAccount(ownerContext(user), { dryRun, onLine: append });
      if ('skipped' in result) {
        summary.skipped.push({ userId: user.id, reason: result.skipped });
        continue;
      }
      if (dryRun) result.lines.forEach(append);
      result.lines.forEach((l) => count(l.status));
    } catch (e) {
      summary.failures.push({ userId: user.id, error: String(e) });
    }
  }
  return summary;
}

export function parseArgs(argv: string[]): Mode {
  const valueOf = (flag: string) => (argv.includes(flag) ? argv[argv.indexOf(flag) + 1] : undefined);
  const undoPath = valueOf('--undo');
  const reportPath = valueOf('--report');
  if (undoPath && !reportPath && !argv.includes('--dry-run')) return { undoPath };
  if (reportPath && !undoPath && !reportPath.startsWith('--')) return { dryRun: argv.includes('--dry-run'), reportPath };
  throw new Error('Uso: [--dry-run] --report <arquivo novo>  |  --undo <relatório>');
}

if (require.main === module) {
  Promise.resolve()
    .then(() => runProductCatalogFiscalBackfill(parseArgs(process.argv.slice(2))))
    .then((summary) => {
      process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
      if (summary.failures.length > 0) process.exitCode = 1;
    })
    .catch((e) => {
      process.stderr.write(`${String(e)}\n`);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}
