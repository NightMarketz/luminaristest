import type { Prisma } from '@prisma/client';
import type { StockOriginPort } from '../ports/OriginPorts';
import type { AccountingScope } from '../../platform/public/accountingScope.types';
import { classifySaleItem, toNum } from '../../../lib/saleLine';
import { adjustmentInboundKey } from './PhysicalStockSync';

export interface OriginProduct {
  name: string;
  /** `usageType` Sale, Both or absent; an `Internal Use` product never becomes merchandise. */
  isForSale: boolean;
}

/** One product line of a sale, with the quantity the COGS posting would take out. */
export interface SoldProductLine {
  saleId: string;
  productRef: string;
  qty: number;
}

const dataOf = (row: { data: unknown }) => (row.data ?? {}) as Record<string, unknown>;

/**
 * StockOriginReader — what the stock adjustment needs to know from the operational catalog (products, physical stock),
 * through the origin port: the accounting core never imports the origin module. Reads only; no accounting rule here. With `tx`,
 * the reads see what the caller's transaction sees.
 */
export class StockOriginReader {
  constructor(private readonly origin: StockOriginPort) {}

  private at(tx?: Prisma.TransactionClient): StockOriginPort {
    return tx ? this.origin.withTransaction(tx) : this.origin;
  }

  /** The owner's live products among `productRefs`. `findDataByIds` is global: the table check keeps other owners out. */
  async findProducts(scope: AccountingScope, productRefs: string[], tx?: Prisma.TransactionClient): Promise<Map<string, OriginProduct>> {
    const origin = this.at(tx);
    const table = await origin.findTableByInternalName(scope.ownerUserId, 'products');
    if (!table) return new Map();
    const rows = (await origin.findDataByIds(productRefs)).filter((r) => r.dynamicTableId === table.id);
    return new Map(
      rows.map((r) => {
        const d = dataOf(r);
        return [r.id, { name: String(d.name ?? r.id), isForSale: d.usageType !== 'Internal Use' }];
      }),
    );
  }

  /** Physical units per product in the unit. A product without a `productUnits` row in the unit is absent from the map. */
  async physicalByProduct(scope: AccountingScope, tx?: Prisma.TransactionClient): Promise<Map<string, number>> {
    const origin = this.at(tx);
    const table = await origin.findTableByInternalName(scope.ownerUserId, 'productUnits');
    const out = new Map<string, number>();
    if (!table) return out;
    for (const row of await origin.findRowsByFieldValue(table.id, 'unitId', scope.unitId)) {
      const d = dataOf(row);
      if (!d.productId) continue;
      const ref = String(d.productId);
      out.set(ref, (out.get(ref) ?? 0) + (Number(d.stock) || 0));
    }
    return out;
  }

  /**
   * Units per product the physical stock lacks to take back what the adjustment wrote in it. Same rule as the origin's own: the
   * balance never goes below zero nor below what open sales reserved. A product the adjustment did not write lacks nothing.
   */
  async adjustmentShortage(scope: AccountingScope, adjustmentId: string, productRefs: string[], tx: Prisma.TransactionClient): Promise<Map<string, number>> {
    const origin = this.at(tx);
    const [movements, units] = [
      await origin.findTableByInternalName(scope.ownerUserId, 'stockMovements'),
      await origin.findTableByInternalName(scope.ownerUserId, 'productUnits'),
    ];
    const out = new Map<string, number>();
    if (!movements || !units) return out;
    const written = (await origin.findRowsByFieldValues(movements.id, 'detailKey', productRefs.map((ref) => adjustmentInboundKey(adjustmentId, ref)))).map(dataOf);
    const balances = new Map((await origin.findRowsByFieldValue(units.id, 'unitId', scope.unitId)).map(dataOf).map((d) => [String(d.productId), d]));
    for (const line of written) {
      const productRef = String(line.productId);
      const balance = balances.get(productRef);
      const left = (Number(balance?.stock) || 0) - (Number(line.quantity) || 0);
      const missing = Math.max(0, Number(balance?.reserved) || 0) - left;
      if (missing > 0) out.set(productRef, missing);
    }
    return out;
  }

  /** Product lines of the sales among `saleIds` that are still `Finalized` in the unit (a returned sale has no cost to book). */
  async finalizedProductLines(scope: AccountingScope, saleIds: string[], tx?: Prisma.TransactionClient): Promise<SoldProductLine[]> {
    if (saleIds.length === 0) return [];
    const origin = this.at(tx);
    const [sales, items] = await Promise.all([
      origin.findTableByInternalName(scope.ownerUserId, 'sales'),
      origin.findTableByInternalName(scope.ownerUserId, 'saleItems'),
    ]);
    if (!sales || !items) return [];
    const finalized = (await origin.findDataByIds(saleIds))
      .filter((r) => r.dynamicTableId === sales.id && dataOf(r).status === 'Finalized' && dataOf(r).unitId === scope.unitId)
      .map((r) => r.id);
    // Same rule as the COGS bridge (`loadSalePackageInfo`): only a product line with a product reference carries cost.
    return (await origin.findRowsByFieldValues(items.id, 'saleId', finalized)).flatMap((r) => {
      const d = dataOf(r);
      if (classifySaleItem(d) !== 'Product' || !d.productId) return [];
      return [{ saleId: String(d.saleId), productRef: String(d.productId), qty: toNum(d.quantity) }];
    });
  }
}
