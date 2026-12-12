/**
 * BE-INCR-ESCALA-BASE itens 3–6 — disponibilidade resolvida (núcleo puro, sem Prisma, sem `paises/`).
 *
 * Intervalos em epoch ms, semiabertos `[start, end)`. Hora local da unidade → instante por `date-fns-tz`
 * (`fromZonedTime`); nenhum `getDay`/`getHours`/`new Date(y, m, d)`, que leriam o fuso do processo (F-ESC-13).
 */
import { formatInTimeZone, fromZonedTime } from 'date-fns-tz';
import { addDays, dayOfCycle } from './cycle';
import { UNAVAILABLE_EXCEPTION_KINDS } from '../dtos/rows';
import type { ExceptionRow, ScheduleRow, ScheduleWithShifts } from './rows';

export interface Interval {
  start: number;
  end: number;
  /** Início real do turno (ou da `EXTRA`), gravado só quando a faixa foi cortada e `start` deixou de ser ele. Sem turno: a meia-noite local da unidade. */
  anchor?: number;
  /** Começo de um dia local da grade (sem turno): `mergeIntervals` não o funde à faixa anterior, para não perder o `anchor` do dia. */
  gridDay?: true;
}

const MINUTE_MS = 60_000;

/** Dia local (`YYYY-MM-DD`) de um instante no fuso. */
export function localDay(instant: number, timeZone: string): string {
  return formatInTimeZone(instant, timeZone, 'yyyy-MM-dd');
}

/** Instante da hora de parede `day` + `minute` no fuso. */
export function localMinuteToInstant(day: string, minute: number, timeZone: string): number {
  const hh = String(Math.floor(minute / 60)).padStart(2, '0');
  const mm = String(minute % 60).padStart(2, '0');
  return fromZonedTime(`${day}T${hh}:${mm}:00`, timeZone).getTime();
}

/**
 * Alvo sem escala: `range` cortada em um intervalo por dia local, cada um com `anchor` na meia-noite local do próprio dia
 * (a do dia seguinte vem de `localMinuteToInstant`, não de +1440 min: dia de 23/25 h no horário de verão). O passo do
 * horário livre fica na grade local do dia, igual para qualquer `from`/`to` que o toque.
 */
export function localDayGrid(range: Interval, timeZone: string): Interval[] {
  if (range.end <= range.start) return [];
  const out: Interval[] = [];
  for (let day = localDay(range.start, timeZone), last = localDay(range.end - 1, timeZone); day <= last; day = addDays(day, 1)) {
    const midnight = localMinuteToInstant(day, 0, timeZone);
    const next = localMinuteToInstant(addDays(day, 1), 0, timeZone);
    const i = piece(Math.max(midnight, range.start), Math.min(next, range.end), midnight);
    out.push(out.length > 0 ? { ...i, gridDay: true as const } : i);
  }
  return out;
}

/** O padrão vale no dia local `day` (vigência inclusiva). */
export function isScheduleValidOn(s: ScheduleRow, day: string): boolean {
  return day >= s.validFrom && (s.validTo == null || day <= s.validTo);
}

const anchorOf = (i: Interval) => i.anchor ?? i.start;

/** Pedaço de uma faixa: guarda o início real só quando o corte o deslocou. */
function piece(start: number, end: number, anchor: number): Interval {
  return start === anchor ? { start, end } : { start, end, anchor };
}

function clip(i: Interval, range: Interval): Interval | null {
  const start = Math.max(i.start, range.start);
  const end = Math.min(i.end, range.end);
  return end > start ? piece(start, end, anchorOf(i)) : null;
}

function byStart(a: Interval, b: Interval): number {
  return a.start - b.start || anchorOf(a) - anchorOf(b) || a.end - b.end;
}

/**
 * Item 3 — os intervalos `[início, fim)` em instante UTC dos turnos vigentes que tocam `range`, cortados a ele. A
 * varredura começa **um dia local antes** do intervalo, para pegar o turno que começou ontem e passa da meia-noite.
 */
export function expandShifts(schedules: ScheduleWithShifts[], range: Interval, timeZone: string): Interval[] {
  if (range.end <= range.start) return [];
  const firstDay = addDays(localDay(range.start, timeZone), -1);
  const lastDay = localDay(range.end - 1, timeZone);
  const out: Interval[] = [];
  for (let day = firstDay; day <= lastDay; day = addDays(day, 1)) {
    for (const { schedule, shifts } of schedules) {
      if (!isScheduleValidOn(schedule, day)) continue;
      const k = dayOfCycle(day, schedule.cycleAnchorDate, schedule.cycleLengthDays);
      for (const sh of shifts) {
        if (sh.dayOfCycle !== k) continue;
        const start = localMinuteToInstant(day, sh.startMinute, timeZone);
        const c = clip({ start, end: start + sh.durationMinutes * MINUTE_MS }, range);
        if (c) out.push(c);
      }
    }
  }
  return out.sort(byStart);
}

/** União: ordena e funde os que se sobrepõem ou se tocam; vale o início real da primeira. Resultado ordenado e disjunto. */
export function mergeIntervals(xs: Interval[]): Interval[] {
  const sorted = xs.filter((i) => i.end > i.start).sort(byStart);
  const out: Interval[] = [];
  for (const i of sorted) {
    const last = out[out.length - 1];
    if (last && i.start <= last.end && !i.gridDay) last.end = Math.max(last.end, i.end);
    else out.push({ ...i });
  }
  return out;
}

/** `a − b`, os dois já fundidos (ordenados e disjuntos). */
export function subtractIntervals(a: Interval[], b: Interval[]): Interval[] {
  const out: Interval[] = [];
  for (const i of a) {
    let cursor = i.start;
    for (const cut of b) {
      if (cut.end <= cursor) continue;
      if (cut.start >= i.end) break;
      if (cut.start > cursor) out.push(piece(cursor, cut.start, anchorOf(i)));
      cursor = Math.max(cursor, cut.end);
      if (cursor >= i.end) break;
    }
    if (cursor < i.end) out.push(piece(cursor, i.end, anchorOf(i)));
  }
  return out;
}

export type ScheduleTarget = { employeeId: string } | { resourceId: string };

/**
 * Item 4 — quais exceções valem para um alvo numa unidade. A exceção **com alvo** vale para aquela pessoa ou recurso em
 * **qualquer** unidade (a pessoa afastada não atende em lugar nenhum). A exceção **sem alvo** vale para todos os alvos
 * daquela unidade.
 */
export function selectApplicableExceptions<E extends ExceptionRow>(exceptions: E[], target: ScheduleTarget, unitId: string | null): E[] {
  return exceptions.filter((e) => {
    if (e.employeeId || e.resourceId) {
      return 'employeeId' in target ? e.employeeId === target.employeeId : e.resourceId === target.resourceId;
    }
    return unitId != null && e.unitId === unitId;
  });
}

/**
 * Item 4 (F-ESC-6) — disponibilidade = união dos turnos − exceções de indisponibilidade (`DAY_OFF`, `BLOCK`, `ABSENCE`,
 * `HOLIDAY`) + exceções `EXTRA`, dentro de `range`. A `EXTRA` vence a indisponibilidade no mesmo trecho (o encaixe
 * planejado num feriado). As `exceptions` já são as que valem para o alvo (`selectApplicableExceptions`).
 */
export function resolveAvailability(i: {
  schedules: ScheduleWithShifts[];
  exceptions: ExceptionRow[];
  timeZone: string;
  range: Interval;
}): Interval[] {
  const base = mergeIntervals(expandShifts(i.schedules, i.range, i.timeZone));
  const toInterval = (e: ExceptionRow) => clip({ start: Date.parse(e.startAt), end: Date.parse(e.endAt) }, i.range);
  const unavailable = mergeIntervals(
    i.exceptions.filter((e) => (UNAVAILABLE_EXCEPTION_KINDS as readonly string[]).includes(e.kind)).map(toInterval).filter((x): x is Interval => x !== null),
  );
  const extras = i.exceptions.filter((e) => e.kind === 'EXTRA').map(toInterval).filter((x): x is Interval => x !== null);
  return mergeIntervals([...subtractIntervals(base, unavailable), ...extras]);
}

/**
 * Item 5 (F-ESC-5) — o agendamento cabe inteiro numa só faixa disponível (`available` fundido: faixas que se tocam já
 * viraram uma). Bordas inclusivas no semiaberto: começar no início do turno e terminar no fim dele cabe.
 */
export function isCovered(available: Interval[], appointment: Interval): boolean {
  if (appointment.end <= appointment.start) return false;
  return available.some((a) => a.start <= appointment.start && appointment.end <= a.end);
}

function overlaps(a: Interval, b: Interval): boolean {
  return a.start < b.end && b.start < a.end;
}

/**
 * Item 6 — inícios possíveis de `stepMinutes` em `stepMinutes`, contados do início real do turno (ou da `EXTRA`), também
 * quando um bloqueio ou o intervalo de busca cortou a faixa. A duração cabe inteira na faixa e não toca em `busy`.
 */
export function freeSlots(available: Interval[], busy: Interval[], durationMinutes: number, stepMinutes: number): Interval[] {
  const step = stepMinutes * MINUTE_MS;
  const dur = durationMinutes * MINUTE_MS;
  if (step <= 0 || dur <= 0) return [];
  const out: Interval[] = [];
  for (const a of mergeIntervals(available)) {
    const anchor = anchorOf(a);
    for (let s = anchor + Math.ceil((a.start - anchor) / step) * step; s + dur <= a.end; s += step) {
      const slot = { start: s, end: s + dur };
      if (!busy.some((b) => overlaps(slot, b))) out.push(slot);
    }
  }
  return out;
}

/**
 * Item 24 (F-ESC-19) — os padrões do alvo que valem na unidade: os daquela unidade e os sem unidade (migração de
 * funcionário sem unidade, item 22). Padrão só de outra unidade não vale aqui.
 */
export function schedulesForUnit<S extends { schedule: ScheduleRow }>(all: S[], unitId: string | null): S[] {
  return all.filter((s) => !s.schedule.unitId || s.schedule.unitId === unitId);
}

/**
 * Itens 24, 28 e 31 — a disponibilidade do alvo na unidade, dentro de `range`, no fuso da unidade (item 11). `null` = o
 * alvo não tem padrão vivo (F-ESC-15 a: sem restrição). O gate da agenda e a leitura chamam esta mesma função.
 */
export function targetAvailabilityOf(i: {
  schedules: ScheduleWithShifts[];
  exceptions: ExceptionRow[];
  unitId: string | null;
  timeZone: string;
  range: Interval;
}): Interval[] | null {
  if (i.schedules.length === 0) return null;
  return resolveAvailability({ schedules: schedulesForUnit(i.schedules, i.unitId), exceptions: i.exceptions, timeZone: i.timeZone, range: i.range });
}
