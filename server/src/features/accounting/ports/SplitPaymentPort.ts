import type { Prisma } from 'generated/prisma';
import type { AccountingScope } from '../../platform/public/accountingScope.types';

/**
 * Porta do CENTRO para o imposto que o meio de pagamento separa na liquidação ("split payment"; BE-INCR-PAIS-NA-BORDA-F5 P3).
 * O `BankSettlementService` confere os valores e grava o item; SE o split cabe na competência e em QUE conta cada tributo
 * entra é do país. O BR implementa em `paises/br/adapters/SplitPaymentBr`. Argumento OBRIGATÓRIO do construtor.
 */
export interface SplitPaymentPort {
  /**
   * Só leitura, na tx do pré-cheque e antes de qualquer efeito. Lança `ValidationError` quando o split não cabe na
   * competência, no regime da empresa ou falta a conta de um tributo com valor. Tributo com zero devolve conta `null`.
   */
  resolverContas(
    scope: AccountingScope,
    split: { competencia: string; ibsCents: number; cbsCents: number },
    tx: Prisma.TransactionClient,
  ): Promise<{ ibsAccountId: string | null; cbsAccountId: string | null }>;
}
