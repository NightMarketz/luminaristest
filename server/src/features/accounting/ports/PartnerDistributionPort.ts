import type { Prisma } from 'generated/prisma';

/**
 * Porta do CENTRO para saber se o sócio já recebeu da empresa (BE-INCR-PAIS-NA-BORDA-F5 P5). O cadastro de sócios é
 * universal; as formas de distribuir (lucro e dividendo, juros sobre capital próprio) são do país. O BR implementa em
 * `paises/br/adapters/PartnerDistributionBr`.
 */
export interface PartnerDistributionPort {
  /** Em qualquer status; linha soft-deletada não conta. Lê na `tx` de quem remove o sócio. */
  hasDistribution(ownerUserId: string, partnerId: string, tx: Prisma.TransactionClient): Promise<boolean>;
}
