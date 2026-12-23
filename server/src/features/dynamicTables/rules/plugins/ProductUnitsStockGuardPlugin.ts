/**
 * ProductUnitsStockGuardPlugin — EV-23 (BE-INCR-ESTOQUE-COM-VALOR, PR-5).
 *
 * Uma linha nova de estoque não nasce com saldo pela API: seria a entrada manual por outro caminho (sem custo, sem
 * lançamento). Quem cria a linha com saldo é o próprio sistema (`isSystem`, derivado da chamada, nunca do corpo).
 * A edição de `stock` já é barrada pelo motor (`readOnly` no preset), por isso aqui só há o create.
 */
import type { RulePlugin } from '../RuleTypes';
import { ValidationError } from '../../../../lib/errors';
import { tableMatches } from '../shared/tableFinder';

export const ProductUnitsStockGuardPlugin: RulePlugin = {
  name: 'ProductUnitsStockGuardPlugin',
  supports(ctx) {
    return tableMatches(ctx.table, { categories: ['inventory'], internalNames: ['productUnits'], names: ['Product Units', 'productUnits'] });
  },
  beforeCreate(ctx) {
    if (ctx.isSystem !== true && Number(ctx.after?.stock ?? 0) !== 0) {
      throw new ValidationError('O estoque de um registro novo começa em zero. Para dar entrada, use o Estoque inicial ou, na compra, o Contas a Pagar.');
    }
  },
};
