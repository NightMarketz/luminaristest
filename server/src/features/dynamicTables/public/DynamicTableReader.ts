import type { Prisma } from 'generated/prisma';
import type { IDynamicTable, IDynamicTableData } from './dynamicTable.types';

/** O mínimo para dizer "de qual tabela": quem lê linha passa a tabela que resolveu, nunca um id solto. */
export type TableRef = Pick<IDynamicTable, 'id'>;

/** Linha viva (não apagada) de uma tabela dinâmica. */
export type DynamicRow = Omit<IDynamicTableData, 'data'> & { data: Record<string, unknown> };

/**
 * Porta pública de leitura do motor DynamicTable para outra feature (ADR-MODULE-BOUNDARIES, PR-4).
 *
 * A guarda de posse mora aqui: a tabela sai sempre do dono (`userId`) e a linha sai sempre de uma tabela já
 * resolvida. Linha de outra tabela, de outro dono ou apagada volta `null`, igual a inexistente; o chamador
 * traduz `null` no erro dele (Contrato §2: `NotFoundError`). Escrita continua no `DynamicTableService`.
 */
export interface DynamicTableReader {
  /** Tabela do dono pelo `internalName` do preset; `null` se o módulo não está instalado. */
  tableOf(userId: string, internalName: string): Promise<IDynamicTable | null>;
  /** Tabela por id, só se for do dono. */
  tableById(userId: string, tableId: string): Promise<IDynamicTable | null>;
  /** Todas as tabelas do dono. */
  tablesOf(userId: string): Promise<IDynamicTable[]>;
  /** Linha `rowId` desta tabela; `null` se não existe ou é de outra tabela. */
  rowIn(table: TableRef, rowId: string): Promise<DynamicRow | null>;
  /** Igual a `rowIn`, sem trazer o dado. */
  existsIn(table: TableRef, rowId: string): Promise<boolean>;
  /** Linhas desta tabela cujo campo de texto é igual a `value`, da mais nova para a mais antiga. */
  rowsByField(table: TableRef, field: string, value: string): Promise<DynamicRow[]>;
  /** O mesmo leitor dentro da transação `tx` (F-MBE-7 a): para reconferir estado antes de escrever. */
  inTx(tx: Prisma.TransactionClient): DynamicTableReader;
}
