import type { OutTable } from '../../../lib/spreadsheet';
import type { AccountingScope } from '../../platform/public/accountingScope.types';
import type { ExportKind } from '../models/DataExchange.model';

/** A janela pedida, em dias `YYYY-MM-DD`; o DTO já a exigiu. */
export interface ExportWindowInput {
  periodStart: string;
  periodEnd: string;
}

/**
 * Porta do CENTRO para as exportações que só existem num país (BE-INCR-PAIS-NA-BORDA-F5 P2; `ADR-PAIS-NA-BORDA`). Cada
 * gerador traz a policy, as leituras e as colunas do seu tipo e devolve a tabela pronta; o `DataExchangeExportService` faz o
 * que é igual para todos: arquivo, job, período gravado e trilha. O BR implementa em `paises/br/adapters/exportacao/`.
 */
export interface ExportGenerator {
  readonly kind: ExportKind;
  generate(scope: AccountingScope, window: ExportWindowInput): Promise<OutTable>;
}

/** Os geradores por tipo, montados só na factory. Argumento OBRIGATÓRIO do construtor, como as portas de `LedgerPorts`. */
export interface ExportGeneratorRegistry {
  get(kind: ExportKind): ExportGenerator | undefined;
}
