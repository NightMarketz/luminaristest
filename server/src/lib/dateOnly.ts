/**
 * Datas-calendário puras (YYYY-MM-DD): validação e contagem de dias. Mora em `lib/` porque accounting e
 * scheduling usam as mesmas funções (ADR-MODULE-BOUNDARIES: `public/*.types.ts` não leva função).
 */

export const DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** True iff `s` is a real calendar date in strict YYYY-MM-DD form. */
export function isValidDateOnly(s: string): boolean {
  if (!DATE_ONLY_RE.test(s)) return false;
  const d = new Date(`${s}T00:00:00.000Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** Dia-calendário UTC de uma data-only `YYYY-MM-DD` (já validada), por componente — nunca via fuso local. */
export function dayNumberFromDateOnly(dateOnly: string): number {
  const [y, m, d] = dateOnly.split('-').map((n) => parseInt(n, 10));
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}

/**
 * Inverso de `dayNumberFromDateOnly`: formata um dia-calendário UTC de volta para `YYYY-MM-DD`,
 * por componente. Usado por CashForecastReportService para rotular cada linha diária da janela
 * `[asOf, asOf+horizonte]` sem reconverter via fuso local.
 */
export function dateOnlyFromDayNumber(dayNumber: number): string {
  const d = new Date(dayNumber * 86_400_000);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
