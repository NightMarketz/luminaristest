import type { Server } from 'http';
import app from './app';
import { getVecIndex } from './lib/vector/sqliteVec';
import { vecOrphanSweepScheduler } from './jobs/VecOrphanSweepScheduler';
import { dataExchangeStaleSweepScheduler } from './jobs/DataExchangeStaleSweepScheduler';
import { cadastroImportRetentionScheduler } from './jobs/CadastroImportRetentionScheduler';
import { proposalExpiryScheduler } from './jobs/ProposalExpiryScheduler';
import { teammateTurnWorker } from './jobs/TeammateTurnWorker';
import { documentProcessingWorker } from './jobs/DocumentProcessingWorker';
import { documentMaintenanceScheduler } from './jobs/DocumentMaintenanceScheduler';
import { emailDeliveryScheduler } from './jobs/EmailDeliveryScheduler';
import prisma from './lib/prisma';
import { logger } from './lib/logger';
import { sendAlertWebhook } from './lib/alertWebhook';
import { ApplicationFactory } from './lib/factory';
import { purgeOldDeletedRecords } from './jobs/PurgeDeletedRecords';
import { accountingSyncScheduler } from './jobs/AccountingSyncScheduler';
import { dfePollScheduler } from './jobs/DfePollScheduler';
import { collectionChargePollScheduler } from './jobs/CollectionChargePollScheduler';
import { mpReleaseReportScheduler } from './jobs/MpReleaseReportScheduler';
import { legalParamsRecalcScheduler } from './jobs/LegalParamsRecalcScheduler';
import { complianceCycleScheduler } from './jobs/ComplianceCycleScheduler';
import { ptaxRateScheduler } from './jobs/PtaxRateScheduler';
import { subledgerRedriveScheduler } from './jobs/SubledgerRedriveScheduler';

const PORT = process.env.PORT || 3001;

// httpServer only exists once `app.listen()` has actually run (see bootstrap() below) — it stays
// undefined for the brief pre-boot window while the accounting binding feeder is being awaited.
// `gracefulShutdown()` guards for that (a SIGTERM arriving before boot finishes has no HTTP
// server to close, but still must exit cleanly rather than throw on `undefined.close()`).
let httpServer: Server | undefined;

/**
 * BE-INCR-BINDING-FEEDER (Fatia B, F-FEEDER-4 + F-FEEDER-5, ADR-INCR-BINDING-FEEDER.md §5/§6).
 *
 * PRÉ-BOOT: `server.ts` passa a aguardar a inicialização do alimentador de bindings contábeis
 * ANTES de `app.listen()` — a primeira vez que o bootstrap do projeto bloqueia o `listen()` numa
 * Promise (o antigo índice de vetores externo ficava fire-and-forget DELIBERADAMENTE — não era
 * pré-condição para servir contabilidade corretamente, bindings ativos são).
 *
 * MODO DE FALHA (F-FEEDER-4): se `initializeAccountingSyncFromBindings()` rejeitar — zero
 * `AccountingBinding` `Active` no banco (`NoActiveAccountingBindingsError`) ou colisão de
 * `eventKey` dentro da mesma unidade (`AccountingEventMapperCollisionError`) — o BOOT FALHA: o
 * processo NUNCA chama `app.listen()` e sai com código 1. `process.on('unhandledRejection')`
 * abaixo, de propósito, só loga e CONTINUA (não seria fatal) — por isso este catch chama
 * `process.exit(1)` explicitamente, não depende do handler global.
 */
async function bootstrap(): Promise<void> {
  await ApplicationFactory.getInstance().initializeAccountingSyncFromBindings();
  // BE-INCR-LEGAL-PARAMS PR-2 (emenda §9 L-8): o DTO estático (LC 116, ISS máximo) lê o cache de parâmetros legais de
  // forma síncrona — aquecido ANTES do listen; cache frio é erro explícito, nunca lista vazia.
  await ApplicationFactory.getInstance().getLegalParameterService().aquecer();
  // BE-INCR-LEGAL-PARAMS PR-4 (item 10, L-3): publicar/revogar acorda o recálculo logo depois do commit.
  ApplicationFactory.getInstance().getLegalParameterService().setAoEnfileirar(() => legalParamsRecalcScheduler.kick());
  // BE-INCR-RAG-DOCUMENTOS RAG-PR-A item 4: abre o arquivo de vetores (VECTOR_DB_PATH) com a sqlite-vec e cria a
  // chunk_vec de forma idempotente. Extensão que não carrega derruba o boot (VEC_EXTENSAO_NAO_CARREGADA).
  getVecIndex();

  httpServer = app.listen(PORT, () => {
    logger.event('info', 'process.started', 'Luminaris Server running', { url: `http://localhost:${PORT}`, health: `http://localhost:${PORT}/health` });

    // Só aqui: o alimentador já trocou o accountingSync (o await acima), então o primeiro
    // tick do reconcile enxerga os mappers vindos dos bindings Active, nunca a fixture.
    accountingSyncScheduler.start();
    dfePollScheduler.start(); // BE-INCR-DFE (nó X10b, item 27)
    collectionChargePollScheduler.start(); // BE-INCR-PAYMENT-PROVIDER PR-2 (P2-9)
    mpReleaseReportScheduler.start(); // BE-INCR-PAYMENT-PROVIDER PR-3 (P3-5)
    legalParamsRecalcScheduler.start(); // BE-INCR-LEGAL-PARAMS PR-4 (item 10): varredura dos jobs PENDING
    complianceCycleScheduler.start(); // BE-INCR-CICLO-FISCAL PR-1 (item 10): só com COMPLIANCE_CYCLE_ENABLED=true
    ptaxRateScheduler.start(); // BE-INCR-CRM-REPORT-BUILDER PR-1 (item 23): PTAX de fechamento do BCB
    vecOrphanSweepScheduler.start(); // BE-INCR-RAG-DOCUMENTOS RAG-PR-A item 9: vetor sem Chunk, diário
    dataExchangeStaleSweepScheduler.start(); // EFX F-18.2: job de exportação preso em PROCESSING → FAILED
    cadastroImportRetentionScheduler.start(); // IP-18: arquivo (7 dias) e dado pessoal da prévia (30 dias)
    proposalExpiryScheduler.start(); // BE-INCR-TEAMMATES PR-7 item 33: proposta vencida → EXPIRED
    teammateTurnWorker.start(); // BE-INCR-TEAMMATES PR-4 item 21: sem REDIS_URL não faz nada (item 22)
    documentProcessingWorker.start(); // BE-INCR-RAG-DOCUMENTOS RAG-PR-D item 25: com ou sem REDIS_URL
    documentMaintenanceScheduler.start(); // RAG-PR-D: arquivo sem job (restart) e quem espera orçamento voltam à fila
<<<<<<< ddb39f9a9d37a9c7a501d1847f499652232a6fa4
    emailDeliveryScheduler.start(); // BE-INCR-RECUPERAR-SENHA item 14: fila de e-mail, a cada 60 s
=======
    subledgerRedriveScheduler.start(); // CANCELLING PR-2 (72d3): retoma o preso do subrazão, a cada 5 min
>>>>>>> dev/recorte-retomada
  });
}

bootstrap().catch((error) => {
  logger.error(
    'Boot ABORTADO — o alimentador de bindings contábeis falhou antes de app.listen() ' +
      '(ver docs/adr/ADR-INCR-BINDING-FEEDER.md §5/§8: chart de contas → binding Active → boot é ' +
      'ordem obrigatória). O processo NÃO vai aceitar tráfego HTTP.',
    { error },
  );
  process.exit(1);
});

// LGPD/R38 — 90-day soft-delete purge job
// First run 60 s after startup, then every 24 h.
const PURGE_INITIAL_DELAY_MS = 60 * 1000;
const PURGE_INTERVAL_MS = 24 * 60 * 60 * 1000;

let purgeInterval: NodeJS.Timeout | undefined;
const purgeStartTimer = setTimeout(() => {
  purgeOldDeletedRecords().catch((err) => logger.error('Purge job failed', { err }));
  purgeInterval = setInterval(() => {
    purgeOldDeletedRecords().catch((err) => logger.error('Purge job failed', { err }));
  }, PURGE_INTERVAL_MS);
}, PURGE_INITIAL_DELAY_MS);

// R18 — PROCESSING watchdog: every 5 minutes, fail documents stuck in PROCESSING for > 10 minutes.
// RAG-PR-D item 27: documento com job esperando ou em execução não é reprovado.
const processingWatchdog = setInterval(() => {
  const cutoff = new Date(Date.now() - 10 * 60 * 1000);
  ApplicationFactory.getInstance().getDocumentJobService().failStuck(cutoff).then((count) => {
    if (count > 0) {
      logger.warn(`Processing watchdog: marked ${count} stuck document(s) as FAILED`);
    }
  }).catch((err) => {
    logger.error('Processing watchdog failed', { err });
  });
}, 300000);

// B.1 — AccountingSync reconciliation: re-drive Won opportunities lacking a journal
// entry. Periodic, non-overlapping (process-local lock). Interval/delay configurable
// via env (defaults: 5 min interval, 1 min initial delay); no-op under NODE_ENV=test.
//
// O start() NÃO acontece aqui: ele é disparado dentro do callback de app.listen(), em
// bootstrap(). Motivo (achado do review do BE-INCR-BINDING-FEEDER): arrancando no
// module-load, o relógio do scheduler começa a correr ANTES de o pré-boot trocar o
// accountingSync pelo alimentado do banco. Sob o delay padrão de 60 s isso é inofensivo,
// mas com o delay reduzido por env (ou um banco lento) o primeiro tick do reconcile
// pegaria o valor de bootstrap síncrono — a fixture estática do salão — em vez dos
// mappers vindos dos bindings Active, reabrindo exatamente a divergência silenciosa que
// este incremento existe para fechar.

// Graceful shutdown
function gracefulShutdown() {
  logger.info('Shutting down gracefully...');
  accountingSyncScheduler.stop();
  dfePollScheduler.stop();
  collectionChargePollScheduler.stop();
  mpReleaseReportScheduler.stop();
  legalParamsRecalcScheduler.stop();
  complianceCycleScheduler.stop();
  ptaxRateScheduler.stop();
  proposalExpiryScheduler.stop();
  documentMaintenanceScheduler.stop();
<<<<<<< ddb39f9a9d37a9c7a501d1847f499652232a6fa4
<<<<<<< b1084a01bcce408a5f8838cdb924aa606017162f
  emailDeliveryScheduler.stop();
=======
  cadastroImportRetentionScheduler.stop();
>>>>>>> dev/recorte-planilha
=======
  const redriveParado = subledgerRedriveScheduler.stop();
>>>>>>> dev/recorte-retomada
  clearTimeout(purgeStartTimer);
  clearInterval(purgeInterval);
  clearInterval(processingWatchdog);

  // Force-exit safety net after 10 seconds
  const forceExitTimer = setTimeout(() => {
    logger.error('Graceful shutdown timed out — forcing exit', {});
    process.exit(1);
  }, 10000);
  // Allow the timer to be garbage-collected if shutdown completes in time
  if (forceExitTimer.unref) forceExitTimer.unref();

  const disconnectAndExit = () => {
    // O turno em curso e o item que o re-drive está concluindo terminam antes de o banco fechar; o teto de 10 s acima continua valendo.
    const closing = (queue: string) => (err: unknown) =>
      logger.error('Error closing a queue', { queue, errorName: err instanceof Error ? err.name : typeof err });
    Promise.all([
      redriveParado.catch(closing('subledger_redrive')),
      teammateTurnWorker.stop().catch(closing('teammate_turns')),
      documentProcessingWorker.stop().catch(closing('document_processing')),
    ])
      .then(() => prisma.$disconnect())
      .then(() => {
        logger.info('Database disconnected');
        process.exit(); // uses process.exitCode (1 after an uncaughtException), else 0
      })
      .catch((err) => {
        logger.error('Error disconnecting database', { err });
        process.exit(1);
      });
  };

  // httpServer is undefined if a shutdown signal arrives during the pre-boot window (bootstrap()
  // still awaiting the accounting binding feeder) — nothing is listening yet, so there is nothing
  // to close; go straight to disconnecting Prisma.
  if (httpServer) {
    httpServer.close(() => {
      logger.info('HTTP server closed');
      disconnectAndExit();
    });
  } else {
    disconnectAndExit();
  }
}

process.on('SIGTERM', gracefulShutdown);
process.on('SIGINT', gracefulShutdown);
process.on('unhandledRejection', (reason) => {
  logger.event('error', 'process.unhandled_rejection', 'Unhandled Promise Rejection', { reason });
  // do NOT exit — log and continue to avoid crashing on transient failures
});
process.on('uncaughtException', (error) => {
  logger.event('error', 'process.uncaught_exception', 'Uncaught Exception — shutting down', { error });
  // Nó OBS, item 10 (F-OBS-7 a). Fire-and-forget: the shutdown below does not wait for it, so the POST
  // may not leave before exit — the NDJSON line above is the record that always survives.
  sendAlertWebhook({
    source: 'process',
    event: 'uncaught_exception',
    timestamp: new Date().toISOString(),
    error: error instanceof Error ? error.message : String(error),
  });
  process.exitCode = 1;
  gracefulShutdown();
});

export default app;
