import type { Prisma } from 'generated/prisma';
import type { AccountingScope } from '../../../../platform/public/accountingScope.types';
import type { IbsCbsCreditoNota } from '../../../models/ibsCbsCredito';
import type { CreditoPisCofinsNota, RazaoCreditoPisCofins } from '../../../models/pisCofinsParams';

/**
 * BE-INCR-PAIS-NA-BORDA-F5 P3: os créditos de tributo do BR nas notas a pagar (`Payable.recoverableTaxLines`), só leitura. Saiu do
 * `IPayableRepository` porque só as apurações de PIS/Cofins e de IBS/CBS o leem.
 */
export interface IPayableTaxCreditRepository {
  /**
   * BE-INCR-PIS-COFINS (nó X8, BRIEF item 6) — só leitura: crédito de PIS/Cofins das notas da unidade com
   * `issueDate` em `[from, to]` (date-only, inclusivo), `status ≠ CANCELLED`, `deletedAt` nulo e linha `PIS_COFINS`
   * em `recoverableTaxLines`. Uma entrada por nota, ordenada por `issueDate`; nota sem as parcelas ⇒ `derivado`.
   */
  findPisCofinsCredits(scope: AccountingScope, from: string, to: string, razao: RazaoCreditoPisCofins, tx?: Prisma.TransactionClient): Promise<CreditoPisCofinsNota[]>;

  /**
   * IBS-CBS-2027 PR-3 (item 16) — só leitura: uma entrada por linha de crédito de IBS/CBS (`recoverableTaxLines`, variante
   * `tributo`) das notas da unidade com `issueDate <= ate` (date-only), `status ≠ CANCELLED`, `deletedAt` nulo. A apuração
   * filtra por mês (APROPRIADO pelo `apropriadoEm`, PENDENTE e uso/consumo pela nota).
   */
  findIbsCbsCredits(scope: AccountingScope, ate: string, tx?: Prisma.TransactionClient): Promise<IbsCbsCreditoNota[]>;
}
