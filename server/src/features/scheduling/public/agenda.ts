/**
 * API pública de `scheduling` — o que os plugins do motor DynamicTable usam para validar escala, exceção e
 * compromisso (ADR-MODULE-BOUNDARIES §10, F-MBE-3 a). Só reexporta por nome; a definição mora em `models/` e `dtos/`.
 */
export { freeSlots, isCovered, localDay, localMinuteToInstant, resolveAvailability, targetAvailabilityOf } from '../models/availability';
export type { Interval, ScheduleTarget } from '../models/availability';
export { addDays } from '../models/cycle';
export { schedulingError } from '../models/errors';
export {
  normalizeExceptionData,
  normalizeScheduleData,
  normalizeShiftData,
  toExceptionRow,
  toScheduleRow,
  toShiftRow,
  validExceptionRows,
  validScheduleRows,
  validShiftRows,
} from '../models/rows';
export type { ExceptionRow, RawRow, ScheduleRow, ScheduleWithShifts, ShiftRow } from '../models/rows';
export { assertNoOverlappingShifts } from '../models/scheduleOverlap';
export type { ScheduleInZone } from '../models/scheduleOverlap';
export { isSupportedTimeZone, resolveTimeZone } from '../models/timeZone';
export { scheduleExceptionSchema, scheduleSchema, scheduleShiftSchema } from '../dtos/rows';
