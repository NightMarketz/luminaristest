/**
 * Porta pública da feature `platform` para a trilha de auditoria (ADR-PAIS-NA-BORDA §5, fatia F2, item 10): o serviço, os
 * contratos de entrada e saída dele, as portas que quem o monta implementa e a soma dos catálogos de eventos. O repositório não sai
 * por aqui (`M3`); os tipos do catálogo, que todo domínio usa, saem por `audit.types.ts`.
 */
export { AuditService } from '../services/AuditService';
export { composeAuditCatalog } from '../domain/audit/composeAuditCatalog';
export type { AuditEventInput, VerifyFailureReason, VerifyResult } from '../services/AuditService';
export type { AuditReadGuard, AuditTrailReader, AuditUnitOfWork, PersonNamesReader } from '../ports/AuditPorts';
