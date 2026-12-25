/**
 * Porta pública da feature `platform` para datas (`models/dates`), primitiva de todos os módulos
 * (ADR-PAIS-NA-BORDA §5, fatia F2; F-PBF2-1 a). Só reexporta por nome; a função mora em `models/dates`.
 */
export {
  DATE_ONLY_RE,
  isValidDateOnly,
  dayNumberFromDateOnly,
  dateOnlyFromDayNumber,
  isValidCompetencia,
  calendarDayAsWritten,
  saleDayAsWritten,
  scopeDay,
  scopeToday,
  toUtcDayNumber,
  fiscalYearOf,
  monthBounds,
} from '../models/dates';
