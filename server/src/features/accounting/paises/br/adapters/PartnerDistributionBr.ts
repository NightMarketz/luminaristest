import type { Prisma } from 'generated/prisma';
import type { PartnerDistributionPort } from '../../../ports/PartnerDistributionPort';
import type { IInterestOnEquityRepository } from '../../../repositories/IInterestOnEquityRepository';
import type { IProfitDistributionRepository } from '../../../repositories/IProfitDistributionRepository';

/** BE-INCR-PAIS-NA-BORDA-F5 P5: no BR o sócio recebe por lucro ou dividendo e por JCP. */
export class PartnerDistributionBr implements PartnerDistributionPort {
  constructor(
    private readonly distribuicoes: Pick<IProfitDistributionRepository, 'existsDoSocio'>,
    private readonly jcp: Pick<IInterestOnEquityRepository, 'existsAlocacaoDoSocio'>,
  ) {}

  async hasDistribution(ownerUserId: string, partnerId: string, tx: Prisma.TransactionClient): Promise<boolean> {
    return (await this.distribuicoes.existsDoSocio(ownerUserId, partnerId, tx)) || (await this.jcp.existsAlocacaoDoSocio(ownerUserId, partnerId, tx));
  }
}
