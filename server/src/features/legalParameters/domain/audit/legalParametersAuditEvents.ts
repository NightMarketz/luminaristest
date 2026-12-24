import type { AuditEventCatalog } from '../../../platform/public/audit.types';

/** Eventos da trilha emitidos pelos parâmetros legais. */
export const LEGAL_PARAMETERS_AUDIT_EVENTS: AuditEventCatalog = {
  // BE-INCR-LEGAL-PARAMS PR-1 (item 8; emenda §9 L-5: corrente da plataforma) — coeficiente de lei, sem PII.
  'legal_parameter.proposed': { keys: ['legalParameterId', 'tabela', 'chave', 'discriminador', 'valorInt', 'valorTexto', 'vigenteDesde', 'vigenteAte', 'supersedesId'] },
  'legal_parameter.published': { keys: ['legalParameterId', 'tabela', 'chave', 'discriminador', 'vigenteDesde', 'vigenteAte', 'supersedesId'] },
  'legal_parameter.revoked': { keys: ['legalParameterId', 'tabela', 'chave', 'discriminador'] },
};
