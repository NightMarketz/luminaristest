/**
 * API pública de `dynamicTables` — conferência dos dados de uma proposta de linha contra o schema da tabela
 * (ADR-MODULE-BOUNDARIES §10). Só reexporta por nome; a função mora em `services/proposalDataCheck`.
 */
export { proposalDataIssue } from '../services/proposalDataCheck';
