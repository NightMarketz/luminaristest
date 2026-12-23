/** A linha de `units` do dono (o mesmo guarda do I6). Quem implementa é o repositório de tabelas; a Factory liga. */
export interface TenantUnitsPort {
  findUnitRowState(ownerUserId: string, unitId: string): Promise<'live' | 'deleted' | null>;
}
