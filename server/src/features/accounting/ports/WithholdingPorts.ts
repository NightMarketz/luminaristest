import type { Account, LegalParameter, Payable, Prisma, Receivable, ReceivableReceipt, TaxWithholding } from 'generated/prisma';
import type { PfDeducoesInput, WithholdingOverrideInput } from '../dtos/PayableDto';
import type { RegisterReceiptInput, SufferedWithholdingInput } from '../dtos/ReceivableDto';
import type { AccountingScope } from '../../platform/public/accountingScope.types';

/**
 * Portas do CENTRO para a retenção de imposto na liquidação de títulos (BE-INCR-PAIS-NA-BORDA-F5 P3; `ADR-PAIS-NA-BORDA`).
 *
 * O `PayableService` e o `ReceivableService` são donos do título, do saldo e do razão; QUANTO reter, em que conta e com que
 * título de imposto é do país. O BR implementa em `paises/br/adapters/{PayableWithholdingBr,ReceivableWithholdingBr}` e a
 * factory é o único lugar que os monta.
 *
 * O `tx` recebido é o do chamador e tem de chegar a toda leitura e escrita: quando a porta falha no meio, a transação do
 * título desfaz tudo. Implementação que esquece o parâmetro COMPILA (o TypeScript aceita menos parâmetros), então o teste do
 * adaptador confere o `tx` por identidade.
 */

/** O que o centro lê de um plano. Quem criou o plano o recebe de volta em `gravar`; o resto dele é do país. */
export interface WithholdingPlan {
  linhas: readonly { amountCents: bigint }[];
  avisos: string[];
}

/** Baixa sem caixa já gravada: o `PayableService` lança D 2.1.2 / C `accountCode` sob `sourceId = paymentId`. */
export interface WithholdingSettlement {
  paymentId: string;
  withholdingId: string;
  tributo: string;
  amountCents: number;
  accountCode: string;
  date: string;
}

/** Retenção FEITA no pagamento: cálculo e gravação do subrazão. */
export interface PayableWithholdingPort {
  /** Parâmetros legais do cálculo, lidos FORA da tx. */
  fotografia(): Promise<LegalParameter[]>;
  planejar(
    scope: AccountingScope,
    evento: {
      event: 'RECOGNITION' | 'SETTLEMENT';
      counterpartyId: string;
      brutoCents: bigint;
      dataFatoGerador: string;
      legais: LegalParameter[];
      overrides?: readonly WithholdingOverrideInput[];
      pfDeducoes?: PfDeducoesInput;
    },
    tx: Prisma.TransactionClient,
  ): Promise<WithholdingPlan>;
  /** Do valor pago em caixa para o bruto da parcela e o que ela abate do saldo. */
  brutoDaBaixa(
    scope: AccountingScope,
    parcela: { payableId: string; tituloCents: bigint; counterpartyId: string; pagoCents: bigint; restanteCents: bigint; data: string; legais: LegalParameter[] },
  ): Promise<{ brutoCents: bigint; claimCents: bigint }>;
  /** Na tx do chamador: as baixas, as linhas de retenção e o título de imposto. Devolve o que falta lançar no razão. */
  gravar(
    scope: AccountingScope,
    plano: WithholdingPlan,
    titulo: Pick<Payable, 'id'>,
    origem: { originSettlementId: string | null; documentoNumero: string | null; documentoSerie: string | null },
    tx: Prisma.TransactionClient,
  ): Promise<WithholdingSettlement[]>;
  /** Lança o conflito quando o imposto de alguma linha já foi recolhido. Roda antes de qualquer estorno. */
  assertEstornavel(scope: AccountingScope, linhas: readonly TaxWithholding[]): Promise<void>;
  /** Na tx do chamador. Devolve os centavos que o chamador devolve ao saldo do título. */
  reverterNaTx(scope: AccountingScope, linhas: readonly TaxWithholding[], tx: Prisma.TransactionClient): Promise<number>;
  /** Re-drive: a conta a recolher de um tributo pela configuração atual. */
  contaParaBaixa(scope: AccountingScope, tributo: string): Promise<Pick<Account, 'id' | 'code'>>;
}

/** As linhas de retenção gravadas de um título a pagar. */
export interface PayableWithholdingLinesPort {
  findActiveByTitle(scope: AccountingScope, titleType: 'PAYABLE' | 'RECEIVABLE', titleId: string, tx?: Prisma.TransactionClient): Promise<TaxWithholding[]>;
  findActiveByOriginSettlement(scope: AccountingScope, originSettlementId: string, tx?: Prisma.TransactionClient): Promise<TaxWithholding[]>;
  findBySettlement(scope: AccountingScope, settlementId: string, tx?: Prisma.TransactionClient): Promise<TaxWithholding | null>;
  setEntryId(scope: AccountingScope, id: string, entryId: string, tx?: Prisma.TransactionClient): Promise<void>;
}

/** Retenção SOFRIDA no recebimento. O plano é opaco para o centro: volta inteiro em `gravar`. */
export interface ReceivableWithholdingPort {
  /** Tudo o que pode recusar o pedido, sem efeito. */
  planejar(
    scope: AccountingScope,
    receivable: Pick<Receivable, 'counterpartyId'>,
    recebimento: Pick<RegisterReceiptInput, 'amountCents' | 'receivedAt'>,
    retencoes: readonly SufferedWithholdingInput[],
  ): Promise<object>;
  /** Na tx do chamador: uma baixa sem caixa e uma linha de retenção por tributo, ligadas ao recibo do caixa. */
  gravar(
    scope: AccountingScope,
    plano: object,
    receivable: Pick<Receivable, 'id' | 'counterpartyId'>,
    recibo: ReceivableReceipt,
    tx: Prisma.TransactionClient,
  ): Promise<void>;
  /** As retenções ativas que nasceram com este recibo de caixa. */
  doRecibo(scope: AccountingScope, receiptId: string, tx?: Prisma.TransactionClient): Promise<TaxWithholding[]>;
  ligarLancamento(scope: AccountingScope, withholdingId: string, entryId: string, tx: Prisma.TransactionClient): Promise<void>;
  /** Na tx do chamador. Devolve os centavos que o chamador tira do `receivedCents`. */
  reverterNaTx(scope: AccountingScope, receiptId: string, tx: Prisma.TransactionClient): Promise<number>;
}
