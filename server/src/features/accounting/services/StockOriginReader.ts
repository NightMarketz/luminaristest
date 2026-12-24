import type { Prisma } from '@prisma/client';
import type { StockOriginPort } from '../ports/OriginPorts';
import type { AccountingScope } from '../../platform/public/accountingScope.types';

export interface OriginProduct {
  name: string;
  /** `usageType` Sale, Both or absent; an `Internal Use` product never becomes merchandise. */
  isForSale: boolean;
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
}
