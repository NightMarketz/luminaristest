/**
 * Nó OBS, item 10 (F-OBS-7 a): each scheduler fires the remote alert when its pass throws, with its own `source`.
 * The run fn, log and alert are injected — no timer, no DB.
 *
 * ADR-OBSERVABILIDADE item 7 (F-OBS-14 a; OBS-R11): the case table is checked against the `jobs/*Scheduler.ts` on
 * disk, so a new scheduler without a case turns this suite red instead of slipping in without an alert test.
 * Item 7b: `AccountingSyncScheduler` used to alert only on a bad summary, never on a thrown pass (A9).
 */
import fs from 'fs';
import path from 'path';
import { AccountingSyncScheduler } from '../AccountingSyncScheduler';
import { CadastroImportRetentionScheduler } from '../CadastroImportRetentionScheduler';
import { CollectionChargePollScheduler } from '../CollectionChargePollScheduler';
import type { ComplianceCycleSummary } from '../../features/accounting/services/ComplianceCycleService';
import { ComplianceCycleScheduler } from '../ComplianceCycleScheduler';
import { DataExchangeStaleSweepScheduler } from '../DataExchangeStaleSweepScheduler';
import { DfePollScheduler } from '../DfePollScheduler';
import { EmailDeliveryScheduler } from '../EmailDeliveryScheduler';
import { LegalParamsRecalcScheduler } from '../LegalParamsRecalcScheduler';
import { MpReleaseReportScheduler } from '../MpReleaseReportScheduler';
import { ProposalExpiryScheduler } from '../ProposalExpiryScheduler';
import { PtaxRateScheduler } from '../PtaxRateScheduler';
import { SubledgerRedriveScheduler } from '../SubledgerRedriveScheduler';
import { VecOrphanSweepScheduler } from '../VecOrphanSweepScheduler';
import { TeammateTurnWorker } from '../TeammateTurnWorker';
import { InMemoryTurnQueue } from '../../features/teammates/adapters/InMemoryTurnQueue';
import { DocumentProcessingWorker } from '../DocumentProcessingWorker';
import { DocumentMaintenanceScheduler } from '../DocumentMaintenanceScheduler';
import { InMemoryDocumentQueue } from '../../features/documents/adapters/InMemoryDocumentQueue';

const boom = () => Promise.reject(new Error('upstream down'));
const silentLog = () => ({ event: jest.fn() });

const cases: { file: string; source: string; build: (alert: jest.Mock) => { runOnce(): Promise<unknown> } }[] = [
  { file: 'AccountingSyncScheduler.ts', source: 'accounting_sync_reconcile', build: (alert) => new AccountingSyncScheduler({ reconcile: boom, log: silentLog(), alert }) },
  { file: 'CadastroImportRetentionScheduler.ts', source: 'cadastro_import_retention', build: (alert) => new CadastroImportRetentionScheduler({ run: boom, log: silentLog(), alert }) },
  { file: 'CollectionChargePollScheduler.ts', source: 'collection_charge_poll', build: (alert) => new CollectionChargePollScheduler({ poll: boom, log: silentLog(), alert }) },
  { file: 'ComplianceCycleScheduler.ts', source: 'compliance_cycle', build: (alert) => new ComplianceCycleScheduler({ run: boom, log: silentLog(), alert }) },
  { file: 'DataExchangeStaleSweepScheduler.ts', source: 'data_exchange_stale_sweep', build: (alert) => new DataExchangeStaleSweepScheduler({ sweep: boom, log: silentLog(), alert }) },
  { file: 'DfePollScheduler.ts', source: 'dfe_poll', build: (alert) => new DfePollScheduler({ poll: boom, log: silentLog(), alert }) },
  { file: 'EmailDeliveryScheduler.ts', source: 'platform_mail', build: (alert) => new EmailDeliveryScheduler({ dispatch: boom, log: silentLog(), alert }) },
  { file: 'LegalParamsRecalcScheduler.ts', source: 'legal_params_recalc', build: (alert) => new LegalParamsRecalcScheduler({ run: boom, log: silentLog(), alert }) },
  { file: 'MpReleaseReportScheduler.ts', source: 'mp_release_report', build: (alert) => new MpReleaseReportScheduler({ fetch: boom, log: silentLog(), alert }) },
  { file: 'ProposalExpiryScheduler.ts', source: 'proposal_expiry', build: (alert) => new ProposalExpiryScheduler({ expire: boom, log: silentLog(), alert }) },
  { file: 'PtaxRateScheduler.ts', source: 'ptax_rate', build: (alert) => new PtaxRateScheduler({ sync: boom, log: silentLog(), alert }) },
  { file: 'DocumentMaintenanceScheduler.ts', source: 'document_maintenance', build: (alert) => new DocumentMaintenanceScheduler({ sweep: boom, log: silentLog(), alert }) },
  { file: 'SubledgerRedriveScheduler.ts', source: 'subledger_redrive', build: (alert) => new SubledgerRedriveScheduler({ run: boom, log: silentLog(), alert }) },
  { file: 'VecOrphanSweepScheduler.ts', source: 'vec_orphan_sweep', build: (alert) => new VecOrphanSweepScheduler({ sweep: boom, log: silentLog(), alert }) },
];

/** PR-4 item 21: o worker de fila alerta no `failed` final, não num `runOnce`; `fire` leva um job até lá. */
const workerCases: { file: string; source: string; fire: (alert: jest.Mock) => Promise<void> }[] = [
  {
    file: 'DocumentProcessingWorker.ts',
    source: 'document_processing',
    fire: async (alert) => {
      const queue = new InMemoryDocumentQueue({ backoffMs: 0 });
      const jobs = { process: jest.fn(boom), failed: jest.fn(async () => undefined), completed: jest.fn(async () => undefined) };
      new DocumentProcessingWorker({ queue, jobs, log: silentLog(), alert }).start();
      await queue.enqueue('cdocumento0000000000000001');
      await queue.drain();
    },
  },
  {
    file: 'TeammateTurnWorker.ts',
    source: 'teammate_turns',
    fire: async (alert) => {
      const queue = new InMemoryTurnQueue();
      const executor = { execute: jest.fn(boom), fail: jest.fn(async () => undefined) };
      new TeammateTurnWorker({ queue, executor, log: silentLog(), alert }).start();
      await queue.enqueue('t1');
      await queue.drain();
    },
  },
];

it('every jobs/*Scheduler.ts and jobs/*Worker.ts on disk has a failure-alert case below', () => {
  const onDisk = fs.readdirSync(path.resolve(__dirname, '..')).filter((f) => /(Scheduler|Worker)\.ts$/.test(f)).sort();
  expect(onDisk).toEqual([...cases, ...workerCases].map((c) => c.file).sort());
});

describe.each(workerCases)('$source — alert on failure', ({ source, fire }) => {
  it('fires job_failed once', async () => {
    const alert = jest.fn();
    await fire(alert);
    expect(alert).toHaveBeenCalledTimes(1);
    expect(alert).toHaveBeenCalledWith(expect.objectContaining({ source, event: 'job_failed', error: expect.any(String), timestamp: expect.any(String) }));
  });
});

describe.each(cases)('$source — alert on failure', ({ source, build }) => {
  it('fires job_failed with the error message and still rethrows', async () => {
    const alert = jest.fn();
    await expect(build(alert).runOnce()).rejects.toThrow('upstream down');
    expect(alert).toHaveBeenCalledTimes(1);
    expect(alert).toHaveBeenCalledWith(
      expect.objectContaining({ source, event: 'job_failed', error: 'upstream down', timestamp: expect.any(String) }),
    );
  });
});

describe('collection_charge_poll — cobrança abandonada pelo job por 4xx definitivo repetido (Onda 4 / 4.3)', () => {
  it('abandoned > 0 ⇒ alerta remoto reconcile_summary; sem abandono, nenhum alerta', async () => {
    const entregarAlerta = jest.fn(async () => 'delivered' as const);
    const confirmarDesistencia = jest.fn(async () => {});
    await new CollectionChargePollScheduler({ poll: async () => ({ scanned: 2, redriven: 0, refreshed: 1, failed: 1, abandoned: 1, abandonedIds: ['c1'] }), log: silentLog(), entregarAlerta, confirmarDesistencia }).runOnce();
    expect(entregarAlerta).toHaveBeenCalledWith(expect.objectContaining({ source: 'collection_charge_poll', event: 'reconcile_summary', abandoned: 1 }));
    expect(confirmarDesistencia).toHaveBeenCalledWith(['c1']);
    const quieto = jest.fn(async () => 'delivered' as const);
    await new CollectionChargePollScheduler({ poll: async () => ({ scanned: 1, redriven: 0, refreshed: 1, failed: 0 }), log: silentLog(), entregarAlerta: quieto, confirmarDesistencia }).runOnce();
    expect(quieto).not.toHaveBeenCalled();
  });

  it('marca só depois da entrega: failed não confirma; disabled confirma; confirmar que falha vira job.failed sem derrubar o tick', async () => {
    const poll = async () => ({ scanned: 1, redriven: 0, refreshed: 0, failed: 1, abandoned: 1, abandonedIds: ['c1'] });
    const confirmarDesistencia = jest.fn(async () => {});
    await new CollectionChargePollScheduler({ poll, log: silentLog(), entregarAlerta: async () => 'failed', confirmarDesistencia }).runOnce();
    expect(confirmarDesistencia).not.toHaveBeenCalled();
    await new CollectionChargePollScheduler({ poll, log: silentLog(), entregarAlerta: async () => 'disabled', confirmarDesistencia }).runOnce();
    expect(confirmarDesistencia).toHaveBeenCalledWith(['c1']);
    const log = silentLog();
    await expect(new CollectionChargePollScheduler({ poll, log, entregarAlerta: async () => 'delivered', confirmarDesistencia: () => Promise.reject(new Error('db down')) }).runOnce()).resolves.toMatchObject({ abandoned: 1 });
    expect(log.event).toHaveBeenCalledWith('error', 'job.failed', 'collection_charge_poll', expect.objectContaining({ fase: 'confirmar_alerta', collectionChargeIds: ['c1'], error: 'db down' }));
  });
});

describe('compliance_cycle — chave, trava, parada e resumo (CICLO-FISCAL, critério de aceite 10; L-20261224-113823-1525)', () => {
  const RESUMO = { companies: 1, failures: 0, materialized: 3, previews: 1, awaiting: 0, unchanged: 2 } as ComplianceCycleSummary;
  const eventos = (log: { event: jest.Mock }) => log.event.mock.calls.map(([nivel, evento, , dados]) => [nivel, evento, dados.reason].filter(Boolean).join(' '));
  const chaveAntes = process.env.COMPLIANCE_CYCLE_ENABLED;
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.useRealTimers();
    if (chaveAntes === undefined) delete process.env.COMPLIANCE_CYCLE_ENABLED;
    else process.env.COMPLIANCE_CYCLE_ENABLED = chaveAntes;
  });
  const iniciar = (chave: string | undefined) => {
    if (chave === undefined) delete process.env.COMPLIANCE_CYCLE_ENABLED;
    else process.env.COMPLIANCE_CYCLE_ENABLED = chave;
    const run = jest.fn(async () => RESUMO);
    const log = silentLog();
    const agendador = new ComplianceCycleScheduler({ run, log, alert: jest.fn() });
    const start = () => agendador.start({ allowInTest: true, initialDelayMs: 10, intervalMs: 100 });
    start();
    return { agendador, run, log, start };
  };

  it.each([undefined, 'false', '1'])('com COMPLIANCE_CYCLE_ENABLED=%s não agenda nada', async (chave) => {
    const { run, log } = iniciar(chave);
    await jest.advanceTimersByTimeAsync(1_000);
    expect(run).not.toHaveBeenCalled();
    expect(eventos(log)).toEqual(['info job.skipped not_enabled']);
  });

  it('ligada: roda depois da espera e a cada intervalo; parada, não roda mais, e pode ser ligada de novo', async () => {
    const { agendador, run, log, start } = iniciar('true');
    start(); // já ligada: a segunda chamada não abre outro relógio
    expect(eventos(log)).toEqual(['info job.scheduled', 'warn job.skipped already_started']);
    await jest.advanceTimersByTimeAsync(210);
    expect(run).toHaveBeenCalledTimes(3);
    agendador.stop();
    await jest.advanceTimersByTimeAsync(1_000);
    expect(run).toHaveBeenCalledTimes(3);
    start();
    agendador.stop(); // antes da primeira rodada
    await jest.advanceTimersByTimeAsync(1_000);
    expect(run).toHaveBeenCalledTimes(3);
  });

  it('duas rodadas ao mesmo tempo: a segunda é pulada, e a seguinte roda', async () => {
    let terminar!: () => void;
    const run = jest.fn(() => new Promise<typeof RESUMO>((resolve) => { terminar = () => resolve(RESUMO); }));
    const log = silentLog();
    const agendador = new ComplianceCycleScheduler({ run, log, alert: jest.fn() });
    const primeira = agendador.runOnce();
    await expect(agendador.runOnce()).resolves.toEqual({ skipped: 'lock' });
    expect(run).toHaveBeenCalledTimes(1);
    terminar();
    await primeira;
    const seguinte = agendador.runOnce();
    terminar();
    await expect(seguinte).resolves.toEqual(RESUMO);
    expect(eventos(log)).toEqual(['warn job.skipped skipped_due_to_lock', 'info job.completed', 'info job.completed']);
  });

  it('rodada que termina com falhas sai como aviso no log', async () => {
    const log = silentLog();
    await new ComplianceCycleScheduler({ run: async () => ({ ...RESUMO, failures: 2 }), log, alert: jest.fn() }).runOnce();
    expect(log.event).toHaveBeenCalledWith('warn', 'job.completed', 'compliance_cycle', expect.objectContaining({ failures: 2 }));
  });
});
