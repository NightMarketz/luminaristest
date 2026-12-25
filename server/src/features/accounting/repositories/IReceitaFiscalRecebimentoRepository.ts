import type { Prisma, ReceitaFiscalRecebimento } from 'generated/prisma';
import type { AccountingScope } from '../../platform/public/accountingScope.types';

export type OrigemRecebimento = 'SALE_SETTLED' | 'PACKAGE_BALANCE';
/** ANNULLED (#1680, A2): devolução antes da liquidação — o dinheiro não entrou; a linha sai da base e não volta. */
export type StatusRecebimento = 'ACTIVE' | 'REVERTED' | 'ANNULLED';

/** BE-INCR-SIMPLES-CAIXA PR-1 (nó X14-CAIXA, item 1) — um recebimento de venda, base do DAS no regime de caixa. */
export interface ReceitaFiscalRecebimentoData {
  saleId: string;
  dia: string;
  competenciaCaixa: string;
  valorCents: bigint;
  meio: string;
  origem: OrigemRecebimento;
}

/**
 * Contrato do repositório de `receita_fiscal_recebimentos`. Único lugar com `prisma.receitaFiscalRecebimento`. A
 * idempotência é a @@unique (PJ, unidade, venda, origem): gravar de novo não cria nem altera a linha.
 */
export interface IReceitaFiscalRecebimentoRepository {
  /** Cria se não existe; devolve true quando criou. */
  createIfAbsent(scope: AccountingScope, data: ReceitaFiscalRecebimentoData): Promise<boolean>;
  findBySale(scope: AccountingScope, saleId: string): Promise<ReceitaFiscalRecebimento[]>;
  /** ACTIVE → REVERTED com o dia do estorno; devolve quantas linhas mudou (0 se já estava estornada ou não existe). */
  markReverted(scope: AccountingScope, saleId: string, diaEstorno: string): Promise<number>;
  /**
   * #1680 (A2) — ACTIVE de liquidação com `dia` depois de `diaDevolucao` → ANNULLED, com `diaEstorno` = dia da devolução.
   * Devolve quantas linhas mudou (0 se já liquidada, já anulada/estornada ou inexistente).
   */
  markAnnulled(scope: AccountingScope, saleId: string, diaDevolucao: string): Promise<number>;
  /** X14-CAIXA PR-2 (item 8) — os recebidos no mês (ACTIVE e REVERTED; o ANNULLED nunca foi recebido). */
  findByCompetenciaCaixa(scope: AccountingScope, competencia: string, tx?: Prisma.TransactionClient): Promise<ReceitaFiscalRecebimento[]>;
  /** X14-CAIXA PR-2 (item 14; L1 a) — os estornados no mês (REVERTED com `diaEstorno` no mês). */
  findEstornadosNoMes(scope: AccountingScope, competencia: string, tx?: Prisma.TransactionClient): Promise<ReceitaFiscalRecebimento[]>;
  findBySales(scope: AccountingScope, saleIds: readonly string[], tx?: Prisma.TransactionClient): Promise<ReceitaFiscalRecebimento[]>;
}
