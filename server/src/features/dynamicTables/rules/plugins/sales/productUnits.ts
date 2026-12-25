import type { RuleContext } from '../../RuleTypes';
import type { IDynamicTableData, ISchemaField } from '../../../models/DynamicTable.model';
import { resolveTable } from '../../shared/tableFinder';

/** Leitura da linha de Product Units: base da reserva (stockSync) e da validade (expiryGuard), sem ciclo entre os dois. */

/** Heuristic shape of a Product Units table (for custom tables without internalName). */
const PRODUCT_UNITS_MATCH = (fields: ISchemaField[]): boolean => {
  const names = new Set(fields.map(f => f.name));
  return names.has('stock') && names.has('productId') && names.has('unitId');
};

/** Resolve the Product Units table id (indexed-first, schema heuristic fallback). */
export async function findProductUnitsTableId(ctx: RuleContext): Promise<string | null> {
  const t = await resolveTable(ctx, {
    internalName: 'productUnits',
    category: 'inventory',
    schemaMatch: PRODUCT_UNITS_MATCH,
  });
  return t?.id ?? null;
}

/** Read the Product Units entry for a (productId, unitId) pair and return row and table id. */
export async function readProductUnit(ctx: RuleContext, productId: string, unitId: string): Promise<{ entry: IDynamicTableData | null; tableId: string | null }> {
  const productUnitsTableId = await findProductUnitsTableId(ctx);
  if (!productUnitsTableId) return { entry: null, tableId: null };
  const rows = await ctx.repository.findRowsByFieldValue(productUnitsTableId, 'productId', String(productId));
  const entry = rows.find((e: IDynamicTableData) => String((e.data as Record<string, unknown>)?.unitId || '') === String(unitId)) || null;
  return { entry, tableId: productUnitsTableId };
}
