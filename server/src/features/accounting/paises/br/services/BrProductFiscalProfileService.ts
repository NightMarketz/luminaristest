import type { Prisma } from 'generated/prisma';
import { ForbiddenError, NotFoundError } from '../../../../../lib/errors';
import type { AccountingScope } from '../../../../platform/public/accountingScope.types';
import type { IAccountingPolicy } from '../../../policies/IAccountingPolicy';
import type { AuditService } from '../../../../platform/public/audit';
import type { UpsertBrProductFiscalProfileInput } from '../dtos/BrProductFiscalProfileDto';
import type { IBrProductFiscalProfileRepository } from '../repositories/IBrProductFiscalProfileRepository';

export const BR_PRODUCT_FISCAL_PROFILE_UPDATED = 'br_product_fiscal_profile.updated';

export interface BrProductFiscalProfileView {
  productRef: string;
  /** null => não informado. */
  cAtivSN: string | null;
  updatedAt: string | null;
}

/**
 * Dados brasileiros do perfil fiscal do produto (EMISSAO-NATIVA EN-21; F-NE-3 a). Sob o recurso do centro e com a mesma
 * policy dele (F-PBA-4 a): sem perfil fiscal do produto, 404. Excluir é do centro; o satélite acompanha.
 */
export class BrProductFiscalProfileService {
  constructor(
    private readonly repo: IBrProductFiscalProfileRepository,
    private readonly policy: IAccountingPolicy,
    private readonly auditService: AuditService,
  ) {}

  async get(scope: AccountingScope, productRef: string): Promise<BrProductFiscalProfileView> {
    if (!this.policy.canReadFiscalProfile(scope)) throw new ForbiddenError('Você não tem permissão para ler o perfil fiscal de produtos.');
    const row = await this.repo.findByProductRef(scope, productRef);
    if (!row) throw this.naoCadastrado(productRef);
    return { productRef: row.productRef, cAtivSN: row.br?.cAtivSN ?? null, updatedAt: row.br?.updatedAt.toISOString() ?? null };
  }

  async upsert(scope: AccountingScope, productRef: string, input: UpsertBrProductFiscalProfileInput): Promise<BrProductFiscalProfileView> {
    if (!this.policy.canManageProductFiscalProfile(scope)) throw new ForbiddenError('Você não tem permissão para alterar o perfil fiscal de produtos.');
    return this.repo.runTransaction((tx) => this.write(scope, productRef, input.cAtivSN, tx));
  }

  /** CP-24: a cópia do perfil do centro leva junto o dado brasileiro da origem, na mesma `tx`. */
  async copyFrom(scope: AccountingScope, sourceRef: string, targetRef: string, tx: Prisma.TransactionClient): Promise<void> {
    if (!this.policy.canManageProductFiscalProfile(scope)) throw new ForbiddenError('Você não tem permissão para alterar o perfil fiscal de produtos.');
    const cAtivSN = (await this.repo.findByProductRef(scope, sourceRef, tx))?.br?.cAtivSN;
    if (cAtivSN) await this.write(scope, targetRef, cAtivSN, tx);
  }

  private async write(scope: AccountingScope, productRef: string, cAtivSN: string | null, tx: Prisma.TransactionClient): Promise<BrProductFiscalProfileView> {
    const centro = await this.repo.findByProductRef(scope, productRef, tx);
    if (!centro) throw this.naoCadastrado(productRef);
    const row = await this.repo.upsert(scope, centro.id, { cAtivSN }, tx);
    await this.auditService.append(tx, scope, {
      actorUserId: scope.actorUserId,
      eventType: BR_PRODUCT_FISCAL_PROFILE_UPDATED,
      targetType: 'product_fiscal_profile',
      targetId: centro.id,
      payload: { productRef, cAtivSN: row.cAtivSN ?? '' },
    });
    return { productRef, cAtivSN: row.cAtivSN, updatedAt: row.updatedAt.toISOString() };
  }

  private naoCadastrado(productRef: string): NotFoundError {
    return new NotFoundError(`Perfil fiscal do produto '${productRef}' não cadastrado.`);
  }
}
