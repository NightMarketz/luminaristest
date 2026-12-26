import type { AuditEventCatalog } from '../../../platform/public/audit.types';

/** Eventos da trilha emitidos pela integração (cadastro de produto e importação por planilha). */
export const INTEGRATION_AUDIT_EVENTS: AuditEventCatalog = {
  // BE-INCR-CADASTRO-PRODUTO CP-25: só contagens (nome, cor e tamanho são texto livre, ficam fora); o alvo é o produto de origem
  'product_catalog.variants_created': { keys: ['created', 'skipped'] },
  // Importação de cadastro (cliente, produto, serviço): só tipo, contagens e hash — nunca nome, CPF, e-mail ou telefone.
  'cadastro_import.uploaded': { keys: ['jobId', 'kind', 'sha256', 'totalRows', 'validRows', 'invalidRows'] },
  'cadastro_import.committed': { keys: ['jobId', 'kind', 'sha256', 'committedRows', 'failedRows', 'remaining'] },
  'cadastro_import.undone': { keys: ['jobId', 'kind', 'sha256', 'undoneRows', 'keptRows', 'remaining'] },
};
