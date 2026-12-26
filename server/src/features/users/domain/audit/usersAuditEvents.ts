import type { AuditEventCatalog } from '../../../platform/public/audit.types';

/** Eventos da trilha emitidos pela conta do usuário. */
export const USERS_AUDIT_EVENTS: AuditEventCatalog = {
  // BE-INCR-SEGUNDO-FATOR-LOGIN PR-1b (item 3c) — telefone de recuperação, no escopo da conta (`unitId`
  // 'conta-seguranca'). Só o id: o número é dado pessoal e nunca entra na trilha.
  'recovery_phone.set': { keys: ['userId'] },
  'recovery_phone.changed': { keys: ['userId'] },
  // PR-2 (item 13) — ciclo de vida do segundo fator, no mesmo escopo. Nunca segredo, código nem frase.
  'second_factor.enabled': { keys: ['userId'] },
  'second_factor.disabled': { keys: ['userId'] },
  'second_factor.recovery_phrase_changed': { keys: ['userId'] },
  'second_factor.recovery_phrase_used': { keys: ['userId'] },
  'second_factor.reset': { keys: ['userId', 'via'] },
};
