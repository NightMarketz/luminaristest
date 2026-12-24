/**
 * ProductCatalogPlugin
 *
 * Regras do cadastro de produto (tabela `products`). CP-4 (BE-INCR-CADASTRO-PRODUTO): inativar é recusado só enquanto um
 * serviço ativo usa o produto. Com saldo ou em venda aberta, inativa. Reativar não tem guarda.
 * CP-7: em `productUnits`, o estoque mínimo é inteiro. Mora aqui, e não no motor, para não travar linha antiga com decimal
 * em outras tabelas; e só confere valor que muda, porque a conta pode já ter um campo com esse nome.
 * CP-14: o dígito verificador do código de barras, também só quando o valor muda.
 */
import type { RulePlugin, RuleContext } from '../RuleTypes';
import { ValidationError } from '../../../../lib/errors';
import { isValidGtin } from '../../../../lib/gtin';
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

const isProductUnitsTable = (ctx: RuleContext) =>
  tableMatches(ctx.table, { internalNames: ['productUnits'], names: ['Product Units', 'Produtos por Unidade'] });

function assertWholeReorderPoint(ctx: RuleContext) {
  const value = ctx.after?.reorderPoint;
  if (value == null || value === ctx.before?.reorderPoint || Number.isInteger(value)) return;
  throw new ValidationError('O estoque mínimo precisa ser um número inteiro.', { code: 'REORDER_POINT_INVALID' }, 'REORDER_POINT_INVALID');
}

function assertBarcode(ctx: RuleContext) {
  const value = ctx.after?.barcode;
  if (value == null || value === '' || value === ctx.before?.barcode || isValidGtin(String(value))) return;
  throw new ValidationError('Código de barras inválido: confira os números digitados.', { code: 'BARCODE_INVALID' }, 'BARCODE_INVALID');
}

export const ProductCatalogPlugin: RulePlugin = {
  name: 'ProductCatalogPlugin',
  supports(ctx) {
    return isProductUnitsTable(ctx) || tableMatches(ctx.table, { categories: ['products'], internalNames: ['products'], names: ['Products', 'products', 'Produtos'] });
  },
  async beforeCreate(ctx) {
    if (isProductUnitsTable(ctx)) assertWholeReorderPoint(ctx);
    else assertBarcode(ctx);
  },
  async beforeUpdate(ctx) {
    if (isProductUnitsTable(ctx)) return assertWholeReorderPoint(ctx);
    assertBarcode(ctx);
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
