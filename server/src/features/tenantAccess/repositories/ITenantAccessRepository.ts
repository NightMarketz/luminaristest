import type { TenantAccess } from '../domain/access';

/** O vínculo de um usuário como funcionário de um tenant, já com o acesso calculado. */
export interface MemberAccessRecord {
  membershipId: string;
  tenantUserId: string;
  status: 'ACTIVE' | 'REVOKED';
  /** Só `ACTIVE` carrega papéis; `REVOKED` volta sem capacidade nem tabela, para nunca conceder. */
  access: TenantAccess;
}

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
