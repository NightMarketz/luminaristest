import type { UserContext } from '../../../lib/authUtils';

/** Autorização do cadastro de produto fora do CRUD de linhas (BE-INCR-CADASTRO-PRODUTO). */
export interface IProductCatalogPolicy {
  /** Pode procurar produto por código no próprio catálogo. */
  canLookup(user: UserContext): boolean;
  /** Pode gerar variações no próprio catálogo. A linha em si ainda passa pela política do motor. */
  canCreateVariants(user: UserContext): boolean;
}
