/**
 * Porta pública da feature `platform` para os tipos do catálogo de eventos da trilha (ADR-PAIS-NA-BORDA §5, fatia F2, item 13).
 * O serviço da trilha e as portas dele ficam em `audit.ts`.
 */
export type { AuditEventCatalog, AuditEventSpec } from '../models/AuditEventCatalog';
