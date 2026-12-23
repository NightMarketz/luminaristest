/**
 * ProductCatalogPlugin
 *
 * Regras do cadastro de produto (tabela `products`). CP-4 (BE-INCR-CADASTRO-PRODUTO): inativar é recusado só enquanto um
 * serviço ativo usa o produto. Com saldo ou em venda aberta, inativa. Reativar não tem guarda.
 */
import type { RulePlugin, RuleContext } from '../RuleTypes';
import { ValidationError } from '../../../../lib/errors';
import { resolveTable, tableMatches } from '../shared/tableFinder';
import { isActiveRecord } from '../shared/activeRecord';

const MAX_NAMES = 5;

/** Nomes dos serviços ativos que listam o produto em `associatedProducts`. */
async function activeServicesUsing(ctx: RuleContext, productId: string): Promise<string[]> {
  const services = await resolveTable(ctx, { internalName: 'services', names: ['Services', 'Serviços'] });
  if (!services) return [];
  const rows = await ctx.repository.findAllDataByTableId(services.id);
  return rows
    .map((r) => (r.data as Record<string, unknown>) ?? {})
    .filter((d) => isActiveRecord(d) && [d.associatedProducts].flat().includes(productId))
    .map((d) => String(d.name ?? ''));
}

export const ProductCatalogPlugin: RulePlugin = {
  name: 'ProductCatalogPlugin',
  supports(ctx) {
    return tableMatches(ctx.table, { categories: ['products'], internalNames: ['products'], names: ['Products', 'products', 'Produtos'] });
  },
  async beforeUpdate(ctx) {
    if (!isActiveRecord(ctx.before) || isActiveRecord(ctx.after)) return;
    const names = await activeServicesUsing(ctx, String(ctx.before?.id ?? ctx.after?.id ?? ''));
    if (names.length === 0) return;
    const rest = names.length - MAX_NAMES;
    throw new ValidationError(
      `Este produto não pode ser inativado porque está ligado a serviço ativo: ${names.slice(0, MAX_NAMES).join(', ')}${rest > 0 ? ` e mais ${rest}` : ''}. Tire o produto do serviço ou inative o serviço antes.`,
      { code: 'PRODUCT_IN_SERVICE', services: names.slice(0, MAX_NAMES) },
      'PRODUCT_IN_SERVICE',
    );
  },
};
