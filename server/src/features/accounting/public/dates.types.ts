/**
 * API pública de `accounting` — datas de calendário (`YYYY-MM-DD`) para model e DTO de outra feature
 * (ADR-MODULE-BOUNDARIES §10, F-MBE-3 a). Arquivo `*.types.ts`: pela `M4` só reexporta de `models/` desta feature.
 * São constante e funções puras; a definição mora em `models/dates`.
 */
export { DATE_ONLY_RE, isValidDateOnly, dayNumberFromDateOnly, dateOnlyFromDayNumber } from '../models/dates';
