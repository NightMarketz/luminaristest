/**
 * API pública de `legalParameters` — o contrato com que a borda de cada domínio e país declara o formato das suas
 * tabelas (`paises/<cc>/legalParameters/`). Regra `M1` (ADR-MODULE-BOUNDARIES §10): import de outra feature só por
 * `public/`. Arquivo `*.types.ts`: pela `M4` só reexporta de `models/` e `dtos/` desta feature.
 */
export type { LegalParameterFormatRegistration, LinhaParaFormato } from '../models/formatRegistry';
export { bp, jsonOk, semDisc, so } from '../models/formatHelpers';
