import type { Prisma, ProductFiscalProfile } from 'generated/prisma';
import type { AccountingScope } from '../../platform/public/accountingScope.types';

export interface ProductFiscalProfileData {
  ncm: string;
  cest?: string | null;
  origem: number;
  cfopPadrao: string;
  csosn?: string | null;
  cstIcms?: string | null;
  /** `null`/ausente = vale o cadastro do produto (CP-18). */
  uCom?: string | null;
  cEan?: string | null;
  cstPis: string;
  cstCofins: string;
  ibsCbsCst?: string | null;
  ibsCbsClassTrib?: string | null;
  xProd?: string | null;
}

/** Campos do perfil que o cadastro do produto pode suprir (CP-18). */
export type CatalogBackedField = 'cEan' | 'uCom';

/**
 * BE-INCR-NFCE (nó X10a, item 10) — único lugar com `prisma.productFiscalProfile.*`. `tx?` em todos. O perfil é do DONO
 * (F-NFCE-3 b: sem unitId) — o filtro é `scope.ownerUserId`, e duas unidades do mesmo dono leem a mesma linha. Soft-delete
 * com rename-on-delete do `productRef` (`deleted:<id>:<ref>`), como o ServiceFiscalProfile.
 */
export interface IProductFiscalProfileRepository {
  findByProductRef(scope: AccountingScope, productRef: string, tx?: Prisma.TransactionClient): Promise<ProductFiscalProfile | null>;
  findManyByProductRefs(scope: AccountingScope, productRefs: string[], tx?: Prisma.TransactionClient): Promise<ProductFiscalProfile[]>;
  listByOwner(scope: AccountingScope, tx?: Prisma.TransactionClient): Promise<ProductFiscalProfile[]>;
  upsert(scope: AccountingScope, productRef: string, data: ProductFiscalProfileData, tx?: Prisma.TransactionClient): Promise<ProductFiscalProfile>;
  /** Troca UM campo só se ele ainda vale `from` (CP-20: repasse e volta). `false` = mudou no meio ou o perfil não existe. */
  swapCatalogField(
    scope: AccountingScope,
    productRef: string,
    field: CatalogBackedField,
    from: string | null,
    to: string | null,
    tx?: Prisma.TransactionClient,
  ): Promise<boolean>;
  softDelete(scope: AccountingScope, productRef: string, tx?: Prisma.TransactionClient): Promise<number>;
  runTransaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T>;
}
