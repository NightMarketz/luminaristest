import { ValidationError } from '../../../../lib/errors';
import { MAX_CENTS } from '../../../platform/public/money';
import { INVENTORY_ADJUSTMENT_SOURCE_TYPE } from '../../models/Inventory.model';
import { ESTOQUES_CODE, SALDOS_ABERTURA_A_CLASSIFICAR_CODE } from '../../fixtures/ChartOfAccountsFixture';
import type { PostEntryInput } from '../../dtos/PostingDto';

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
 */
export class StockAdjustmentMapper {
  /** `automaticWriter`, as in the other subledgers: a month closed and reopened gets the automatic reason (ITG 2000, item 36). */
  public map(adjustment: StockAdjustmentEntryData): PostEntryInput {
    const { id, unitId, occurredOn, postCents } = adjustment;
    if (!Number.isSafeInteger(postCents) || postCents <= 0 || postCents > MAX_CENTS) {
      throw new ValidationError(`Valor inválido para lançar o ajuste de estoque '${id}'.`);
    }
    return {
      automaticWriter: true,
      unitId,
      date: occurredOn,
      description: `Ajuste de estoque ${id}`,
      sourceType: INVENTORY_ADJUSTMENT_SOURCE_TYPE,
      sourceId: id,
      lines: [
        { accountCode: ESTOQUES_CODE, debitCents: postCents, creditCents: 0 },
        { accountCode: SALDOS_ABERTURA_A_CLASSIFICAR_CODE, debitCents: 0, creditCents: postCents },
      ],
    };
  }
}
