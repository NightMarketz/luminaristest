import type { AccountingScope } from '../../platform/public/accountingScope.types';
import { resolveAccountingScopeInternal } from '../../platform/public/resolveAccountingScopeInternal';

/**
 * Item 13 — corrente da trilha do módulo, no padrão do `PLATFORM_AUDIT_SCOPE` do `LegalParameterService` (insumo
 * ausente §5 conferido): mesma tabela e mesmo hash encadeado, num `unitId` fixo do módulo. Aqui o dono é o tenant
 * (`ownerUserId` = `userId`), porque teammate e credencial são do tenant, não da plataforma.
 *
 * Mora em `services/` e não no model (PAIS-NA-BORDA F2 item 18): a porta do escopo é executável e a `L6` não a
 * libera para `models/`.
 */
export function teammatesAuditScope(userId: string): AccountingScope {
  return resolveAccountingScopeInternal({ userId }, 'teammates');
}
