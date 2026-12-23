/**
 * Chaves da feature (BRIEF I10 e F-UT-11 a). Lidas a cada chamada, para o teste e a operação valerem sem reiniciar.
 * Desligada por padrão: sem ela não nasce funcionário novo.
 */
export const tenantMembersEnabled = (): boolean => process.env.TENANT_MEMBERS_ENABLED === 'true';

/** Teto: membros ativos + convites pendentes não vencidos. */
export function tenantMaxMembers(): number {
  const n = Number(process.env.TENANT_MAX_MEMBERS);
  return Number.isInteger(n) && n >= 0 ? n : 50;
}
