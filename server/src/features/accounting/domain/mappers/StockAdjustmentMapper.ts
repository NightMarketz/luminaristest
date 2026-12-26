import { ValidationError } from '../../../../lib/errors';
import { MAX_CENTS } from '../../../platform/public/money';
import { INVENTORY_ADJUSTMENT_SOURCE_TYPE, INVENTORY_OPENING_OVERLAP_SOURCE_TYPE } from '../../models/Inventory.model';
import { ESTOQUES_CODE, SALDOS_ABERTURA_A_CLASSIFICAR_CODE } from '../../fixtures/ChartOfAccountsFixture';
import type { PostEntryInput } from '../../dtos/PostingDto';
import type { CoverageStep } from '../openingOverlapPlan';

export interface StockAdjustmentEntryData {
  id: string;
  unitId: string;
  /** YYYY-MM-DD */
  occurredOn: string;
  postCents: number;
}

/**
 * Stock adjustment → ledger entry (ADR-INCR-INVENTORY-AJUSTE D4/D8), one per adjustment, for the part the imported opening
 * balance does not already carry:
 *   Débito  1.1.3.01 (Estoques)                          = postCents
 *   Crédito 2.3.4.01 (Saldos de Abertura a Classificar)  = postCents
 * The cents come from the intent row, already integer: they are checked, never converted. Zero has no entry, and asking for
 * one is a caller error.
 *
 * The double-counting guard (EV-16) writes the same two accounts: an overlap is this entry backwards (the balance imported later
 * already debits the stock), an uncovered is this entry again (the balance that covered the stock was reversed).
 */
export class StockAdjustmentMapper {
  /** `automaticWriter`, as in the other subledgers: a month closed and reopened gets the automatic reason (ITG 2000, item 36). */
  public map(adjustment: StockAdjustmentEntryData): PostEntryInput {
    const { id, unitId, occurredOn, postCents } = adjustment;
    return {
      automaticWriter: true,
      unitId,
      date: occurredOn,
      description: `Ajuste de estoque ${id}`,
      sourceType: INVENTORY_ADJUSTMENT_SOURCE_TYPE,
      sourceId: id,
      lines: this.lines(id, ESTOQUES_CODE, SALDOS_ABERTURA_A_CLASSIFICAR_CODE, postCents),
    };
  }

  /** `automaticWriter`: nobody types a reason for it, so a month closed and reopened gets the automatic one (ITG 2000, item 36). */
  public mapGuard(unitId: string, { adjustmentId, sourceType, sourceId, cents, date }: Extract<CoverageStep, { action: 'post' }>): PostEntryInput {
    const overlap = sourceType === INVENTORY_OPENING_OVERLAP_SOURCE_TYPE;
    const [debit, credit] = overlap ? [SALDOS_ABERTURA_A_CLASSIFICAR_CODE, ESTOQUES_CODE] : [ESTOQUES_CODE, SALDOS_ABERTURA_A_CLASSIFICAR_CODE];
    return {
      automaticWriter: true,
      unitId,
      date,
      description: overlap ? 'Ajuste do sistema: estoque já contado na carga inicial' : 'Ajuste do sistema: o balanço que cobria este estoque foi estornado',
      sourceType,
      sourceId,
      lines: this.lines(adjustmentId, debit, credit, cents),
    };
  }

  private lines(id: string, debit: string, credit: string, cents: number): PostEntryInput['lines'] {
    if (!Number.isSafeInteger(cents) || cents <= 0 || cents > MAX_CENTS) {
      throw new ValidationError(`Valor inválido para lançar o ajuste de estoque '${id}'.`);
    }
    return [
      { accountCode: debit, debitCents: cents, creditCents: 0 },
      { accountCode: credit, debitCents: 0, creditCents: cents },
    ];
  }
}
