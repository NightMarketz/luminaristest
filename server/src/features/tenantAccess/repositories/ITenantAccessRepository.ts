import type { MemberAccessRecord } from '../domain/memberAccess';

export type { MemberAccessRecord };

/**
 * Leitura do acesso por papel (BRIEF §4.UT-1). Só este repositório lê `TenantMembership` (I-efeito ao lado);
 * a escrita é dos serviços da UT-2. Zero regra de negócio: a união dos papéis é da pura `mergeAccess`.
 */
export interface ITenantAccessRepository {
  /**
   * Acesso do usuário como funcionário, por `memberUserId`. `null` = não tem vínculo = é dono do próprio tenant (I3).
   * Papel apagado e papel de outro tenant não entram.
   */
  findByMemberUserId(memberUserId: string): Promise<MemberAccessRecord | null>;
}
