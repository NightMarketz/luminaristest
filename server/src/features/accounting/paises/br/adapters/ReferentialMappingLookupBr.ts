import type { AccountingScope } from '../../../../platform/public/accountingScope.types';
import type { ReferentialMappingLookupPort } from '../../../ports/ReferentialMappingLookupPort';
import type { IReferentialMappingRepository } from '../../../repositories/IReferentialMappingRepository';

/** BE-INCR-PAIS-NA-BORDA-F5 P5: o mapeamento para o plano referencial da RFB (ECD/ECF). */
export class ReferentialMappingLookupBr implements ReferentialMappingLookupPort {
  constructor(private readonly mappings: Pick<IReferentialMappingRepository, 'findById'>) {}

  async exists(scope: AccountingScope, mappingId: string): Promise<boolean> {
    return (await this.mappings.findById(scope, mappingId)) !== null;
  }
}
