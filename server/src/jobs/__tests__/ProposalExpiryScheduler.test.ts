/** BE-INCR-TEAMMATES PR-7 item 33 — ciclo do job com a passada injetada. A falha → alerta está em schedulerFailureAlert.test.ts. */
import { ProposalExpiryScheduler } from '../ProposalExpiryScheduler';

const build = (expire: () => Promise<{ expired: number }>) => {
  const log = { event: jest.fn() };
  const alert = jest.fn();
  return { log, alert, job: new ProposalExpiryScheduler({ expire, log, alert }) };
};

afterEach(() => {
  jest.useRealTimers();
});

it('registra quantas venceram e não alerta', async () => {
  const { job, log, alert } = build(async () => ({ expired: 2 }));
  expect(await job.runOnce()).toEqual({ expired: 2 });
  expect(log.event).toHaveBeenCalledWith('info', 'job.completed', 'proposal_expiry', { job: 'proposal_expiry', expired: 2 });
  expect(alert).not.toHaveBeenCalled();
});

it('não sobrepõe passadas: a 2ª sai por lock, e depois da 1ª o job volta a rodar', async () => {
  let solta!: (v: { expired: number }) => void;
  const expire = jest.fn(() => new Promise<{ expired: number }>((r) => { solta = r; }));
  const { job } = build(expire);
  const primeira = job.runOnce();
  expect(await job.runOnce()).toEqual({ skipped: 'lock' });
  solta({ expired: 0 });
  await primeira;
  void job.runOnce();
  expect(expire).toHaveBeenCalledTimes(2);
});

it('roda após o atraso e a cada intervalo; uma passada que falha não mata o timer; stop() encerra', async () => {
  jest.useFakeTimers({ now: new Date('2026-11-10T12:00:00.000Z') });
  const expire = jest.fn(async () => ({ expired: 0 })).mockRejectedValueOnce(new Error('banco fora'));
  const { job, alert } = build(expire);
  job.start({ initialDelayMs: 1_000, intervalMs: 10_000, allowInTest: true });
  await jest.advanceTimersByTimeAsync(999);
  expect(expire).not.toHaveBeenCalled();
  await jest.advanceTimersByTimeAsync(1);
  expect([expire.mock.calls.length, alert.mock.calls.length]).toEqual([1, 1]);
  await jest.advanceTimersByTimeAsync(20_000);
  expect([expire.mock.calls.length, alert.mock.calls.length]).toEqual([3, 1]);
  job.stop();
  await jest.advanceTimersByTimeAsync(60_000);
  expect(expire).toHaveBeenCalledTimes(3);
});

it('não agenda sob NODE_ENV=test sem allowInTest', () => {
  jest.useFakeTimers();
  const { job } = build(async () => ({ expired: 0 }));
  job.start();
  expect(jest.getTimerCount()).toBe(0);
});
