/**
 * Desfaz UMA linha gravada (IP-17). Atualização: conferir a versão, restaurar e marcar numa transação só. Criação: o
 * apagar da tabela não aceita transação, então a ordem é conferir, apagar e marcar, e repetir marca o que já saiu.
 */
import type { AccountingDataExchangeRow, Prisma } from 'generated/prisma';
import { AppError } from '../../../../lib/errors';
import type { UpdateRowInput } from '../../../accounting/public/dataExchange.types';
import { decodeRowIssues, encodeRowIssues } from '../../dtos/CadastroImportDto';
import type { ICadastroUsage } from '../../repositories/CadastroUsageRepository';
import type { RelatedWrite, RowWriterDeps, RowWriteTarget } from './rowWriter';
import type { DynamicTableService } from '../../../dynamicTables/public/dynamicTableService';

export interface RowUndoDeps {
  records: Pick<DynamicTableService, 'updateTableData' | 'deleteTableData'>;
  reader: RowWriterDeps['reader'];
  versions: RowWriterDeps['versions'];
  usage: ICadastroUsage;
  /** Roda `work` numa transação cuja primeira escrita confere que a vez do job ainda é desta chamada. */
  inTurn<T>(work: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T>;
  mark(row: AccountingDataExchangeRow, data: UpdateRowInput, tx: Prisma.TransactionClient): Promise<void>;
}

/** A linha fica como está e sai listada, com o motivo. */
class Keep extends Error {
  constructor(
    readonly code: 'EDITED_AFTER' | 'IN_USE',
    message: string,
  ) {
    super(message);
  }
}

const edited = () => new Keep('EDITED_AFTER', 'Editada depois da importação: ficou como está.');
const relatedOf = (row: AccountingDataExchangeRow): RelatedWrite[] =>
  row.relatedWrites ? (JSON.parse(row.relatedWrites) as RelatedWrite[]) : [];
const isRefusal = (error: unknown): error is AppError => error instanceof AppError && error.statusCode < 500;

const undone = (deps: RowUndoDeps, row: AccountingDataExchangeRow, tx: Prisma.TransactionClient) =>
  deps.mark(row, { status: 'UNDONE' }, tx);

export async function undoRow(deps: RowUndoDeps, target: RowWriteTarget, row: AccountingDataExchangeRow): Promise<void> {
  try {
    await (row.action === 'CREATE' ? undoCreate(deps, target, row) : undoUpdate(deps, target, row));
  } catch (error) {
    const keep = error instanceof Keep ? error : null;
    if (!keep) throw error;
    // A transação da tentativa voltou inteira: a marca `KEPT` é outra, curta.
    const { warnings } = decodeRowIssues(row.errorMessage);
    const issue = { field: '', code: keep.code, message: keep.message };
    await deps.inTurn((tx) => deps.mark(row, { status: 'KEPT', ...encodeRowIssues([issue], warnings) }, tx));
  }
}

async function assertUntouched(deps: RowUndoDeps, row: AccountingDataExchangeRow, tx: Prisma.TransactionClient) {
  const writes = [{ rowId: row.targetId as string, writtenVersion: row.writtenVersion }, ...relatedOf(row)];
  for (const { rowId, writtenVersion } of writes) {
    if ((await deps.versions.latestVersion(tx, rowId)) !== writtenVersion) throw edited();
  }
}

async function undoUpdate(deps: RowUndoDeps, target: RowWriteTarget, row: AccountingDataExchangeRow): Promise<void> {
  const id = row.targetId as string;
  await deps.inTurn(async (tx) => {
    if (!(await deps.reader.inTx(tx).existsIn(target.table, id))) {
      throw new Keep('EDITED_AFTER', 'O cadastro foi apagado depois da importação: não há o que voltar.');
    }
    await assertUntouched(deps, row, tx);
    // Primeiro os vizinhos, depois o registro.
    for (const related of relatedOf(row)) {
      await restore(deps, target, target.stockTable, related.rowId, related.previousVersion, tx);
    }
    if (row.previousVersion !== null && row.previousVersion !== row.writtenVersion) {
      await restore(deps, target, target.table, id, row.previousVersion, tx);
    }
    await undone(deps, row, tx);
  });
}

/**
 * A mesma restauração do ledger (`restoredFromVersion`), dentro da tx que conferiu a versão. Só os campos que mudaram;
 * o que não existia na versão anterior volta vazio (a restauração de tela mescla e não esvazia).
 */
async function restore(
  deps: RowUndoDeps,
  target: RowWriteTarget,
  table: RowWriteTarget['table'] | null,
  rowId: string,
  version: number,
  tx: Prisma.TransactionClient,
): Promise<void> {
  const previous = await deps.versions.snapshot(tx, rowId, version);
  const current = table ? await deps.reader.inTx(tx).rowIn(table, rowId) : null;
  if (!table || !previous || !current) throw edited();
  const readOnly = new Set(table.schema.fields.filter((f) => f.readOnly).map((f) => f.name));
  const keys = new Set([...Object.keys(previous), ...Object.keys(current.data)]);
  const changed = [...keys].filter(
    (key) => !readOnly.has(key) && JSON.stringify(previous[key] ?? null) !== JSON.stringify(current.data[key] ?? null),
  );
  if (changed.length === 0) return;
  const data = Object.fromEntries(changed.map((key) => [key, previous[key] ?? null]));
  try {
    await deps.records.updateTableData(target.user, rowId, { data }, { tx, restoredFromVersion: version });
  } catch (error) {
    if (!isRefusal(error)) throw error;
    // Sem a mensagem do motor: ela pode citar o valor (um e-mail que hoje é de outro cadastro).
    throw new Keep('IN_USE', 'A tabela recusou voltar à versão anterior (um valor antigo pode estar em outro cadastro).');
  }
}

async function undoCreate(deps: RowUndoDeps, target: RowWriteTarget, row: AccountingDataExchangeRow): Promise<void> {
  const id = row.targetId as string;
  const exists = await deps.inTurn(async (tx) => {
    const reader = deps.reader.inTx(tx);
    // Já saiu (queda entre apagar e marcar, ou apagado à mão): só marca.
    if (!(await reader.existsIn(target.table, id))) {
      await undone(deps, row, tx);
      return false;
    }
    if (target.stockTable) {
      const stockRows = await reader.rowsByField(target.stockTable, 'productId', id);
      if (stockRows.some((r) => Number(r.data.stock ?? 0) !== 0 || Number(r.data.reserved ?? 0) !== 0)) {
        throw new Keep('IN_USE', 'O produto tem saldo em estoque: foi mantido.');
      }
      // Preço posto depois em outra unidade também é edição: apagar o produto o levaria junto.
      const written = new Set(relatedOf(row).map((w) => w.rowId));
      for (const other of stockRows.filter((r) => !written.has(r.id))) {
        if (((await deps.versions.latestVersion(tx, other.id)) ?? 1) > 1) throw edited();
      }
    }
    await assertUntouched(deps, row, tx);
    return true;
  });
  if (!exists) return;

  const usage = await deps.usage.usageOf(target.scope.ownerUserId, target.kind, id);
  if (usage) throw new Keep('IN_USE', `O cadastro está em uso (${usage}): foi mantido.`);
  try {
    await deps.records.deleteTableData(target.user, id);
  } catch (error) {
    if (!isRefusal(error)) throw error;
    // A mensagem do motor é em inglês; dela só interessa qual tabela usa o registro.
    const where = /(?:in table|referenced by) '([^']+)'/.exec(error.message)?.[1];
    throw new Keep('IN_USE', `O cadastro está em uso${where ? ` em "${where}"` : ''}: foi mantido.`);
  }
  await deps.inTurn((tx) => undone(deps, row, tx));
}
