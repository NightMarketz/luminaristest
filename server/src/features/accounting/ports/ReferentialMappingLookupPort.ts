import type { AccountingScope } from '../../platform/public/accountingScope.types';

/**
 * Porta do CENTRO para conferir se o mapeamento referencial apontado por um achado da revisão existe
 * (BE-INCR-PAIS-NA-BORDA-F5 P5). O plano referencial é da autoridade fiscal do país; o BR implementa em
 * `paises/br/adapters/ReferentialMappingLookupBr`.
 */
export interface ReferentialMappingLookupPort {
  exists(scope: AccountingScope, mappingId: string): Promise<boolean>;
}
