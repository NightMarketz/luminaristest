/**
 * Double-counting guard, direction 2 (BE-INCR-ESTOQUE-COM-VALOR EV-16; ADR-INCR-INVENTORY-AJUSTE D4). Pure arithmetic: which entries
 * are missing so that the stock the imported opening balance brought (`I`) and the stock the adjustments already brought are the same
 * money only once.
 *
 *   coverage of an adjustment = `coveredCents` + its live overlaps − its live uncovereds: the part of its value `I` accounts for
 *   C = Σ coverage. C > I: some adjustment counts on a balance that is no longer there. C < I: the same stock was counted twice
 */
import { OPENING_BALANCE_IMPORT_SOURCE_TYPE } from '../models/DataExchange.model';
import { INVENTORY_OPENING_OVERLAP_SOURCE_TYPE, INVENTORY_OPENING_UNCOVERED_SOURCE_TYPE } from '../models/Inventory.model';

export interface CoveringAdjustment {
  id: string;
  /** Under way (`APPLYING`, `REVERSING`) it still holds its coverage, but only an applied one is adjusted. */
  applied: boolean;
  /** YYYY-MM-DD */
  occurredOn: string;
  valueCents: number;
  coveredCents: number;
}

/** What an entry did to the stock account; reversed ones come too, with `live` false and the day of the reversal. */
export interface StockAccountEntry {
  id: string;
  sourceType: string;
  sourceId: string;
  /** YYYY-MM-DD */
  date: string;
  /** Debit minus credit. */
  netCents: number;
  live: boolean;
  reversedOn: string | null;
}

export type OpeningGuardSourceType = typeof INVENTORY_OPENING_OVERLAP_SOURCE_TYPE | typeof INVENTORY_OPENING_UNCOVERED_SOURCE_TYPE;
export type CoverageStep =
  | { action: 'post'; adjustmentId: string; sourceType: OpeningGuardSourceType; sourceId: string; cents: number; date: string }
  | { action: 'reverse'; adjustmentId: string; entryId: string; date: string };

export const OPENING_GUARD_SOURCE_TYPES = [INVENTORY_OPENING_OVERLAP_SOURCE_TYPE, INVENTORY_OPENING_UNCOVERED_SOURCE_TYPE] as const;

const sum = (values: Iterable<number>) => [...values].reduce((total, v) => total + v, 0);
/** YYYY-MM-DD sorts as text. */
export const later = (a: string, b: string | null | undefined) => (b && b > a ? b : a);
const latest = (days: Array<string | null>) => days.reduce<string | null>((max, d) => (max && (!d || max > d) ? max : d), null);
const adjustmentIdOf = ({ sourceId }: StockAccountEntry) => sourceId.slice(0, sourceId.lastIndexOf(':'));

/** The live guard entries of an adjustment in the order that undoes them with its coverage always between 0 and its value. */
export function guardEntriesToUndo(entries: StockAccountEntry[], adjustmentId: string): StockAccountEntry[] {
  const own = entries.filter((e) => e.live && adjustmentIdOf(e) === adjustmentId).reverse();
  return OPENING_GUARD_SOURCE_TYPES.flatMap((type) => own.filter((e) => e.sourceType === type));
}

/** `adjustments` and `entries` come oldest first. Every step of the list holds on its own: one that cannot run keeps its share reserved. */
export function planOpeningCoverage(adjustments: CoveringAdjustment[], entries: StockAccountEntry[]): CoverageStep[] {
  const balance = entries.filter((e) => e.sourceType === OPENING_BALANCE_IMPORT_SOURCE_TYPE && e.netCents !== 0);
  const imported = Math.max(0, sum(balance.filter((e) => e.live).map((e) => e.netCents)));
  const guards = entries.filter((e) => e.sourceType !== OPENING_BALANCE_IMPORT_SOURCE_TYPE);
  // A guard entry moves the stock account and the coverage by the same cents, in opposite directions.
  const coverage = new Map(adjustments.map((a) => [a.id, a.coveredCents - sum(guards.filter((e) => e.live && adjustmentIdOf(e) === a.id).map((e) => e.netCents))]));
  const covered = sum(coverage.values());
  const oldestFirst = adjustments.filter((a) => a.applied);
  const newestFirst = [...oldestFirst].reverse();
  const balanceDay = latest(balance.filter((e) => e.live).map((e) => e.date));
  /** The number counts the reversed ones too: their `sourceId` stays taken. */
  const post = ({ id, occurredOn }: CoveringAdjustment, sourceType: OpeningGuardSourceType, cents: number, day: string | null): CoverageStep => {
    const used = guards.filter((e) => e.sourceType === sourceType && adjustmentIdOf(e) === id).map((e) => Number(e.sourceId.slice(id.length + 1)));
    return { action: 'post', adjustmentId: id, sourceType, sourceId: `${id}:${Math.max(0, ...used) + 1}`, cents, date: later(occurredOn, day) };
  };

  const steps: CoverageStep[] = [];
  if (covered < imported) {
    let missing = imported - covered;
    for (const a of oldestFirst) {
      const cents = Math.min(a.valueCents - coverage.get(a.id)!, missing);
      if (cents <= 0) continue;
      steps.push(post(a, INVENTORY_OPENING_OVERLAP_SOURCE_TYPE, cents, balanceDay));
      missing -= cents;
    }
    return steps;
  }

  let excess = covered - imported;
  const goneDay = latest(balance.map((e) => e.reversedOn)) ?? balanceDay;
  const applied = new Set(oldestFirst.map((a) => a.id));
  for (const e of guards.filter((g) => g.live && g.sourceType === INVENTORY_OPENING_OVERLAP_SOURCE_TYPE && applied.has(adjustmentIdOf(g))).reverse()) {
    if (excess <= 0) break;
    const id = adjustmentIdOf(e);
    steps.push({ action: 'reverse', adjustmentId: id, entryId: e.id, date: later(e.date, goneDay) });
    coverage.set(id, coverage.get(id)! + e.netCents);
    excess += e.netCents;
  }
  for (const a of newestFirst) {
    const cents = Math.min(coverage.get(a.id)!, excess);
    if (cents <= 0) continue;
    steps.push(post(a, INVENTORY_OPENING_UNCOVERED_SOURCE_TYPE, cents, goneDay));
    excess -= cents;
  }
  return steps;
}
