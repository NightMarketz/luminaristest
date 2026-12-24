import type { AuditEventCatalog } from '../../../platform/public/audit.types';

/** Eventos da trilha emitidos pelos kits de setor. */
export const SECTOR_KITS_AUDIT_EVENTS: AuditEventCatalog = {
  // BE-INCR-KIT-SETOR PR-2 (item 15) — instalação do kit de setor, emitida por `KitInstallService`
  // (features/sectorKits, via `IKitAuditPort` em `lib/factory.ts`). Só chave do kit, versão, unidade e passo —
  // sem PII. A trilha `binding.*` do passo de compile continua à parte.
  'kit.installed':             { keys: ['kitKey', 'kitVersion', 'unitId'] },
  'kit.install_failed':        { keys: ['kitKey', 'kitVersion', 'step'] },
  // BE-INCR-KIT-SETOR PR-3 (item 24) — ajuste papel→conta. Papel + ids de conta; o `motivo` (texto livre, risco de
  // PII) fica só na linha `role_account_overrides`, nunca aqui. O desfazer de um ajuste reprovado (emenda E-11.1)
  // usa os mesmos dois eventos.
  'kit.role_override_set':     { keys: ['role', 'accountId', 'previousAccountId'] },
  'kit.role_override_removed': { keys: ['role'] },
  // BE-INCR-KIT-SETOR PR-4 (item 39) — atualização do kit: só versões e contagens; pendência decidida = id, item e
  // motivo do conflito (código fechado). O `motivo` texto livre da decisão fica só na linha `kit_upgrade_pendings`.
  // Aqui `reason` é o CÓDIGO fechado do conflito (ConflictReason), não texto digitado. Está em `freeText` mesmo assim, como no
  // `reconciliation.unmatched`, porque a guarda casa pelo nome da chave e mascarar um código não muda nada.
  'kit.upgrade_applied':          { keys: ['fromVersion', 'toVersion', 'additive', 'forward', 'conflicts'] },
  'kit.upgrade_pending_accepted': { keys: ['pendingId', 'itemKey', 'reason'], freeText: ['reason'] },
  'kit.upgrade_pending_rejected': { keys: ['pendingId', 'itemKey', 'reason'], freeText: ['reason'] },
};
