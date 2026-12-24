/**
 * CP-12 (BE-INCR-CADASTRO-PRODUTO) — acha o produto pelo código lido ou digitado: `barcode` exato e, sem achado, `sku` exato.
 *
 * Mais de um produto com o mesmo código é 409 com os candidatos: `unique` do motor é conferido pela aplicação, não pelo
 * banco, e escolher um em silêncio venderia o produto errado. Só lê; quem recusa inativo e vencido é o plugin de vendas.
 */
import type { UserContext } from '../../../lib/authUtils';
import { ForbiddenError, NotFoundError, ProductCodeAmbiguousError, ProductCodeNotFoundError } from '../../../lib/errors';
import { isValidDateOnly } from '../../../lib/dateOnly';
import type { DynamicRow, DynamicTableReader } from '../../dynamicTables/public/DynamicTableReader';
import { localDay, resolveTimeZone } from '../../scheduling/public/agenda';
import type { ProductLookupQuery, ProductLookupResponse } from '../dtos/ProductCatalogDto';
import type { IProductCatalogPolicy } from '../policies/IProductCatalogPolicy';

export const DEFAULT_UNIT_OF_MEASURE = 'UN';
const MAX_CANDIDATES = 5;
const CODE_FIELDS = ['barcode', 'sku'] as const;

const text = (value: unknown): string | null => (typeof value === 'string' && value !== '' ? value : null);
const numeric = (value: unknown): number | null => (value == null || !Number.isFinite(Number(value)) ? null : Number(value));

export class ProductCatalogService {
  constructor(
    private readonly policy: IProductCatalogPolicy,
    private readonly reader: DynamicTableReader,
  ) {}

  async lookup(user: UserContext, { code, unitId }: ProductLookupQuery): Promise<ProductLookupResponse> {
    if (!this.policy.canLookup(user)) throw new ForbiddenError();
    const unit = unitId ? await this.ownUnit(user, unitId) : null;

    const products = await this.reader.tableOf(user.userId, 'products');
    for (const match of products ? CODE_FIELDS : []) {
      const found = await this.reader.rowsByField(products!, match, code);
      if (found.length > 1) {
        throw new ProductCodeAmbiguousError(
          code,
          found.slice(0, MAX_CANDIDATES).map((row) => ({ id: row.id, name: String(row.data.name ?? ''), match })),
        );
      }
      if (found.length === 1) {
        return { match, product: toProduct(found[0]), productUnit: unit ? await this.productUnit(user, found[0].id, unit) : null };
      }
    }
    throw new ProductCodeNotFoundError(code);
  }

  /** Unidade de outra conta responde igual a inexistente. */
  private async ownUnit(user: UserContext, unitId: string): Promise<DynamicRow> {
    const units = await this.reader.tableOf(user.userId, 'units');
    const unit = units && (await this.reader.rowIn(units, unitId));
    if (!unit) throw new NotFoundError('Unidade não encontrada.');
    return unit;
  }

  private async productUnit(user: UserContext, productId: string, unit: DynamicRow): Promise<ProductLookupResponse['productUnit']> {
    const table = await this.reader.tableOf(user.userId, 'productUnits');
    const row = table && (await this.reader.rowsByField(table, 'productId', productId)).find((r) => r.data.unitId === unit.id);
    if (!row) return null;
    const stock = numeric(row.data.stock) ?? 0;
    const reserved = numeric(row.data.reserved) ?? 0;
    // O dia ESCRITO: o motor grava instante UTC, e `new Date` no fuso do processo recuaria um dia.
    const day = String(row.data.nextExpiryDate ?? '').slice(0, 10);
    const nextExpiryDate = isValidDateOnly(day) ? day : null;
    return {
      id: row.id,
      unitId: unit.id,
      salePrice: numeric(row.data.salePrice),
      stock,
      reserved,
      available: stock - reserved,
      reorderPoint: numeric(row.data.reorderPoint),
      nextExpiryDate,
      expired: nextExpiryDate !== null && nextExpiryDate < localDay(Date.now(), resolveTimeZone(unit.data.timeZone)),
    };
  }
}

function toProduct({ id, data }: DynamicRow): ProductLookupResponse['product'] {
  return {
    id,
    name: String(data.name ?? ''),
    brand: text(data.brand),
    sku: text(data.sku),
    barcode: text(data.barcode),
    unitOfMeasure: text(data.unitOfMeasure) ?? DEFAULT_UNIT_OF_MEASURE,
    usageType: text(data.usageType),
    isActive: data.isActive !== false,
    variantGroup: text(data.variantGroup),
    color: text(data.color),
    size: text(data.size),
  };
}
