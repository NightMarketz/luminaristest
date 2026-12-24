/**
 * Porta pública da feature `platform` para a trilha de auditoria (ADR-PAIS-NA-BORDA §5, fatia F2, item 10): o serviço, os
 * contratos de entrada e saída dele e as portas que quem o monta implementa. O repositório não sai por aqui (`M3`).
 */
export { AuditService } from '../services/AuditService';
export type { AuditEventInput, VerifyFailureReason, VerifyResult } from '../services/AuditService';
export type { AuditReadGuard, AuditTrailReader, AuditUnitOfWork, PersonNamesReader } from '../ports/AuditPorts';
