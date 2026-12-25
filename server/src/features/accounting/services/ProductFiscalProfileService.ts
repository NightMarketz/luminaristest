import { ForbiddenError, NotFoundError } from '../../../lib/errors';
import type { Prisma, ProductFiscalProfile } from 'generated/prisma';
import type { AccountingScope } from '../../platform/public/accountingScope.types';
import type { IAccountingPolicy } from '../policies/IAccountingPolicy';
import type { IProductFiscalProfileRepository, ProductFiscalProfileData } from '../repositories/IProductFiscalProfileRepository';
import type { AuditService } from '../../platform/public/audit';
import type { UpsertProductFiscalProfileInput } from '../dtos/ProductFiscalProfileDto';

export const PRODUCT_FISCAL_PROFILE_UPDATED = 'product_fiscal_profile.updated';
export const PRODUCT_FISCAL_PROFILE_DELETED = 'product_fiscal_profile.deleted';

export interface ProductFiscalProfileView {
  productRef: string;
  ncm: string;
  cest: string | null;
  origem: number;
  cfopPadrao: string;
  csosn: string | null;
  cstIcms: string | null;
  /** null => a emissão usa a unidade de medida do cadastro do produto (I09, CP-19). */
  uCom: string | null;
  /** null => a emissão usa o código de barras do cadastro, ou "SEM GTIN" (I03, CP-19). */
  cEan: string | null;
  cstPis: string;
  cstCofins: string;
  ibsCbsCst: string | null;
  ibsCbsClassTrib: string | null;
  /** null => a emissão usa `products.name` (I04). */
  xProd: string | null;
  updatedAt: string;
}

/**
 * BE-INCR-NFCE (nó X10a, item 10; F-NFCE-3 b) — perfil fiscal DO PRODUTO: NCM, origem, CFOP, CSOSN/CST, unidade, GTIN e
 * CST de PIS/COFINS/IBS-CBS por `productRef` (linha `products`). Um perfil por produto para todas as unidades do dono;
 * `upsert` idempotente; `delete` = soft com rename-on-delete. Não lê o preset `products` — a existência da linha é do
 * chamador/FE (regra 3: nó vizinho); a emissão cruza os dois (item 11).
 */
export class ProductFiscalProfileService {
  constructor(
    private readonly repo: IProductFiscalProfileRepository,
    private readonly policy: IAccountingPolicy,
    private readonly auditService: AuditService,
  ) {}

  async list(scope: AccountingScope): Promise<ProductFiscalProfileView[]> {
    if (!this.policy.canReadFiscalProfile(scope)) throw new ForbiddenError('Você não tem permissão para ler o perfil fiscal de produtos.');
    return this.resolveForEmission(scope);
  }

  /** Só a emissão chama, depois da policy do documento fiscal (EMENDA-1 BAL-56). Nenhum controller expõe. */
  async resolveForEmission(scope: AccountingScope): Promise<ProductFiscalProfileView[]> {
    return (await this.repo.listByOwner(scope)).map((r) => this.toView(r));
  }

  async get(scope: AccountingScope, productRef: string): Promise<ProductFiscalProfileView> {
    if (!this.policy.canReadFiscalProfile(scope)) throw new ForbiddenError('Você não tem permissão para ler o perfil fiscal de produtos.');
    const row = await this.repo.findByProductRef(scope, productRef);
    if (!row) throw new NotFoundError(`Perfil fiscal do produto '${productRef}' não cadastrado.`);
    return this.toView(row);
  }

  async upsert(scope: AccountingScope, productRef: string, input: UpsertProductFiscalProfileInput): Promise<ProductFiscalProfileView> {
    if (!this.policy.canManageProductFiscalProfile(scope)) throw new ForbiddenError('Você não tem permissão para alterar o perfil fiscal de produtos.');
    const { unitId: _unitId, ...data } = input;
    return this.repo.runTransaction(async (tx) => this.toView(await this.write(scope, productRef, data, tx)));
  }

  /**
   * CP-24 (BE-INCR-CADASTRO-PRODUTO): dá a `targetRef` uma cópia do perfil de `sourceRef`, na `tx` de quem chama. Quem já tem
   * perfil fica como está. Código de barras e descrição da nota são do item, não do grupo: ficam nulos, e a emissão usa os
   * do cadastro (CP-19, I04).
   */
  async copyIfMissing(scope: AccountingScope, sourceRef: string, targetRef: string, tx: Prisma.TransactionClient): Promise<'COPIED' | 'EXISTS' | 'NO_SOURCE'> {
    if (!this.policy.canManageProductFiscalProfile(scope)) throw new ForbiddenError('Você não tem permissão para alterar o perfil fiscal de produtos.');
    if (await this.repo.findByProductRef(scope, targetRef, tx)) return 'EXISTS';
    const source = await this.repo.findByProductRef(scope, sourceRef, tx);
    if (!source) return 'NO_SOURCE';
    const { productRef: _ref, updatedAt: _updatedAt, ...codes } = this.toView(source);
    await this.write(scope, targetRef, { ...codes, cEan: null, xProd: null }, tx);
    return 'COPIED';
  }

  private async write(scope: AccountingScope, productRef: string, data: ProductFiscalProfileData, tx: Prisma.TransactionClient): Promise<ProductFiscalProfile> {
    const row = await this.repo.upsert(scope, productRef, data, tx);
    await this.auditService.append(tx, scope, {
      actorUserId: scope.actorUserId,
      eventType: PRODUCT_FISCAL_PROFILE_UPDATED,
      targetType: 'product_fiscal_profile',
      targetId: row.id,
      // códigos apenas (BRIEF item 26: sem PII nem texto livre — xProd fica fora)
      payload: {
        productRef: row.productRef,
        ncm: row.ncm,
        cest: row.cest ?? '',
        origem: String(row.origem),
        cfopPadrao: row.cfopPadrao,
        csosn: row.csosn ?? '',
        cstIcms: row.cstIcms ?? '',
        cstPis: row.cstPis,
        cstCofins: row.cstCofins,
        ibsCbsCst: row.ibsCbsCst ?? '',
        ibsCbsClassTrib: row.ibsCbsClassTrib ?? '',
      },
    });
    return row;
  }

  async delete(scope: AccountingScope, productRef: string): Promise<void> {
    if (!this.policy.canManageProductFiscalProfile(scope)) throw new ForbiddenError('Você não tem permissão para alterar o perfil fiscal de produtos.');
    const row = await this.repo.findByProductRef(scope, productRef);
    if (!row) throw new NotFoundError(`Perfil fiscal do produto '${productRef}' não cadastrado.`);
    await this.repo.runTransaction(async (tx) => {
      await this.repo.softDelete(scope, productRef, tx);
      await this.auditService.append(tx, scope, {
        actorUserId: scope.actorUserId,
        eventType: PRODUCT_FISCAL_PROFILE_DELETED,
        targetType: 'product_fiscal_profile',
        targetId: row.id,
        payload: { productRef, ncm: row.ncm },
      });
    });
  }

  private toView(row: ProductFiscalProfile): ProductFiscalProfileView {
    return {
      productRef: row.productRef,
      ncm: row.ncm,
      cest: row.cest,
      origem: row.origem,
      cfopPadrao: row.cfopPadrao,
      csosn: row.csosn,
      cstIcms: row.cstIcms,
      uCom: row.uCom,
      cEan: row.cEan,
      cstPis: row.cstPis,
      cstCofins: row.cstCofins,
      ibsCbsCst: row.ibsCbsCst,
      ibsCbsClassTrib: row.ibsCbsClassTrib,
      xProd: row.xProd,
      updatedAt: row.updatedAt.toISOString(),
    };
  }
}
