/**
 * CP-23 e CP-24 (BE-INCR-CADASTRO-PRODUTO) — gera as variações de um produto (cor e tamanho).
 *
 * Cada variação é uma linha de `products`, com código, preço, saldo e perfil fiscal próprios; `variantGroup` é o id do produto
 * de origem, que segue sendo o mesmo produto. As linhas nascem numa transação só, com o preço de cada unidade. O perfil fiscal
 * vem depois do commit, uma variação por transação: se uma falhar, as outras ficam, e a retomada preenche só a que falta (sem
 * perfil, a emissão da nota dela já bloqueia com o faltante nomeado).
 */
import type { Prisma } from 'generated/prisma';
import type { UserContext } from '../../../lib/authUtils';
import { ForbiddenError, NotFoundError, ValidationError } from '../../../lib/errors';
import { logger } from '../../../lib/logger';
import type { AccountingScope } from '../../accounting/public/accountingScope.types';
import type { DynamicRow, DynamicTableReader } from '../../dynamicTables/public/DynamicTableReader';
import type { DynamicTableService } from '../../dynamicTables/public/dynamicTableService';
import type { IDynamicTable } from '../../dynamicTables/public/dynamicTable.types';
import type { CreateProductVariantsInput, CreateProductVariantsResponse, VariantFiscalProfilesResponse } from '../dtos/ProductCatalogDto';
import type { IProductCatalogPolicy } from '../policies/IProductCatalogPolicy';
import type { IDynamicTableWriteEffects } from './IDynamicTableWriteEffects';

export const PRODUCT_VARIANTS_CREATED = 'product_catalog.variants_created';
export const MAX_VARIANTS = 100;
const VARIANT_FIELDS = ['variantGroup', 'color', 'size'] as const;
/** São de cada item: a variação nasce sem eles, ou com os dela. */
const OWN_FIELDS: ReadonlySet<string> = new Set([...VARIANT_FIELDS, 'name', 'sku', 'barcode', 'isActive']);

type Tx = Prisma.TransactionClient;
type Labels = { color: string | null; size: string | null };
type RunInTransaction = <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;

/** Fatias dos serviços contábeis que a cópia do perfil usa: o centro e, na mesma transação, o dado do país. */
export interface VariantFiscalProfiles {
  copyIfMissing(scope: AccountingScope, sourceRef: string, targetRef: string, tx: Tx): Promise<'COPIED' | 'EXISTS' | 'NO_SOURCE'>;
}
export interface VariantCountryProfiles {
  copyFrom(scope: AccountingScope, sourceRef: string, targetRef: string, tx: Tx): Promise<void>;
}
export interface VariantAudit {
  append(
    tx: Tx,
    scope: AccountingScope,
    event: { actorUserId: string; eventType: string; targetType: string; targetId: string; payload: Record<string, unknown> },
  ): Promise<void>;
}

const text = (value: unknown): string | null => (typeof value === 'string' && value.trim() !== '' ? value.trim() : null);
const labelsOf = ({ data }: DynamicRow): Labels => ({ color: text(data.color), size: text(data.size) });
/** "Vermelho" e " vermelho " são a mesma cor. */
const keyOf = ({ color, size }: Labels): string => JSON.stringify([color, size].map((v) => v?.toLocaleLowerCase('pt-BR') ?? null));

export class ProductVariantService {
  constructor(
    private readonly policy: IProductCatalogPolicy,
    private readonly reader: DynamicTableReader,
    private readonly runInTransaction: RunInTransaction,
    /** O motor inteiro ligado à tx, como no `SaleCreationService`: a linha recém-criada só existe dentro dela. */
    private readonly engineInTx: (tx: Tx) => DynamicTableService,
    private readonly profiles: VariantFiscalProfiles,
    private readonly countryProfiles: VariantCountryProfiles,
    private readonly audit: VariantAudit,
    private readonly effects: Pick<IDynamicTableWriteEffects, 'afterDataWrite'>,
  ) {}

  async createVariants(user: UserContext, scope: AccountingScope, productId: string, input: CreateProductVariantsInput): Promise<CreateProductVariantsResponse> {
    if (!this.policy.canCreateVariants(user)) throw new ForbiddenError();
    const products = await this.productsOf(user);
    const productUnits = await this.reader.tableOf(user.userId, 'productUnits');
    const wanted = combine(input.colors, input.sizes);

    const { group, created, skipped } = await this.runInTransaction(async (tx) => {
      const engine = this.engineInTx(tx);
      const reader = this.reader.inTx(tx);
      const source = await this.sourceOf(reader, products, productId);
      const own: Labels = { color: input.origin?.color || labelsOf(source).color, size: input.origin?.size || labelsOf(source).size };
      const taken = new Set((await reader.rowsByField(products, 'variantGroup', source.id)).filter((r) => r.id !== source.id).map((r) => keyOf(labelsOf(r))));
      if (taken.has(keyOf(own))) {
        throw new ValidationError('Já existe uma variação com a cor e o tamanho informados para o produto de origem.', { code: 'VARIANT_ALREADY_EXISTS', ...own }, 'VARIANT_ALREADY_EXISTS');
      }
      taken.add(keyOf(own));

      // `isSystem`: `variantGroup` é só de leitura para quem edita a linha.
      await engine.updateTableData(user, source.id, { data: { variantGroup: source.id, ...filled(own) } }, { tx, isSystem: true });

      const shared = sharedFields(products, source);
      const base = baseName(String(source.data.name ?? ''), own);
      const prices = productUnits ? await reader.rowsByField(productUnits, 'productId', source.id) : [];
      const outcome = { group: source.id, created: [] as CreateProductVariantsResponse['created'], skipped: [] as Labels[] };
      for (const labels of wanted) {
        if (taken.has(keyOf(labels))) {
          outcome.skipped.push(labels);
          continue;
        }
        const name = [base, labels.color, labels.size].filter(Boolean).join(' ');
        const { id } = await engine.createTableData(user, products.id, { data: { ...shared, name, variantGroup: source.id, ...filled(labels) } }, { tx, isSystem: true });
        if (productUnits) await this.copyPrices(user, tx, engine, reader, productUnits, prices, id);
        outcome.created.push({ id, name, ...labels });
      }
      if (outcome.created.length > 0) {
        await this.audit.append(tx, scope, {
          actorUserId: scope.actorUserId,
          eventType: PRODUCT_VARIANTS_CREATED,
          targetType: 'product',
          targetId: source.id,
          payload: { created: outcome.created.length, skipped: outcome.skipped.length },
        });
      }
      return outcome;
    });

    this.effects.afterDataWrite(user.userId);
    const newIds = created.map((c) => c.id);
    return { variantGroup: group, created, skipped, fiscalProfiles: await this.profilesAfterCreate(user, scope, products, group, newIds, input.copyFiscalProfile) };
  }

  /** Retomada: preenche o perfil fiscal só de quem ficou sem. Repetir não muda nada. */
  async copyFiscalProfiles(user: UserContext, scope: AccountingScope, productId: string): Promise<VariantFiscalProfilesResponse> {
    if (!this.policy.canCreateVariants(user)) throw new ForbiddenError();
    const products = await this.productsOf(user);
    const source = await this.sourceOf(this.reader, products, productId);
    const { copied, missing } = await this.copyToGroup(scope, products, source.id);
    return { copied, missing };
  }

  private async productsOf(user: UserContext): Promise<IDynamicTable> {
    const products = await this.reader.tableOf(user.userId, 'products');
    if (!products) throw new NotFoundError('Produto não encontrado.');
    // Sem o campo no esquema o motor descarta o valor em silêncio, e cada pedido criaria tudo de novo.
    const names = new Set(products.schema.fields.map((f) => f.name));
    const absent = VARIANT_FIELDS.filter((f) => !names.has(f));
    if (absent.length > 0) {
      throw new ValidationError('O cadastro de produtos desta conta ainda não tem os campos de variação.', { code: 'VARIANT_FIELDS_MISSING', fields: absent }, 'VARIANT_FIELDS_MISSING');
    }
    return products;
  }

  /** O produto de origem do grupo, mesmo quando o pedido vem por uma das variações. */
  private async sourceOf(reader: DynamicTableReader, products: IDynamicTable, productId: string): Promise<DynamicRow> {
    const row = await reader.rowIn(products, productId);
    if (!row) throw new NotFoundError('Produto não encontrado.');
    const group = text(row.data.variantGroup);
    if (!group || group === row.id) return row;
    const source = await reader.rowIn(products, group);
    if (!source) {
      throw new ValidationError('O produto que deu origem a estas variações foi excluído. Cadastre a nova cor ou tamanho como produto.', { code: 'VARIANT_SOURCE_DELETED' }, 'VARIANT_SOURCE_DELETED');
    }
    return source;
  }

  /** As linhas por unidade já existem (`ProductAutoStockPlugin`), com saldo 0 e sem preço. */
  private async copyPrices(user: UserContext, tx: Tx, engine: DynamicTableService, reader: DynamicTableReader, productUnits: IDynamicTable, prices: DynamicRow[], variantId: string): Promise<void> {
    for (const row of await reader.rowsByField(productUnits, 'productId', variantId)) {
      const salePrice = prices.find((p) => p.data.unitId === row.data.unitId)?.data.salePrice;
      if (salePrice != null) await engine.updateTableData(user, row.id, { data: { salePrice } }, { tx, isSystem: true });
    }
  }

  private async profilesAfterCreate(user: UserContext, scope: AccountingScope, products: IDynamicTable, group: string, newIds: string[], requested: boolean): Promise<CreateProductVariantsResponse['fiscalProfiles']> {
    if (!requested) return { copied: 0, missing: newIds, skippedReason: 'NOT_REQUESTED' };
    try {
      const { copied, missing, noSource } = await this.copyToGroup(scope, products, group);
      return { copied, missing, skippedReason: noSource ? 'NO_SOURCE_PROFILE' : null };
    } catch (error) {
      if (error instanceof ForbiddenError) return { copied: 0, missing: newIds, skippedReason: 'NO_FISCAL_PERMISSION' };
      throw error;
    }
  }

  private async copyToGroup(scope: AccountingScope, products: IDynamicTable, group: string): Promise<VariantFiscalProfilesResponse & { noSource: boolean }> {
    const result = { copied: 0, missing: [] as string[], noSource: false };
    const variants = (await this.reader.rowsByField(products, 'variantGroup', group)).filter((r) => r.id !== group);
    for (const { id } of variants) {
      try {
        const outcome = await this.runInTransaction(async (tx) => {
          const copied = await this.profiles.copyIfMissing(scope, group, id, tx);
          if (copied === 'COPIED') await this.countryProfiles.copyFrom(scope, group, id, tx);
          return copied;
        });
        if (outcome === 'COPIED') result.copied += 1;
        if (outcome === 'NO_SOURCE') {
          result.missing.push(id);
          result.noSource = true;
        }
      } catch (error) {
        if (error instanceof ForbiddenError) throw error;
        // As variações já existem: a falha de uma não desfaz as outras, e a resposta diz qual ficou sem perfil.
        logger.error('Cópia do perfil fiscal para a variação falhou', { group, productId: id, error: error instanceof Error ? error.message : String(error) });
        result.missing.push(id);
      }
    }
    return result;
  }
}

function combine(colors: string[], sizes: string[]): Labels[] {
  const requested = (colors.length || 1) * (sizes.length || 1);
  if (requested > MAX_VARIANTS) {
    throw new ValidationError(`São ${requested} combinações; o máximo por vez é ${MAX_VARIANTS}.`, { code: 'TOO_MANY_VARIANTS', requested, max: MAX_VARIANTS }, 'TOO_MANY_VARIANTS');
  }
  const byKey = new Map<string, Labels>();
  for (const color of colors.length ? colors : [null]) {
    for (const size of sizes.length ? sizes : [null]) {
      const labels = { color, size };
      if (!byKey.has(keyOf(labels))) byKey.set(keyOf(labels), labels);
    }
  }
  return [...byKey.values()];
}

const filled = ({ color, size }: Labels) => ({ ...(color && { color }), ...(size && { size }) });

/** O que a variação herda: tudo o que a origem tem preenchido, menos o que é de cada item e o que não pode repetir. */
function sharedFields(products: IDynamicTable, source: DynamicRow): Record<string, unknown> {
  const inherited = products.schema.fields.filter((f) => !f.unique && !OWN_FIELDS.has(f.name) && source.data[f.name] != null);
  return Object.fromEntries(inherited.map((f) => [f.name, source.data[f.name]]));
}

/** "Esmalte Vermelho", com a cor Vermelho, é "Esmalte": senão a variação sairia "Esmalte Vermelho Nude". */
function baseName(name: string, { color, size }: Labels): string {
  let base = name.trim();
  for (const label of [size, color]) {
    if (label && base.toLocaleLowerCase('pt-BR').endsWith(` ${label.toLocaleLowerCase('pt-BR')}`)) base = base.slice(0, -label.length).trimEnd();
  }
  return base;
}
