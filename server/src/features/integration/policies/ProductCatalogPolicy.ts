import type { UserContext } from '../../../lib/authUtils';
import type { IProductCatalogPolicy } from './IProductCatalogPolicy';

/**
 * O usuário só enxerga o próprio catálogo: a tabela sai sempre do dono (`DynamicTableReader.tableOf`), então código de
 * outra conta responde como inexistente. Funcionário nem chega aqui: a família é "só dono" no `tenantMemberGate`.
 */
export class ProductCatalogPolicy implements IProductCatalogPolicy {
  canLookup(user: UserContext): boolean {
    return !!user.userId;
  }

  canCreateVariants(user: UserContext): boolean {
    return !!user.userId;
  }
}
