/**
 * Porta pública da feature `accounting` para o contrato da política tributária da venda (`SaleTaxPolicyPort`), que a guarda
 * fiscal (`sales/services/SaleFiscalGuardService`) recebe pronta do `lib/factory.ts`.
 * Regra `M1` (ADR-MODULE-BOUNDARIES §10). Só reexporta por nome; o contrato mora em `ports/SaleTaxPolicyPort`.
 */
export type { SaleTaxPolicyPort } from '../ports/SaleTaxPolicyPort';
