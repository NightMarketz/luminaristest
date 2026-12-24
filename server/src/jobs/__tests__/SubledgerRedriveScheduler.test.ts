/** CANCELLING PR-2, item 2.6 — ciclo do agendador com a passada injetada. A falha → alerta está em schedulerFailureAlert.test.ts. */
import { SubledgerRedriveScheduler } from '../SubledgerRedriveScheduler';
import type { SubledgerRedriveSummary } from '../subledgerRedrive.job';

const vazio = { scanned: 0, failed: 0 } as SubledgerRedriveSummary;
type Run = (deps: { shouldStop: () => boolean }) => Promise<SubledgerRedriveSummary>;
const build = (run: Run) => {
  const [log, alert] = [{ event: jest.fn() }, jest.fn()];
  return { log, alert, job: new SubledgerRedriveScheduler({ run, log, alert, genRunId: () => 'r1', now: () => 0 }) };
};

afterEach(() => {
  jest.useRealTimers();
  delete process.env.SUBLEDGER_REDRIVE_INTERVAL_MS;
});

it('registra início e resumo; item que falhou sobe o nível do log, sem alerta', async () => {
  const { job, log, alert } = build(async () => ({ ...vazio, failed: 1 }));
  await job.runOnce();
  expect(log.event.mock.calls.map((c) => [c[0], c[1]])).toEqual([['info', 'job.started'], ['warn', 'job.completed']]);
  expect(alert).not.toHaveBeenCalled();
});

it('um ciclo não começa com outro em andamento, e stop() só resolve quando a passada em andamento parou', async () => {
  let solta!: () => void;
  let deps!: { shouldStop: () => boolean };
  const run = jest.fn((d: { shouldStop: () => boolean }) => new Promise<SubledgerRedriveSummary>((r) => { deps = d; solta = () => r(vazio); }));
  const { job } = build(run);
  const primeira = job.runOnce();
  expect(await job.runOnce()).toEqual({ skipped: 'lock' });
  expect([run.mock.calls.length, deps.shouldStop()]).toEqual([1, false]);

  let parou = false;
  const parada = job.stop().then(() => { parou = true; });
  await Promise.resolve();
  expect([deps.shouldStop(), parou]).toEqual([true, false]);
  solta();
  await Promise.all([primeira, parada]);
  expect(parou).toBe(true);
});

it('roda após o atraso e a cada intervalo; uma passada que falha não mata o timer; stop() encerra', async () => {
  jest.useFakeTimers();
  const run = jest.fn(async () => vazio).mockRejectedValueOnce(new Error('banco fora'));
  const { job, alert } = build(run);
  job.start({ initialDelayMs: 1_000, intervalMs: 10_000, allowInTest: true });
  await jest.advanceTimersByTimeAsync(1_000);
  expect([run.mock.calls.length, alert.mock.calls.length]).toEqual([1, 1]);
  await jest.advanceTimersByTimeAsync(20_000);
  expect([run.mock.calls.length, alert.mock.calls.length]).toEqual([3, 1]);
  await job.stop();
  await jest.advanceTimersByTimeAsync(60_000);
  expect(run).toHaveBeenCalledTimes(3);
});

it('não agenda sob NODE_ENV=test sem allowInTest; env inválida derruba o start()', () => {
  jest.useFakeTimers();
  const { job } = build(async () => vazio);
  job.start();
  expect(jest.getTimerCount()).toBe(0);
  process.env.SUBLEDGER_REDRIVE_INTERVAL_MS = 'abc';
  expect(() => job.start({ allowInTest: true })).toThrow(/SUBLEDGER_REDRIVE_INTERVAL_MS/);
});
