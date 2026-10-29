import type { IssUniprofissionalEnquadramento, Prisma } from 'generated/prisma';
import type { AccountingScope } from '../scope/AccountingScope';

export interface IssUniprofissionalEnquadramentoData {
  codMun: string;
  subitem: string;
  profissionaisHabilitados: number;
  documentoTipo: string;
  sourceDocumentId: string;
  vigenteDesde: string;
  vigenteAte: string | null;
}

/** EFICIENCIA-FISCAL PR-5 (item 29) — único lugar com `prisma.issUniprofissionalEnquadramento.*`. `tx?` em todos. */
export interface IIssUniprofissionalRepository {
  findById(scope: AccountingScope, id: string, tx?: Prisma.TransactionClient): Promise<IssUniprofissionalEnquadramento | null>;
  listByScope(scope: AccountingScope, tx?: Prisma.TransactionClient): Promise<IssUniprofissionalEnquadramento[]>;
  create(scope: AccountingScope, data: IssUniprofissionalEnquadramentoData, tx?: Prisma.TransactionClient): Promise<IssUniprofissionalEnquadramento>;
  softDelete(scope: AccountingScope, id: string, tx?: Prisma.TransactionClient): Promise<void>;
  /** O documento do enquadramento é da unidade e não foi apagado. */
  sourceDocumentDoEscopo(scope: AccountingScope, id: string, tx?: Prisma.TransactionClient): Promise<boolean>;
  runTransaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T>;
}
