import type { AuditEventCatalog, AuditEventSpec } from '../../models/AuditEventCatalog';

/** O catálogo de um domínio e o nome dele, que é o que o erro de repetição mostra. */
export interface AuditCatalogPart {
  owner: string;
  events: AuditEventCatalog;
}

/** Dois catálogos declararam o mesmo evento: erro de programação, lançado na subida do servidor. */
export class DuplicateAuditEventError extends Error {
  readonly code = 'DUPLICATE_AUDIT_EVENT';

  constructor(
    readonly eventType: string,
    readonly owners: readonly [string, string],
  ) {
    super(`DUPLICATE_AUDIT_EVENT: o evento '${eventType}' está em dois catálogos de auditoria (${owners[0]}, ${owners[1]}).`);
    this.name = 'DuplicateAuditEventError';
  }
}

/**
 * Soma os catálogos dos domínios no que o `AuditService` usa (ADR-PAIS-NA-BORDA §5, fatia F2, item 14). Evento repetido lança
 * com o nome dos dois donos: se o último vencesse calado, a trilha gravaria as chaves erradas, e ela é append-only.
 */
export function composeAuditCatalog(parts: readonly AuditCatalogPart[]): AuditEventCatalog {
  const byEvent = new Map<string, { owner: string; spec: AuditEventSpec }>();
  for (const { owner, events } of parts) {
    for (const [eventType, spec] of Object.entries(events)) {
      const first = byEvent.get(eventType);
      if (first) throw new DuplicateAuditEventError(eventType, [first.owner, owner]);
      byEvent.set(eventType, { owner, spec });
    }
  }
  return Object.fromEntries([...byEvent].map(([eventType, { spec }]) => [eventType, spec]));
}
