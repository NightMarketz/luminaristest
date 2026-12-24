import type { AuditEventCatalog } from '../../../platform/public/audit.types';

/** Eventos da trilha emitidos pela conta do usuário. */
export const USERS_AUDIT_EVENTS: AuditEventCatalog = {
  // BE-INCR-SEGUNDO-FATOR-LOGIN PR-1b (item 3c) — telefone de recuperação, no escopo da conta (`unitId`
  // 'conta-seguranca'). Só o id: o número é dado pessoal e nunca entra na trilha.
  'recovery_phone.set': { keys: ['userId'] },
  'recovery_phone.changed': { keys: ['userId'] },
};
