import type { AuditEventCatalog } from '../../../platform/public/audit.types';

/** Eventos da trilha emitidos pelos teammates. */
export const TEAMMATES_AUDIT_EVENTS: AuditEventCatalog = {
  // BE-INCR-TEAMMATES PR-2 (item 13) — trilha do módulo (escopo `teammatesAuditScope`, padrão do LegalParameterService).
  // Sem segredo: nem a chave de IA nem o `last4` entram; nem playbook. `allowedTools`/`toolOverrides` são JSON estável
  // de nomes de ferramenta (`mcp:<serverId>:<tool>` leva id, nunca URL nem token). `mcp_server.created/deleted` entram
  // com o emissor, no PR-10 (sem serviço de McpServer ainda — lacuna L-PR2-4).
  'llm_credential.created': { keys: ['credentialId', 'provider', 'monthlyTokenBudget'] },
  'llm_credential.deleted': { keys: ['credentialId', 'provider'] },
  'teammate.alcada_changed': { keys: ['teammateId', 'allowedTools', 'toolOverrides', 'previousAllowedTools', 'previousToolOverrides'] },
};
