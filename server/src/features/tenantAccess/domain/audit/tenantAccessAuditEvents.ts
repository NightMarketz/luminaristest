import type { AuditEventCatalog } from '../../../platform/public/audit.types';

/** Eventos da trilha emitidos pelo acesso de funcionários. */
export const TENANT_ACCESS_AUDIT_EVENTS: AuditEventCatalog = {
  // USUARIOS-DO-TENANT UT-2 (item 15; `unitId='*'`). Só ids, `key`, capacidades e contagens: nunca nome, e-mail,
  // usuário nem o motivo do desligamento (texto livre, fica no vínculo).
  'tenant.role.upserted': { keys: ['key', 'capabilities', 'tableGrantCount', 'version'] },
  'tenant.role.deleted': { keys: ['key'] },
  'tenant.invite.created': { keys: ['roleIds', 'unitCount'] },
  'tenant.invite.canceled': { keys: [] },
  'tenant.member.joined': { keys: ['inviteId', 'roleIds'] },
  'tenant.member.updated': { keys: ['roleIds', 'unitCount', 'version'] },
  'tenant.member.revoked': { keys: ['memberUserId'] },
};
