/** Grava UMA linha da prévia dentro da transação de quem chama (IP-12, IP-14). Relê o que pode ter mudado desde a prévia. */
import type { AccountingDataExchangeRow, Prisma } from 'generated/prisma';
import type { UserContext } from '../../../../lib/authUtils';
import type { AccountingScope } from '../../../accounting/public/accountingScope.types';
import type { CadastroImportKind, UpdateRowInput } from '../../../accounting/public/dataExchange.types';
import type { DynamicRowVersionReader } from '../../../dynamicTables/public/DynamicRowVersionReader';
import type { DynamicTableReader } from '../../../dynamicTables/public/DynamicTableReader';
import type { IDynamicTable } from '../../../dynamicTables/public/dynamicTable.types';
import type { DynamicTableService } from '../../../dynamicTables/public/dynamicTableService';
import type { ICadastroImportStore } from './ICadastroImportStore';
import { RowRefusal } from './rowRefusal';

/** Outra linha que a linha da planilha mudou (preço e estoque mínimo em `productUnits`): é o que o desfazer precisa. Sem dado pessoal. */
export interface RelatedWrite {
  tableId: string;
  rowId: string;
  previousVersion: number;
  writtenVersion: number;
}

export interface RowWriteTarget {
  user: UserContext;
  scope: AccountingScope;
  kind: CadastroImportKind;
  table: IDynamicTable;
  /** Só produtos, quando o módulo de estoque está instalado. */
  stockTable: IDynamicTable | null;
}

export interface RowWriterDeps {
  store: Pick<ICadastroImportStore, 'findExternalCodeTargets'>;
  records: Pick<DynamicTableService, 'createTableData' | 'updateTableData'>;
  reader: Pick<DynamicTableReader, 'inTx'>;
  versions: DynamicRowVersionReader;
}

interface PreparedRow {
  targetId: string | null;
  unitId: string | null;
  data: Record<string, unknown>;
  unitData: Record<string, unknown>;
}

const hasKeys = (value: Record<string, unknown>) => Object.keys(value).length > 0;

export async function writeRow(
  deps: RowWriterDeps,
  target: RowWriteTarget,
  row: AccountingDataExchangeRow,
  tx: Prisma.TransactionClient,
): Promise<UpdateRowInput> {
  if (row.action === 'SKIP') return { status: 'SKIPPED' };
  const prepared = JSON.parse(row.normalizedJson as string) as PreparedRow;
  const reader = deps.reader.inTx(tx);
  let targetId = prepared.targetId;
  let previousVersion: number | null = null;
  let writtenVersion: number | null;

  if (row.action === 'CREATE') {
    // `codigo` não é campo da tabela: a unicidade dela não o protege, então confere aqui.
    if (row.externalCode) {
      const code = row.externalCode;
      const known = await deps.store.findExternalCodeTargets(target.scope.ownerUserId, target.kind, [code], tx);
      for (const id of known.get(code) ?? []) {
        if (await reader.existsIn(target.table, id)) {
          const message = 'Já existe um cadastro com o valor da coluna "codigo", gravado depois da prévia.';
          throw new RowRefusal('ALREADY_EXISTS', 'codigo', message);
        }
      }
    }
    const created = await deps.records.createTableData(target.user, target.table.id, { data: prepared.data }, { tx });
    targetId = created.id;
    writtenVersion = await deps.versions.latestVersion(tx, created.id);
  } else {
    if (!targetId || !(await reader.existsIn(target.table, targetId))) {
      const message = 'O cadastro que esta linha atualizaria foi apagado depois da prévia.';
      throw new RowRefusal('TARGET_DELETED', '', message);
    }
    const current = await deps.versions.latestVersion(tx, targetId);
    if (hasKeys(prepared.data)) {
      // Linha anterior ao ledger não tem versão: a atualização grava a versão 1 (estado de antes) e a 2.
      previousVersion = current ?? 1;
      await deps.records.updateTableData(target.user, targetId, { data: prepared.data }, { tx });
      writtenVersion = await deps.versions.latestVersion(tx, targetId);
    } else {
      previousVersion = writtenVersion = current;
    }
  }

  const relatedWrites = hasKeys(prepared.unitData) ? [await writeUnitData(deps, target, targetId, prepared, tx)] : [];
  return {
    status: 'COMMITTED',
    targetType: 'DT_ROW',
    targetId,
    previousVersion,
    writtenVersion,
    relatedWrites: relatedWrites.length ? JSON.stringify(relatedWrites) : null,
  };
}

/**
 * Preço e estoque mínimo moram na linha `productUnits` da unidade, numa escrita só. Sem ela, a linha inteira é recusada: não
 * dizer que gravou o que não gravou.
 */
async function writeUnitData(
  deps: RowWriterDeps,
  target: RowWriteTarget,
  productId: string,
  { unitId, unitData }: PreparedRow,
  tx: Prisma.TransactionClient,
): Promise<RelatedWrite> {
  const table = target.stockTable;
  const stockRows = table ? await deps.reader.inTx(tx).rowsByField(table, 'productId', productId) : [];
  const stockRow = stockRows.find((r) => r.data.unitId === unitId);
  if (!table || !stockRow) {
    const column = 'salePrice' in unitData ? 'preco_venda' : 'estoque_minimo';
    const message =
      `O produto não tem linha de estoque nesta unidade, então a coluna "${column}" não pode ser gravada. Nada desta linha foi gravado.`;
    throw new RowRefusal('PRICE_NOT_WRITTEN', column, message);
  }
  const previousVersion = (await deps.versions.latestVersion(tx, stockRow.id)) ?? 1;
  await deps.records.updateTableData(target.user, stockRow.id, { data: unitData }, { tx });
  const writtenVersion = (await deps.versions.latestVersion(tx, stockRow.id)) as number;
  return { tableId: table.id, rowId: stockRow.id, previousVersion, writtenVersion };
}
