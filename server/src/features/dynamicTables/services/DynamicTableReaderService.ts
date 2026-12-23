import type { Prisma } from 'generated/prisma';
import type { IDynamicTable, IDynamicTableData } from '../models/DynamicTable.model';
import type { DynamicRow, DynamicTableReader, TableRef } from '../public/DynamicTableReader';
import type { IDynamicTableRepository } from '../repositories/IDynamicTableRepository';

/** A mesma linha do repositório, com `data` tipado como objeto (é o que o motor grava). */
const toRow = (row: IDynamicTableData): DynamicRow => row as DynamicRow;

/** Implementação de `DynamicTableReader`: o único lugar que compara a tabela da linha com a do chamador. */
export class DynamicTableReaderService implements DynamicTableReader {
  constructor(private readonly repository: IDynamicTableRepository) {}

  tableOf(userId: string, internalName: string): Promise<IDynamicTable | null> {
    return this.repository.findTableByInternalName(userId, internalName);
  }

  async tableById(userId: string, tableId: string): Promise<IDynamicTable | null> {
    const table = await this.repository.findTableById(tableId);
    return table?.userId === userId ? table : null;
  }

  tablesOf(userId: string): Promise<IDynamicTable[]> {
    return this.repository.findTablesByUserId(userId);
  }

  async rowIn(table: TableRef, rowId: string): Promise<DynamicRow | null> {
    const row = await this.repository.findDataById(rowId);
    return row?.dynamicTableId === table.id ? toRow(row) : null;
  }

  existsIn(table: TableRef, rowId: string): Promise<boolean> {
    return this.repository.existsByIdInTable(rowId, table.id);
  }

  async rowsByField(table: TableRef, field: string, value: string): Promise<DynamicRow[]> {
    return (await this.repository.findRowsByFieldValue(table.id, field, value)).map(toRow);
  }

  inTx(tx: Prisma.TransactionClient): DynamicTableReader {
    return new DynamicTableReaderService(this.repository.withTransaction(tx));
  }
}
