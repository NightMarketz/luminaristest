/**
 * Re-drive do subrazão (BE-INCR-CANCELAMENTO-CANCELLING PR-2, lacuna 72d3): a cada ciclo acha o que uma queda deixou preso entre os dois commits
 * de um cancelamento, estorno, baixa ou lançamento e o conclui, sem ninguém chamar a rota. A lógica é a do serviço de cada um; aqui só se escolhe
 * QUEM tentar e QUANDO. Nada muda data, valor ou conta do que já foi gravado: o serviço relê o razão e retoma do ponto em que parou.
 *
 * Quem entra: o preso há mais tempo que a carência, sem pendência ⇒ é registrado na bandeja e tentado na hora; depois, as pendências
 * TRANSITÓRIAS que já esperaram o bastante. A espera dobra a cada tentativa, até 1 vez por dia: o que falha sempre (período fechado) não ocupa
 * todos os ciclos. Motivo permanente nunca é tentado aqui. Metade do teto é de cada lado quando os dois estão cheios.
 *
 * O que a contabilização das vendas, do CRM e dos pacotes deixou na bandeja por motivo transitório segue o mesmo rodízio (2.7, lacuna aaf4): a
 * varredura contábil só vê a linha enquanto ela é recente, e depois disso ninguém mais a tentava. `FAILED` é erro não classificado, então tem limite
 * de tentativas; atingido, o item continua na bandeja, à espera de uma pessoa.
 *
 * Fora do job: JCP/distribuição em `PENDING_POST` com o lançamento estornado à mão. Só a pessoa o encerra, pelo cancelamento.
 */
import logger, { type EventLogger } from '../lib/logger';
import { sendAlertWebhook, type AlertPayload } from '../lib/alertWebhook';
import { getFactory } from '../lib/factory';
import {
  PAYABLE_CANCEL_PENDING_SOURCE_TYPE,
  PAYMENT_CANCEL_PENDING_SOURCE_TYPE,
  SUBLEDGER_SETTLEMENT_PENDING_SOURCE_TYPE,
} from '../features/accounting/models/Payable.model';
import { RECEIPT_CANCEL_PENDING_SOURCE_TYPE } from '../features/accounting/models/Receivable.model';
import { JCP_CANCEL_PENDING_SOURCE_TYPE, JCP_LANCAMENTO_PENDING_SOURCE_TYPE } from '../features/accounting/models/interestOnEquity';
import { PROFIT_DISTRIBUTION_CANCEL_PENDING_SOURCE_TYPE, PROFIT_DISTRIBUTION_LANCAMENTO_PENDING_SOURCE_TYPE } from '../features/accounting/models/profitDistribution';
import { resolveAccountingScopeInternal } from '../features/accounting/models/resolveAccountingScopeInternal';
import { RECONCILE_PENDING_TRANSIENT_CODES } from '../features/accounting/dtos/ReconcilePendingDto';
import { JCP_SOURCE_TYPE } from '../features/accounting/services/InterestOnEquityService';
import { PROFIT_DISTRIBUTION_SOURCE_TYPE } from '../features/accounting/services/ProfitDistributionService';
import { readMsEnv } from './readMsEnv';

const JOB = 'subledger_redrive';
const DAY_MS = 24 * 60 * 60 * 1000;
/** Itens por passada no alerta por idade; o excedente sai na passada seguinte. */
const AGED_PER_PASS = 200;
/** Tentativas de um item `FAILED`, somadas as da varredura contábil. */
export const FAILED_MAX_ATTEMPTS = 10;

type RedriveRepository = ReturnType<ReturnType<typeof getFactory>['getSubledgerRedriveRepository']>;
type StuckItem = Awaited<ReturnType<RedriveRepository['payablesCancelling']>>[number];

export type SubledgerRedriveDriver =
  | 'ap_cancelling'
  | 'settlement_in_transit'
  | 'reverse_direction'
  | 'jcp_cancelling'
  | 'pd_cancelling'
  | 'jcp_pending_post'
  | 'pd_pending_post'
  | 'pending_transient';

const DRIVERS: readonly {
  name: SubledgerRedriveDriver;
  sourceTypes: readonly string[];
  find: (repo: RedriveRepository, before: Date, limit: number) => Promise<StuckItem[]>;
}[] = [
  { name: 'ap_cancelling', sourceTypes: [PAYABLE_CANCEL_PENDING_SOURCE_TYPE], find: (r, before, limit) => r.payablesCancelling(before, limit) },
  { name: 'settlement_in_transit', sourceTypes: [SUBLEDGER_SETTLEMENT_PENDING_SOURCE_TYPE], find: (r, before, limit) => r.settlementsInTransit(before, limit) },
  {
    name: 'reverse_direction',
    sourceTypes: [PAYMENT_CANCEL_PENDING_SOURCE_TYPE, RECEIPT_CANCEL_PENDING_SOURCE_TYPE],
    find: (r, before, limit) => r.settlementsReversedInLedger(before, limit),
  },
  { name: 'jcp_cancelling', sourceTypes: [JCP_CANCEL_PENDING_SOURCE_TYPE], find: (r, before, limit) => r.jcp({ status: 'CANCELLING', sourceType: JCP_CANCEL_PENDING_SOURCE_TYPE }, before, limit) },
  {
    name: 'pd_cancelling',
    sourceTypes: [PROFIT_DISTRIBUTION_CANCEL_PENDING_SOURCE_TYPE],
    find: (r, before, limit) => r.distributions({ status: 'CANCELLING', sourceType: PROFIT_DISTRIBUTION_CANCEL_PENDING_SOURCE_TYPE }, before, limit),
  },
  // 2.11: gravado sem lançamento, ou com o lançamento vivo por vincular. O estornado à mão não é do job (`ledgerSourceType`).
  {
    name: 'jcp_pending_post',
    sourceTypes: [JCP_LANCAMENTO_PENDING_SOURCE_TYPE],
    find: (r, before, limit) => r.jcp({ status: 'PENDING_POST', sourceType: JCP_LANCAMENTO_PENDING_SOURCE_TYPE, ledgerSourceType: JCP_SOURCE_TYPE }, before, limit),
  },
  {
    name: 'pd_pending_post',
    sourceTypes: [PROFIT_DISTRIBUTION_LANCAMENTO_PENDING_SOURCE_TYPE],
    find: (r, before, limit) =>
      r.distributions({ status: 'PENDING_POST', sourceType: PROFIT_DISTRIBUTION_LANCAMENTO_PENDING_SOURCE_TYPE, ledgerSourceType: PROFIT_DISTRIBUTION_SOURCE_TYPE }, before, limit),
  },
];
const SOURCE_TYPES = DRIVERS.flatMap((d) => d.sourceTypes);
const TRANSIENT = { in: [...RECONCILE_PENDING_TRANSIENT_CODES] };
/** Uma fila por driver, e uma para tudo o que não é do subrazão: ali não há o que procurar fora da bandeja. */
const QUEUES = [
  ...DRIVERS.map((d) => ({ ...d, sourceType: { in: [...d.sourceTypes] } })),
  { name: 'pending_transient' as const, sourceType: { notIn: SOURCE_TYPES }, find: async (): Promise<StuckItem[]> => [] },
];

export interface SubledgerRedriveConfig {
  /** Intervalo do agendador: é também a 1ª espera entre duas tentativas do mesmo item. */
  intervalMs: number;
  graceMs: number;
  maxPerPass: number;
  alertAgeMs: number;
}

/** Env inválida lança (`readMsEnv`); o agendador a lê no `start()`, então o erro aparece ao subir. */
export function readSubledgerRedriveConfig(): SubledgerRedriveConfig {
  return {
    intervalMs: readMsEnv('SUBLEDGER_REDRIVE_INTERVAL_MS', 300_000, 1),
    graceMs: readMsEnv('SUBLEDGER_REDRIVE_GRACE_MS', 120_000, 0),
    maxPerPass: readMsEnv('SUBLEDGER_REDRIVE_MAX_PER_PASS', 50, 2),
    alertAgeMs: readMsEnv('SUBLEDGER_REDRIVE_ALERT_AGE_MS', 3_600_000, 1),
  };
}

export interface SubledgerRedriveDeps {
  config: SubledgerRedriveConfig;
  now: () => Date;
  /** Consultado entre um item e outro: o processo encerrando não começa item novo. */
  shouldStop: () => boolean;
  log: EventLogger;
  alert: (payload: AlertPayload) => void;
}

export interface SubledgerRedriveSummary {
  /** Itens tentados nesta passada. */
  scanned: number;
  resolved: number;
  stillPending: number;
  /** Pendências abertas de motivo permanente, que o job não tenta. */
  skippedPermanent: number;
  /** Transitórias abertas há mais que o limite de idade, e quantas delas alertaram agora. */
  aged: number;
  alerted: number;
  /** Itens que lançaram fora do serviço (banco, escopo). */
  failed: number;
  byDriver: Record<SubledgerRedriveDriver, number>;
}

/**
 * Quem já esperou: 1 intervalo depois da 1ª tentativa, 2 depois da 2ª, 4 depois da 3ª… até 24 h. O meio intervalo de folga evita que o item
 * perca o próprio ciclo por alguns milissegundos.
 */
export function redriveDue(now: Date, intervalMs: number): { OR: { attempts: number | { gte: number }; lastSeenAt: { lte: Date } }[] } {
  const waited = (waitMs: number) => ({ lte: new Date(now.getTime() - (waitMs - intervalMs / 2)) });
  const OR: { attempts: number | { gte: number }; lastSeenAt: { lte: Date } }[] = [];
  let attempts = 1;
  for (let waitMs = intervalMs; waitMs < DAY_MS; waitMs *= 2) OR.push({ attempts: attempts++, lastSeenAt: waited(waitMs) });
  OR.push({ attempts: { gte: attempts }, lastSeenAt: waited(Math.max(DAY_MS, intervalMs)) });
  return { OR };
}

export async function runSubledgerRedrive(deps: Partial<SubledgerRedriveDeps> = {}): Promise<SubledgerRedriveSummary> {
  const config = deps.config ?? readSubledgerRedriveConfig();
  const now = deps.now ?? (() => new Date());
  const shouldStop = deps.shouldStop ?? (() => false);
  const log = deps.log ?? logger;
  const alert = deps.alert ?? sendAlertWebhook;
  const repo = getFactory().getSubledgerRedriveRepository();
  const summary: SubledgerRedriveSummary = {
    scanned: 0,
    resolved: 0,
    stillPending: 0,
    skippedPermanent: 0,
    aged: 0,
    alerted: 0,
    failed: 0,
    byDriver: { ap_cancelling: 0, settlement_in_transit: 0, reverse_direction: 0, jcp_cancelling: 0, pd_cancelling: 0, jcp_pending_post: 0, pd_pending_post: 0, pending_transient: 0 },
  };
  const broken: string[] = [];

  /** Uma tentativa, pelo mesmo caminho do rescan manual. O erro de um item (ou de um dono) não alcança os outros. */
  const attempt = async (driver: SubledgerRedriveDriver, item: StuckItem, pendingId?: string): Promise<void> => {
    const scope = resolveAccountingScopeInternal({ userId: item.userId }, item.unitId);
    summary.scanned += 1;
    summary.byDriver[driver] += 1;
    try {
      const { sourceType, sourceId } = item;
      const capture = { sourceType, sourceId, reasonCode: 'CANCEL_REDRIVE_FAILED', reasonDetail: 'Parado além da carência: a retomada automática assumiu.' };
      const id = pendingId ?? (await repo.tray.registerStuck(scope, capture, now())).id;
      const { stillPending } = await getFactory().getReconcilePendingService().rescan(scope, { unitId: item.unitId, ids: [id] });
      if (stillPending === 0) summary.resolved += 1;
      else summary.stillPending += 1;
    } catch (error) {
      summary.failed += 1;
      log.event('error', 'job.reconcile_item_failed', JOB, { job: JOB, driver, sourceType: item.sourceType, sourceId: item.sourceId, error });
    }
  };

  for (const driver of QUEUES) {
    if (shouldStop()) break;
    try {
      const at = now();
      const tired = { reasonCode: 'FAILED', attempts: { gte: FAILED_MAX_ATTEMPTS } };
      const due = await repo.pending({ sourceType: driver.sourceType, reasonCode: TRANSIENT, NOT: tired, ...redriveDue(at, config.intervalMs) }, config.maxPerPass);
      const found = await driver.find(repo, new Date(at.getTime() - config.graceMs), config.maxPerPass);
      const fresh = found.slice(0, Math.max(Math.ceil(config.maxPerPass / 2), config.maxPerPass - due.length));
      for (const item of fresh) if (!shouldStop()) await attempt(driver.name, item);
      for (const item of due.slice(0, config.maxPerPass - fresh.length)) if (!shouldStop()) await attempt(driver.name, item, item.id);
    } catch (error) {
      broken.push(driver.name);
      log.event('error', 'job.reconcile_item_failed', JOB, { job: JOB, driver: driver.name, error });
    }
  }

  if (!shouldStop()) {
    summary.skippedPermanent = await repo.countPending({ reasonCode: { notIn: TRANSIENT.in } });
    await alertAged(repo, config, now(), alert, summary);
  }
  // Um driver que nem consegue buscar é falha do job, não de um item: sobe depois que os outros terminaram, e o agendador alerta.
  if (broken.length > 0) throw new Error(`Re-drive do subrazão: busca falhou em ${broken.join(', ')}.`);
  return summary;
}

/** 2.5 — dinheiro parado há mais que o limite: um alerta por motivo (com os ids), e o mesmo item só volta a alertar 24 h depois. Sem PII. */
async function alertAged(repo: RedriveRepository, config: SubledgerRedriveConfig, at: Date, alert: (payload: AlertPayload) => void, summary: SubledgerRedriveSummary): Promise<void> {
  const alertedBefore = new Date(at.getTime() - DAY_MS);
  const aged = { reasonCode: TRANSIENT, firstSeenAt: { lt: new Date(at.getTime() - config.alertAgeMs) } };
  summary.aged = await repo.countPending(aged);
  const groups = new Map<string, { sourceType: string; reasonCode: string; sourceIds: string[]; ageMs: number }>();
  for (const item of await repo.pending({ ...aged, OR: [{ alertedAt: null }, { alertedAt: { lt: alertedBefore } }] }, AGED_PER_PASS)) {
    const scope = resolveAccountingScopeInternal({ userId: item.userId }, item.unitId);
    if ((await repo.tray.markAgedAlerted(scope, item, { now: at, alertedBefore })) !== 1) continue;
    const key = `${item.sourceType}|${item.reasonCode}`;
    const group = groups.get(key) ?? { sourceType: item.sourceType, reasonCode: item.reasonCode, sourceIds: [], ageMs: 0 };
    group.sourceIds.push(item.sourceId);
    group.ageMs = Math.max(group.ageMs, at.getTime() - item.firstSeenAt.getTime());
    groups.set(key, group);
    summary.alerted += 1;
  }
  for (const group of groups.values()) alert({ source: 'subledger_redrive', event: 'stuck_item_aged', timestamp: at.toISOString(), ...group });
}
