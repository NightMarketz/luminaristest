/**
 * EmailDeliveryScheduler (BE-INCR-RECUPERAR-SENHA, item 14): ciclo de 60 s que roda o `dispatchDue`.
 * Nada de banco: o despacho é dublê. O envio sem repetição é da porta (`emailDelivery.integration.test.ts`).
 */
import { getFactory } from '../../lib/factory';
import { EmailDeliveryScheduler } from '../EmailDeliveryScheduler';

const silentLog = () => ({ event: jest.fn() });
const make = (dispatch: () => Promise<void> = async () => undefined) => {
  const log = silentLog();
  const alert = jest.fn();
  return { log, alert, job: new EmailDeliveryScheduler({ dispatch, log, alert }) };
};

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

it('runOnce despacha e registra job.completed', async () => {
  const dispatch = jest.fn(async () => undefined);
  const { job, log } = make(dispatch);
  await expect(job.runOnce()).resolves.toEqual({ ran: true });
  expect(dispatch).toHaveBeenCalledTimes(1);
  expect(log.event).toHaveBeenCalledWith('info', 'job.completed', 'email_delivery', { job: 'email_delivery' });
});

it('sem dublê, roda o dispatchDue da porta, com a hora de agora', async () => {
  const dispatchDue = jest.spyOn(getFactory().getEmailDeliveryService(), 'dispatchDue').mockResolvedValue(undefined);
  await new EmailDeliveryScheduler({ log: silentLog() }).runOnce();
  expect(dispatchDue).toHaveBeenCalledWith(expect.any(Date));
});

it('passada ainda em voo: a seguinte é pulada', async () => {
  let release: () => void = () => undefined;
  const dispatch = jest.fn(() => new Promise<void>((done) => (release = done)));
  const { job } = make(dispatch);
  const first = job.runOnce();
  await expect(job.runOnce()).resolves.toEqual({ skipped: 'lock' });
  release();
  await first;
  expect(dispatch).toHaveBeenCalledTimes(1);
});

it('passada que falha alerta sem repetir o texto de um erro do banco, que pode citar o destinatário', async () => {
  const error = Object.assign(new Error('Invalid argument: recipients ["pessoa@example.com"]'), {
    name: 'PrismaClientValidationError',
  });
  const { job, alert, log } = make(async () => Promise.reject(error));
  await expect(job.runOnce()).rejects.toBe(error);
  expect(alert).toHaveBeenCalledWith(
    expect.objectContaining({ source: 'platform_mail', event: 'job_failed', error: 'PrismaClientValidationError' }),
  );
  expect(JSON.stringify([alert.mock.calls, log.event.mock.calls])).not.toContain('pessoa@example.com');
});

it('em teste não arma timer sozinho', () => {
  const { job, log } = make();
  jest.useFakeTimers();
  job.start();
  expect(jest.getTimerCount()).toBe(0);
  expect(log.event).toHaveBeenCalledWith('info', 'job.skipped', 'email_delivery', expect.objectContaining({ reason: 'disabled_in_test' }));
});

it('roda a cada 60 s; o segundo start não arma outro timer; stop para', async () => {
  const dispatch = jest.fn(async () => undefined);
  const { job } = make(dispatch);
  jest.useFakeTimers();
  job.start({ allowInTest: true });
  job.start({ allowInTest: true });
  expect(jest.getTimerCount()).toBe(1);

  await jest.advanceTimersByTimeAsync(60_000);
  expect(dispatch).toHaveBeenCalledTimes(1);
  await jest.advanceTimersByTimeAsync(120_000);
  expect(dispatch).toHaveBeenCalledTimes(3);

  job.stop();
  expect(jest.getTimerCount()).toBe(0);
  await jest.advanceTimersByTimeAsync(600_000);
  expect(dispatch).toHaveBeenCalledTimes(3);
});

it('os timers não seguram o processo aberto', () => {
  const { job } = make();
  const unref = jest.fn();
  jest.spyOn(global, 'setTimeout').mockImplementation(((fn: () => void) => {
    fn();
    return { unref };
  }) as never);
  jest.spyOn(global, 'setInterval').mockImplementation((() => ({ unref })) as never);
  job.start({ allowInTest: true });
  expect(unref).toHaveBeenCalledTimes(2);
});
