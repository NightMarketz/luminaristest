/**
 * BE-INCR-ESCALA-BASE itens 31, 32 e 34 — AvailabilityService com repositório falso (a leitura real das linhas é provada
 * no teste de integração das rotas).
 */
import { AvailabilityService } from '../services/AvailabilityService';
import { SchedulingPolicy } from '../policies/SchedulingPolicy';
import type { ISchedulingRowRepository } from '../repositories/ISchedulingRowRepository';
import type { ScheduleInZone } from '../models/scheduleOverlap';
import type { UserContext } from '../../../lib/authUtils';
import { NotFoundError, ValidationError } from '../../../lib/errors';
import { AvailabilityQuerySchema, FreeSlotsQuerySchema } from '../dtos/availability';

const user = { userId: 'owner' } as UserContext;
const SP = 'America/Sao_Paulo';
// 2027-01-04 é segunda. Padrão semanal: segunda 09:00–12:00 locais (UTC−3).
const weekly = (id: string, target: Record<string, string>, unitId: string | null = 'u1'): ScheduleInZone => ({
  schedule: { id, ...target, unitId, cycleLengthDays: 7, cycleAnchorDate: '2024-01-01', validFrom: '2026-01-01' } as ScheduleInZone['schedule'],
  shifts: [{ id: `${id}-s`, scheduleId: id, dayOfCycle: 1, startMinute: 540, durationMinutes: 180 }],
  timeZone: SP,
});
const MON = (hhmm: string) => `2027-01-04T${hhmm}:00-03:00`;
const ms = (s: string) => Date.parse(s);

function fakeRepo(over: Partial<ISchedulingRowRepository> = {}): ISchedulingRowRepository {
  return {
    unitState: async () => 'live',
    isOwnRow: async () => true,
    unitTimeZone: async () => SP,
    targetSchedules: async () => [],
    applicableExceptions: async () => [],
    busy: async () => [],
    employeesOfUnit: async () => [],
    serviceDurationMinutes: async () => 60,
    ...over,
  };
}
const svc = (over: Partial<ISchedulingRowRepository> = {}) => new AvailabilityService(fakeRepo(over), new SchedulingPolicy());
const day = { unitId: 'u1', from: MON('00:00'), to: MON('23:59') };

describe('item 31 — availability', () => {
  it('alvo sem padrão vivo: a janela inteira, unrestricted (F-ESC-15 a)', async () => {
    const r = await svc().availability(user, { ...day, employeeId: 'e1' });
    expect(r).toEqual({ unrestricted: true, intervals: [{ startAt: new Date(ms(day.from)).toISOString(), endAt: new Date(ms(day.to)).toISOString() }] });
  });

  it('com padrão: os turnos no fuso da unidade, menos a folga', async () => {
    const r = await svc({
      targetSchedules: async () => [weekly('s1', { employeeId: 'e1' })],
      applicableExceptions: async () => [
        { id: 'x', employeeId: 'e1', unitId: 'u1', kind: 'DAY_OFF', origin: 'USER', startAt: MON('10:00'), endAt: MON('11:00') } as never,
      ],
    }).availability(user, { ...day, employeeId: 'e1' });
    expect(r.unrestricted).toBe(false);
    expect(r.intervals).toEqual([
      { startAt: '2027-01-04T12:00:00.000Z', endAt: '2027-01-04T13:00:00.000Z' },
      { startAt: '2027-01-04T14:00:00.000Z', endAt: '2027-01-04T15:00:00.000Z' },
    ]);
  });

  it('F-ESC-19: padrão só em outra unidade não vale aqui (a lista fica vazia, não unrestricted)', async () => {
    const r = await svc({ targetSchedules: async () => [weekly('s1', { employeeId: 'e1' }, 'u2')] }).availability(user, { ...day, employeeId: 'e1' });
    expect(r).toEqual({ unrestricted: false, intervals: [] });
  });

  it('janela acima de 31 dias → RANGE_TOO_LARGE', async () => {
    const e = await svc().availability(user, { unitId: 'u1', employeeId: 'e1', from: '2027-01-01T00:00:00Z', to: '2027-02-01T00:00:01Z' }).catch((x) => x);
    expect(e).toBeInstanceOf(ValidationError);
    expect(e.errorCode).toBe('RANGE_TOO_LARGE');
  });
});

describe('item 34 — leitura só do dono', () => {
  it('unidade de outro dono ou apagada → 404', async () => {
    await expect(svc({ unitState: async () => null }).availability(user, { ...day, employeeId: 'e1' })).rejects.toBeInstanceOf(NotFoundError);
    await expect(svc({ unitState: async () => 'deleted' }).availability(user, { ...day, employeeId: 'e1' })).rejects.toBeInstanceOf(NotFoundError);
  });
  it('profissional, recurso ou serviço que não é linha do dono → 404', async () => {
    for (const table of ['employees', 'resources', 'services']) {
      const s = svc({ isOwnRow: async (_o, t) => t !== table });
      await expect(s.freeSlots(user, { ...day, employeeId: 'e1', resourceId: 'r1', serviceId: 'sv', stepMinutes: 15 })).rejects.toBeInstanceOf(NotFoundError);
    }
  });
});

describe('item 32 — freeSlots', () => {
  it('duração do serviço; tira o ocupado; passo 60', async () => {
    const r = await svc({
      targetSchedules: async () => [weekly('s1', { employeeId: 'e1' })],
      busy: async () => [{ start: ms(MON('10:00')), end: ms(MON('11:00')) }],
    }).freeSlots(user, { ...day, employeeId: 'e1', serviceId: 'sv', stepMinutes: 60 });
    expect(r.slots.map((s) => s.startAt)).toEqual(['2027-01-04T12:00:00.000Z', '2027-01-04T14:00:00.000Z']);
    expect(r.slots[0]).toMatchObject({ employeeId: 'e1', resourceId: null, endAt: '2027-01-04T13:00:00.000Z' });
  });

  it('durationMinutes informado vence o do serviço; sem nenhum → 400', async () => {
    const s = svc({ targetSchedules: async () => [weekly('s1', { employeeId: 'e1' })], serviceDurationMinutes: async () => null });
    expect((await s.freeSlots(user, { ...day, employeeId: 'e1', durationMinutes: 180, stepMinutes: 60 })).slots).toHaveLength(1);
    await expect(s.freeSlots(user, { ...day, employeeId: 'e1', serviceId: 'sv', stepMinutes: 60 })).rejects.toBeInstanceOf(ValidationError);
  });

  it('sem profissional: um conjunto por profissional da unidade', async () => {
    const r = await svc({
      employeesOfUnit: async () => ['e1', 'e2'],
      targetSchedules: async (_o, t) => ('employeeId' in t && t.employeeId === 'e1' ? [weekly('s1', { employeeId: 'e1' })] : []),
    }).freeSlots(user, { unitId: 'u1', from: MON('09:00'), to: MON('10:00'), durationMinutes: 60, stepMinutes: 60 });
    expect(r.slots).toEqual([
      { employeeId: 'e1', resourceId: null, startAt: '2027-01-04T12:00:00.000Z', endAt: '2027-01-04T13:00:00.000Z' },
      // e2 sem padrão: sem restrição na janela pedida.
      { employeeId: 'e2', resourceId: null, startAt: '2027-01-04T12:00:00.000Z', endAt: '2027-01-04T13:00:00.000Z' },
    ]);
  });

  it('profissional e recurso: só onde os dois estão disponíveis e livres', async () => {
    const r = await svc({
      targetSchedules: async (_o, t) => ('employeeId' in t ? [weekly('s1', { employeeId: 'e1' })] : []),
      busy: async (_o, t) => ('resourceId' in t ? [{ start: ms(MON('09:00')), end: ms(MON('10:00')) }] : []),
    }).freeSlots(user, { ...day, employeeId: 'e1', resourceId: 'r1', durationMinutes: 60, stepMinutes: 60 });
    expect(r.slots.map((s) => [s.startAt, s.employeeId, s.resourceId])).toEqual([
      ['2027-01-04T13:00:00.000Z', 'e1', 'r1'],
      ['2027-01-04T14:00:00.000Z', 'e1', 'r1'],
    ]);
  });

  it('só recurso: os horários do recurso', async () => {
    const r = await svc({ targetSchedules: async () => [weekly('s1', { resourceId: 'r1' })] }).freeSlots(user, {
      ...day,
      resourceId: 'r1',
      durationMinutes: 180,
      stepMinutes: 60,
    });
    expect(r.slots).toEqual([{ employeeId: null, resourceId: 'r1', startAt: '2027-01-04T12:00:00.000Z', endAt: '2027-01-04T15:00:00.000Z' }]);
  });

  // Janela que começa fora da grade: 09:07–10:30, duração 30, passo 15.
  const offGrid = { unitId: 'u1', from: MON('09:07'), to: MON('10:30'), durationMinutes: 30, stepMinutes: 15 };
  const epochGrid = ['2027-01-04T12:15:00.000Z', '2027-01-04T12:30:00.000Z', '2027-01-04T12:45:00.000Z', '2027-01-04T13:00:00.000Z'];

  it('A1 — profissional sem padrão: grade de stepMinutes, não contada do from; availability não arredonda', async () => {
    const r = await svc().freeSlots(user, { ...offGrid, employeeId: 'e1' });
    expect(r.slots.map((s) => s.startAt)).toEqual(epochGrid);
    const a = await svc().availability(user, { unitId: 'u1', employeeId: 'e1', from: offGrid.from, to: offGrid.to });
    expect(a.intervals).toEqual([{ startAt: '2027-01-04T12:07:00.000Z', endAt: '2027-01-04T13:30:00.000Z' }]);
  });

  it('A1 — só recurso sem padrão: a mesma grade', async () => {
    const r = await svc().freeSlots(user, { ...offGrid, resourceId: 'r1' });
    expect(r.slots.map((s) => s.startAt)).toEqual(epochGrid);
  });

  it('A1 — profissional sem padrão com recurso com escala: conta do início real do turno do recurso (item 6)', async () => {
    const r1 = weekly('s1', { resourceId: 'r1' });
    r1.shifts[0] = { ...r1.shifts[0], startMinute: 550, durationMinutes: 60 }; // 09:10–10:10
    const r = await svc({ targetSchedules: async (_o, t) => ('resourceId' in t ? [r1] : []) }).freeSlots(user, {
      ...offGrid,
      employeeId: 'e1',
      resourceId: 'r1',
    });
    expect(r.slots.map((s) => s.startAt)).toEqual(['2027-01-04T12:10:00.000Z', '2027-01-04T12:25:00.000Z', '2027-01-04T12:40:00.000Z']);
  });
});

describe('L-e10a — sem padrão: a grade é a hora local da unidade, não a época em UTC', () => {
  const starts = async (tz: string, from: string, to: string, durationMinutes: number, stepMinutes: number) =>
    (await svc({ unitTimeZone: async () => tz }).freeSlots(user, { unitId: 'u1', employeeId: 'e1', from, to, durationMinutes, stepMinutes })).slots.map((s) => s.startAt);

  it('SP (−03:00), passo 120 (não divide 180): faixa 10:00–12:00 local tem 1 início, 10:00 local', async () => {
    expect(await starts(SP, MON('10:00'), MON('12:00'), 120, 120)).toEqual(['2027-01-04T13:00:00.000Z']);
  });

  it('SP, passo 40: inícios em 09:20 e 10:00 locais (grade da meia-noite local), não 12:00Z+40k', async () => {
    expect(await starts(SP, MON('09:00'), MON('11:00'), 40, 40)).toEqual(['2027-01-04T12:20:00.000Z', '2027-01-04T13:00:00.000Z']);
  });

  it('Asia/Kolkata (+05:30), passo 60: inícios em hora cheia local (04:30Z), não em hora cheia UTC', async () => {
    expect(await starts('Asia/Kolkata', '2027-01-04T10:00:00+05:30', '2027-01-04T12:00:00+05:30', 60, 60)).toEqual([
      '2027-01-04T04:30:00.000Z',
      '2027-01-04T05:30:00.000Z',
    ]);
  });

  it('passo 50 (não divide 1440): o mesmo dia local dá os mesmos inícios em janelas diferentes', async () => {
    const d = (s: string) => `2027-01-05T${s}:00-03:00`;
    const a = await starts(SP, d('09:00'), d('11:00'), 50, 50);
    const b = await starts(SP, MON('09:00'), d('11:00'), 50, 50);
    expect(a).toEqual(['2027-01-05T12:10:00.000Z', '2027-01-05T13:00:00.000Z']);
    expect(b.filter((x) => x >= '2027-01-05T12:00:00.000Z')).toEqual(a);
  });

  it('janela que cruza dois dias: cada dia na sua grade local; o início salta para a grade do dia seguinte', async () => {
    const r = await starts(SP, '2027-01-04T22:00:00-03:00', '2027-01-05T01:00:00-03:00', 50, 50);
    // 04/01 conta da meia-noite: 22:30 e 23:20 (a duração atravessa a virada); 05/01 recomeça às 00:00.
    expect(r).toEqual(['2027-01-05T01:30:00.000Z', '2027-01-05T02:20:00.000Z', '2027-01-05T03:00:00.000Z']);
  });

  it('nenhum horário livre é cortado na meia-noite: 22:00→02:00, 60 min, passo 30 tem 7 inícios (inclui 23:30)', async () => {
    const r = await starts(SP, '2027-01-04T22:00:00-03:00', '2027-01-05T02:00:00-03:00', 60, 30);
    expect(r).toEqual(['01:00', '01:30', '02:00', '02:30', '03:00', '03:30', '04:00'].map((h) => `2027-01-05T${h}:00.000Z`));
    // igual ao de quem tem um turno real 22:00–02:00
    const shift = weekly('s1', { employeeId: 'e1' });
    shift.shifts[0] = { ...shift.shifts[0], startMinute: 1320, durationMinutes: 240 };
    const real = await svc({ targetSchedules: async () => [shift] }).freeSlots(user, {
      unitId: 'u1', employeeId: 'e1', from: '2027-01-04T22:00:00-03:00', to: '2027-01-05T02:00:00-03:00', durationMinutes: 60, stepMinutes: 30,
    });
    expect(real.slots.map((x) => x.startAt)).toEqual(r);
  });

  it('duração de 1440 min numa janela de 48 h: 25 inícios (passo 60)', async () => {
    const r = await starts(SP, '2027-01-04T09:00:00-03:00', '2027-01-06T09:00:00-03:00', 1440, 60);
    expect(r).toHaveLength(25);
    expect([r[0], r[24]]).toEqual(['2027-01-04T12:00:00.000Z', '2027-01-05T12:00:00.000Z']);
  });

  it('dia de 23 h (horário de verão): o dia seguinte recomeça na meia-noite local, não em +1440 min', async () => {
    // 14/03/2027 em Nova York tem 23 h: meia-noite 05:00Z, a do dia 15 é 04:00Z.
    const r = await starts('America/New_York', '2027-03-14T22:00:00-05:00', '2027-03-15T02:00:00-04:00', 60, 50);
    expect(r).toEqual(['2027-03-15T03:30:00.000Z', '2027-03-15T04:00:00.000Z', '2027-03-15T04:50:00.000Z']);
  });

  it('a grade não depende do from pedido (mesmo dia, janelas diferentes)', async () => {
    const a = await starts(SP, MON('09:00'), MON('11:00'), 40, 40);
    const b = await starts(SP, MON('08:13'), MON('11:00'), 40, 40);
    expect(b).toEqual(expect.arrayContaining(a));
  });
});

describe('item 33 — contrato das queries', () => {
  const base = { unitId: 'u1', from: MON('09:00'), to: MON('10:00') };
  it('availability: exatamente um alvo, to depois de from, sem campo extra', () => {
    expect(AvailabilityQuerySchema.safeParse({ ...base, employeeId: 'e1' }).success).toBe(true);
    expect(AvailabilityQuerySchema.safeParse(base).success).toBe(false);
    expect(AvailabilityQuerySchema.safeParse({ ...base, employeeId: 'e1', resourceId: 'r1' }).success).toBe(false);
    expect(AvailabilityQuerySchema.safeParse({ ...base, employeeId: 'e1', to: base.from }).success).toBe(false);
    expect(AvailabilityQuerySchema.safeParse({ ...base, employeeId: 'e1', extra: 'x' }).success).toBe(false);
  });
  it('free-slots: duração obrigatória sem serviceId; números da query string; passo padrão 15', () => {
    expect(FreeSlotsQuerySchema.safeParse(base).success).toBe(false);
    const p = FreeSlotsQuerySchema.parse({ ...base, durationMinutes: '45' });
    expect(p).toMatchObject({ durationMinutes: 45, stepMinutes: 15 });
    expect(FreeSlotsQuerySchema.safeParse({ ...base, serviceId: 's', stepMinutes: '3' }).success).toBe(false);
  });
});
