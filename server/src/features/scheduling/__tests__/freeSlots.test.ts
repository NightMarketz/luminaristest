import fc from 'fast-check';
import { freeSlots, isCovered, mergeIntervals, resolveAvailability, type Interval } from '../models/availability';
import type { ExceptionRow, ScheduleWithShifts } from '../models/rows';

/** BE-INCR-ESCALA-BASE item 6 — horário livre. */
const M = 60_000;
const t = (h: number, m = 0) => Date.parse('2026-12-01T00:00:00Z') + (h * 60 + m) * M;

describe('freeSlots (item 6)', () => {
  it('passo 15, duração 45, ocupado no meio do turno', () => {
    const busy = [{ start: t(12), end: t(13) }];
    const slots = freeSlots([{ start: t(9), end: t(14) }], busy, 45, 15);
    const starts = slots.map((s) => new Date(s.start).toISOString().slice(11, 16));
    // 09:00..11:15 (fim 12:00 não toca o ocupado) e 13:00..13:15 (fim 14:00).
    expect(starts).toEqual(['09:00', '09:15', '09:30', '09:45', '10:00', '10:15', '10:30', '10:45', '11:00', '11:15', '13:00', '13:15']);
  });

  it('conta do início da faixa, também fora da hora redonda', () => {
    const slots = freeSlots([{ start: t(9, 10), end: t(10, 30) }], [], 30, 15);
    expect(slots.map((s) => new Date(s.start).toISOString().slice(11, 16))).toEqual(['09:10', '09:25', '09:40', '09:55']);
  });

  describe('conta do início real do turno, também quando a faixa foi cortada', () => {
    // Turno 09:10–12:10 em UTC.
    const shift: ScheduleWithShifts = {
      schedule: { id: 's1', employeeId: 'e1', unitId: 'u1', cycleLengthDays: 1, cycleAnchorDate: '2024-01-01', validFrom: '2024-01-01', origin: 'DECLARED' },
      shifts: [{ id: 'sh1', scheduleId: 's1', dayOfCycle: 1, startMinute: 550, durationMinutes: 180 }],
    };
    const exc = (kind: ExceptionRow['kind'], start: number, end: number): ExceptionRow => ({
      id: `${kind}${start}`, unitId: 'u1', kind, origin: 'USER', startAt: new Date(start).toISOString(), endAt: new Date(end).toISOString(),
    });
    const starts = (exceptions: ExceptionRow[], range: Interval, dur: number, step: number) =>
      freeSlots(resolveAvailability({ schedules: [shift], exceptions, timeZone: 'UTC', range }), [], dur, step).map((s) => {
        expect(Object.keys(s)).toEqual(['start', 'end']);
        return new Date(s.start).toISOString().slice(11, 16);
      });
    const day = { start: t(0), end: t(24) };

    it('depois de um BLOCK no meio do turno', () => {
      expect(starts([exc('BLOCK', t(10), t(10, 20))], day, 30, 15)).toEqual(['09:10', '09:25', '10:25', '10:40', '10:55', '11:10', '11:25', '11:40']);
    });

    it('intervalo de busca que começa no meio do turno', () => {
      expect(starts([], { start: t(10, 7), end: t(24) }, 60, 15)).toEqual(['10:10', '10:25', '10:40', '10:55', '11:10']);
    });

    it('EXTRA conta do seu próprio início, inclusive cortada pela busca', () => {
      expect(starts([exc('EXTRA', t(14, 5), t(15, 5))], { start: t(14, 10), end: t(24) }, 30, 15)).toEqual(['14:20', '14:35']);
    });
  });

  it.each([
    ['São Paulo 10:00–11:30, duração 90, passo 45', t(13), t(14, 30), 90, 45],
    ['São Paulo 09:00–10:00, duração 60, passo 50', t(12), t(13), 60, 50],
  ])('serviço que ocupa o turno inteiro cabe nele: %s', (_nome, start, end, dur, step) => {
    expect(freeSlots([{ start, end }], [], dur, step)).toEqual([{ start, end }]);
  });

  it('propriedade: todo slot passa no isCovered e não toca em busy', () => {
    const arb = fc.array(fc.record({ a: fc.integer({ min: 0, max: 96 }), len: fc.integer({ min: 1, max: 24 }) }), { maxLength: 6 });
    fc.assert(
      fc.property(arb, arb, fc.integer({ min: 1, max: 12 }), fc.integer({ min: 1, max: 8 }), (av, bz, dur15, step15) => {
        const toI = (x: { a: number; len: number }) => ({ start: t(0) + x.a * 15 * M, end: t(0) + (x.a + x.len) * 15 * M });
        const available = mergeIntervals(av.map(toI));
        const busy = bz.map(toI);
        for (const s of freeSlots(available, busy, dur15 * 15, step15 * 5)) {
          expect(isCovered(available, s)).toBe(true);
          expect(busy.some((b) => s.start < b.end && b.start < s.end)).toBe(false);
          const faixa = available.find((a) => isCovered([a], s))!;
          expect((s.start - faixa.start) % (step15 * 5 * M)).toBe(0);
        }
      }),
    );
  });
});
