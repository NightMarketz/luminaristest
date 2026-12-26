import { useCallback, useEffect, useState } from 'react';
import { RowExpandButton } from './RowExpandButton';
import { useTranslation } from 'next-i18next';
import { FiPlusCircle, FiDollarSign, FiXCircle, FiRotateCcw, FiSend, FiList } from 'react-icons/fi';
import {
  accountsReceivableService,
  CHARGEABLE_RECEIVABLE_STATUSES,
  RECEIPT_METHODS,
  type ReceivableWithReceipts,
  type ReceivableReceipt,
  type ReceivableStatus,
  type ReceiptMethod,
  type ReceiptRecordMethod,
} from '../../../lib/services/accountsReceivable.service';
import { accountingService, type Account } from '../../../lib/services/accounting.service';
import { counterpartiesService, type Counterparty } from '../../../lib/services/counterparties.service';
import { paymentAccountsService } from '../../../lib/services/paymentAccounts.service';
import { collectionChargesService } from '../../../lib/services/collectionCharges.service';
import type { PayerInput } from '@/types/contracts/accounting/CollectionChargeDto.gen';
import { Modal } from '../../../components/ui/Modal';
import { CreateReceivableModal } from './CreateReceivableModal';
import { ChargeReceivableModal, type ChargeTarget } from './ChargeReceivableModal';
import { ReceivableChargesDrawer } from './ReceivableChargesDrawer';
import { SufferedWithholdingFields } from './SufferedWithholdingFields';
import { useSufferedWithholdings } from '../hooks/useSufferedWithholdings';
import { SubledgerFilterBar, type SubledgerFilterValue } from './SubledgerFilterBar';
import { StandardPagination } from '../../dashboard/shared/components/StandardPagination';
import { formatCents } from '../lib/formatCents';
import { formatDate, scopeToday } from '../lib/formatDate';
import { resolveErrorWithCode } from '../lib/resolveError';
import { buildWithholdings, type WithholdingRow } from '../lib/sufferedWithholding';
import { formatCentsStr } from '../lib/taxAssessmentGrid';
import { useAccountingT } from '../lib/useAccountingT';
import { useLatestCallback, useLatestRequest } from '../../../lib/hooks/useLatestRequest';

// ── helpers ──────────────────────────────────────────────────────────────────

// Server-side page size (FRENTE 5 fix — was a single capped page of 200, silently
// dropping data past the backend max; ListReceivablesQuerySchema caps `limit` at 200
// but `total` comes back on every page so StandardPagination has what it needs).
const RECEIVABLES_PER_PAGE = 50;

/** RETENCOES-FONTE item 27: o que os clientes retiveram no mês (data do recebimento), por imposto e com cada comprovante. */
export function SufferedWithholdingSummary({ unitId }: { unitId: string }) {
  const { t } = useAccountingT();
  const [month, setMonth] = useState(() => scopeToday().slice(0, 7));
  const { totals, error } = useSufferedWithholdings(unitId, month, t('contasAReceber.withheldSummary.error', 'Erro ao carregar os impostos retidos.'));

  return (
    <section className="space-y-3 rounded-2xl border border-neutral-800 bg-neutral-900/50 p-4" aria-label={t('contasAReceber.withheldSummary.title', 'Impostos retidos pelos clientes')}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-neutral-200">{t('contasAReceber.withheldSummary.title', 'Impostos retidos pelos clientes')}</h3>
          <p className="text-xs text-neutral-500">{t('contasAReceber.withheldSummary.subtitle', 'Vale o mês em que o dinheiro foi recebido. O estorno entra negativo no mês do estorno.')}</p>
        </div>
        <input
          type="month"
          aria-label={t('contasAReceber.withheldSummary.month', 'Mês')}
          value={month}
          onChange={(e) => setMonth(e.target.value)}
          className="rounded-xl border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-neutral-100 focus:border-emerald-500 focus:outline-none"
        />
      </div>
      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
      {!error && month && !totals && <p className="text-sm text-neutral-500">{t('contasAReceber.withheldSummary.loading', 'Carregando…')}</p>}
      {totals?.length === 0 && <p className="text-sm text-neutral-500">{t('contasAReceber.withheldSummary.empty', 'Nenhum imposto retido neste mês.')}</p>}
      {totals?.map((s) => (
        <details key={s.tributo} className="rounded-xl border border-neutral-800 px-3 py-2 text-sm">
          <summary className="cursor-pointer text-neutral-200">
            <span className="font-medium">{s.tributo}</span>
            <span className="ml-3 tabular-nums">{formatCentsStr(s.totalCents)}</span>
            <span className="ml-3 text-xs text-neutral-500">{t('contasAReceber.withheldSummary.count', 'Lançamentos: {{total}}', { total: s.linhas })}</span>
          </summary>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-xs text-neutral-300">
              <thead>
                <tr className="text-left text-neutral-500">
                  <th className="py-1 pr-3 font-medium">{t('contasAReceber.withheldSummary.received', 'Recebido em')}</th>
                  <th className="py-1 pr-3 font-medium">{t('contasAReceber.withheldSummary.customer', 'Cliente')}</th>
                  <th className="py-1 pr-3 font-medium">{t('contasAReceber.withheldSummary.invoice', 'Título')}</th>
                  <th className="py-1 pr-3 font-medium">{t('contasAReceber.withheldSummary.document', 'Comprovante')}</th>
                  <th className="py-1 text-right font-medium">{t('contasAReceber.withheldSummary.amount', 'Retido')}</th>
                </tr>
              </thead>
              <tbody>
                {s.documentos.map((d, i) => (
                  <tr key={`${d.receivableId}-${i}`} className="border-t border-neutral-800">
                    <td className="py-1 pr-3">
                      {formatDate(d.recebimento)}
                      {d.estorno && <span className="block text-red-300">{t('contasAReceber.withheldSummary.reversed', 'Estornado em')} {formatDate(d.estorno)}</span>}
                    </td>
                    <td className="py-1 pr-3">{d.cliente || '—'}</td>
                    <td className="py-1 pr-3">{d.titulo ?? '—'}</td>
                    <td className="py-1 pr-3">{d.documento ?? '—'}</td>
                    <td className="py-1 text-right tabular-nums">{formatCentsStr(d.amountCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      ))}
    </section>
  );
}


// ── status badge ─────────────────────────────────────────────────────────────

const STATUS_LABEL: Record<ReceivableStatus, string> = {
  OPEN: 'Em aberto',
  PARTIALLY_RECEIVED: 'Recebida em parte',
  RECEIVING: 'Em recebimento',
  RECEIVED: 'Recebida',
  CANCELLED: 'Cancelada',
};

const STATUS_CLASS: Record<ReceivableStatus, string> = {
  OPEN: 'bg-amber-900/40 text-amber-300',
  PARTIALLY_RECEIVED: 'bg-sky-900/40 text-sky-300',
  RECEIVING: 'bg-blue-900/40 text-blue-300',
  RECEIVED: 'bg-emerald-900/40 text-emerald-300',
  CANCELLED: 'bg-neutral-700/60 text-neutral-300',
};

function StatusBadge({ status }: { status: ReceivableStatus }) {
  const { t } = useTranslation('accounting');
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_CLASS[status] ?? 'bg-neutral-700/50 text-neutral-400'}`}
    >
      {t('contasAReceber.status.' + status, STATUS_LABEL[status] ?? status)}
    </span>
  );
}

// ── receipts drawer ──────────────────────────────────────────────────────────

/** Rótulo do método gravado (SOT F-02.2): `ProviderBalance` e `SplitPayment` vêm do servidor, não do modal. */
const RECEIPT_METHOD_LABEL: Partial<Record<ReceiptRecordMethod, string>> = {
  Cash: 'Dinheiro',
  ProviderBalance: 'Saldo no provedor',
  SplitPayment: 'Split payment (IBS/CBS)',
  NONE: 'Retenção (sem entrada de caixa)',
};

function ReceiptsDrawer({ receivable }: { receivable: ReceivableWithReceipts }) {
  const { t } = useTranslation('accounting');
  return (
    <tr>
      <td colSpan={8} className="bg-neutral-950/60 px-6 pb-3 pt-1">
        <table className="w-full text-xs">
          <thead>
            <tr className="text-left text-neutral-500">
              <th className="py-1 pr-4 font-medium">{t('contasAReceber.receipts.date', 'Recebido em')}</th>
              <th className="py-1 pr-4 font-medium">{t('contasAReceber.receipts.method', 'Forma')}</th>
              <th className="py-1 pr-4 text-right font-medium">{t('contasAReceber.receipts.amount', 'Valor')}</th>
              <th className="py-1 font-medium">{t('contasAReceber.receipts.status', 'Situação')}</th>
            </tr>
          </thead>
          <tbody>
            {receivable.receipts.map((r) => (
              <tr key={r.id} className="border-t border-neutral-800/50">
                <td className="py-1 pr-4 tabular-nums text-neutral-300">{formatDate(r.receivedAt)}</td>
                <td className="py-1 pr-4 text-neutral-300">
                  {t('contasAReceber.actionModal.method.' + r.method, RECEIPT_METHOD_LABEL[r.method] ?? r.method)}
                </td>
                <td className="py-1 pr-4 text-right tabular-nums text-neutral-300">{formatCents(r.amountCents)}</td>
                <td className="py-1 text-neutral-400">
                  {r.status === 'ACTIVE'
                    ? t('contasAReceber.receipts.active', 'Ativo')
                    : t('contasAReceber.receipts.cancelled', 'Cancelado')}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </td>
    </tr>
  );
}

// ── row ──────────────────────────────────────────────────────────────────────

interface RowProps {
  receivable: ReceivableWithReceipts;
  onReceive: (r: ReceivableWithReceipts) => void;
  onCancel: (r: ReceivableWithReceipts) => void;
  onUndoReceipt: (r: ReceivableWithReceipts, receipt: ReceivableReceipt) => void;
  /**
   * Botão "Cobrar" (FE-INCR-PAYMENT-PROVIDER itens 11, 13 e 20): `hidden` depois de um 403 na sugestão do pagador
   * (quem só lê); `disabled` sem conta Mercado Pago ACTIVE na unidade; `enabled` também quando a leitura das contas
   * deu 403 — aí o 409 do BE decide.
   */
  chargeState: 'enabled' | 'disabled' | 'hidden';
  onCharge: (r: ReceivableWithReceipts) => void;
  /** Cobranças do título (item 16) — carregadas só ao abrir (F-FE-COB-3 a). */
  chargesOpen: boolean;
  onToggleCharges: (r: ReceivableWithReceipts) => void;
  unitId: string;
}

function ReceivableRow({ receivable, onReceive, onCancel, onUndoReceipt, chargeState, onCharge, chargesOpen, onToggleCharges, unitId }: RowProps) {
  const { t } = useTranslation('accounting');
  const [expanded, setExpanded] = useState(false);
  const hasReceipts = receivable.receipts.length > 0;
  // A retenção sai junto com o recebimento que a trouxe; sozinha o BE recusa (RETENCAO_ESTORNO_PELA_ORIGEM).
  const activeReceipt = receivable.receipts.find((r) => r.status === 'ACTIVE' && r.kind !== 'WITHHOLDING') ?? null;

  const btnBase =
    'inline-flex items-center gap-1.5 rounded-xl border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs font-medium transition-colors';

  return (
    <>
      <tr
        className={`border-b border-neutral-800/60 transition-colors last:border-0 ${hasReceipts ? 'cursor-pointer hover:bg-neutral-800/30' : ''}`}
        onClick={() => hasReceipts && setExpanded((v) => !v)}
      >
        <td className="w-8 px-3 py-2.5 text-neutral-500">
          {hasReceipts ? <RowExpandButton expanded={expanded} onToggle={() => setExpanded((v) => !v)} label={t('contasAReceber.col.expand', 'Expandir')} /> : null}
        </td>
        <td className="px-4 py-2.5 text-neutral-100">
          <span className="line-clamp-1 font-medium">{receivable.customerName}</span>
          {receivable.documentNumber && (
            <span className="block font-mono text-xs text-neutral-500">{receivable.documentNumber}</span>
          )}
        </td>
        <td className="max-w-xs px-4 py-2.5 text-neutral-300">
          <span className="line-clamp-1">{receivable.description}</span>
        </td>
        <td className="px-4 py-2.5 tabular-nums text-neutral-300">{formatDate(receivable.dueDate)}</td>
        <td className="px-4 py-2.5 text-right tabular-nums text-neutral-100">{formatCents(receivable.amountCents)}</td>
        <td className="px-4 py-2.5">
          <StatusBadge status={receivable.status} />
        </td>
        <td className="px-4 py-2.5" onClick={(e) => e.stopPropagation()}>
          <div className="flex items-center gap-2">
            {receivable.status === 'OPEN' && (
              <>
                <button
                  onClick={() => onReceive(receivable)}
                  title={t('contasAReceber.action.receiveTitle', 'Registrar recebimento')}
                  className={`${btnBase} text-emerald-300 hover:border-emerald-600 hover:bg-emerald-900/30`}
                >
                  <FiDollarSign size={12} />
                  {t('contasAReceber.action.receive', 'Receber')}
                </button>
                <button
                  onClick={() => onCancel(receivable)}
                  title={t('contasAReceber.action.cancelTitle', 'Cancelar a conta')}
                  className={`${btnBase} text-neutral-300 hover:border-red-700 hover:bg-red-900/30 hover:text-red-300`}
                >
                  <FiXCircle size={12} />
                  {t('contasAReceber.action.cancel', 'Cancelar')}
                </button>
              </>
            )}
            {receivable.status === 'RECEIVED' && activeReceipt && (
              <button
                onClick={() => onUndoReceipt(receivable, activeReceipt)}
                title={t('contasAReceber.action.undoTitle', 'Desfazer o recebimento (reabre a conta)')}
                className={`${btnBase} text-neutral-300 hover:border-amber-700 hover:bg-amber-900/30 hover:text-amber-300`}
              >
                <FiRotateCcw size={12} />
                {t('contasAReceber.action.undo', 'Desfazer recebimento')}
              </button>
            )}
            {receivable.status === 'RECEIVING' && (
              <span className="text-xs text-neutral-500">{t('contasAReceber.action.receiving', 'Processando…')}</span>
            )}
            {chargeState !== 'hidden' && CHARGEABLE_RECEIVABLE_STATUSES.includes(receivable.status) && (
              <button
                onClick={() => onCharge(receivable)}
                disabled={chargeState === 'disabled'}
                title={
                  chargeState === 'disabled'
                    ? t('contasAReceber.action.chargeDisabled', 'Sem conta Mercado Pago ativa nesta unidade — cadastre na aba Cobrança.')
                    : t('contasAReceber.action.chargeTitle', 'Emitir cobrança Pix ou boleto pelo Mercado Pago')
                }
                className={`${btnBase} text-sky-300 hover:border-sky-600 hover:bg-sky-900/30 disabled:cursor-not-allowed disabled:opacity-40`}
              >
                <FiSend size={12} />
                {t('contasAReceber.action.charge', 'Cobrar')}
              </button>
            )}
            <button
              onClick={() => onToggleCharges(receivable)}
              aria-expanded={chargesOpen}
              title={t('contasAReceber.action.chargesTitle', 'Ver as cobranças emitidas para este título')}
              className={`${btnBase} text-neutral-300 hover:bg-neutral-700`}
            >
              <FiList size={12} />
              {t('contasAReceber.action.charges', 'Cobranças')}
            </button>
          </div>
        </td>
      </tr>
      {expanded && hasReceipts && <ReceiptsDrawer receivable={receivable} />}
      {chargesOpen && (
        <ReceivableChargesDrawer
          unitId={unitId}
          receivableId={receivable.id}
          receivableOpen={receivable.status !== 'RECEIVED' && receivable.status !== 'CANCELLED'}
          colSpan={7}
        />
      )}
    </>
  );
}

// ── action modal state ───────────────────────────────────────────────────────

type ActionState =
  | { type: 'receive'; receivable: ReceivableWithReceipts }
  | { type: 'cancelReceivable'; receivable: ReceivableWithReceipts }
  | { type: 'cancelReceipt'; receivable: ReceivableWithReceipts; receipt: ReceivableReceipt }
  | null;

/** Primeira data aceita no estorno: a do lançamento que ele desfaz (título ou recebimento). */
function minReversalDate(action: ActionState): string | undefined {
  if (action?.type === 'cancelReceivable') return action.receivable.issueDate.slice(0, 10);
  if (action?.type === 'cancelReceipt') return action.receipt.receivedAt.slice(0, 10);
  return undefined;
}

// ── props ────────────────────────────────────────────────────────────────────

interface AccountsReceivablePanelProps {
  unitId: string;
  /** Refetch the trial balance after any ledger-affecting write. */
  onLedgerChange?: () => void;
  /** Navigate to the Períodos tab (period-closed guidance). */
  onNavigateToPeriods?: () => void;
  /** Navigate to the Contrapartes tab (from the create modal when none is registered). */
  onNavigateToCounterparties?: () => void;
  /**
   * Optional SEED for the filter bar's initial value (F-AGING-5(b) — cross-navigation from
   * AgingPanel). Read ONLY once, as the `useState` initializer — a later change to this prop
   * does NOT re-apply the filter (no `useEffect` syncing it), so a caller must remount this
   * component (new key, or unmount/mount via conditional render) for a new seed to take effect.
   * Callers that never pass it get today's behavior unchanged (`{}`).
   */
  initialFilters?: SubledgerFilterValue;
  /** Atalho para a aba Cobrança (conta do provedor) — dicas do modal "Cobrar título" (item 15). */
  onNavigateToCobranca?: () => void;
  /**
   * SEED de uso único (molde do `initialFilters`): o título cujo drawer de cobranças abre na montagem — o link da lista
   * global da aba Cobrança (FE-INCR-PAYMENT-PROVIDER-EMENDA-1 16b; D-2026-10-29-F5-16B-E-P-RET-4 item 2).
   */
  initialChargesReceivableId?: string;
}

// ── main ─────────────────────────────────────────────────────────────────────

/**
 * AccountsReceivablePanel — list of Contas a Receber for a business unit. Create books
 * the recognition posting; per-row commands (receive / cancel / undo receipt) each post
 * to the ledger via the AR command endpoints and refetch the trial balance.
 */
export function AccountsReceivablePanel({ unitId, onLedgerChange, onNavigateToPeriods, onNavigateToCounterparties, initialFilters, onNavigateToCobranca, initialChargesReceivableId }: AccountsReceivablePanelProps) {
  // `t` para renderizar, `tRef.current` dentro do fetch — ver `../lib/useAccountingT`.
  const { t, tRef } = useAccountingT();
  const [receivables, setReceivables] = useState<ReceivableWithReceipts[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // filters (BE-INCR-SUBLEDGER-FILTERS / C4) — controlled by SubledgerFilterBar. `initialFilters`
  // (F-AGING-5(b)) seeds the initial value ONLY — the lazy initializer runs once at mount.
  const [filters, setFilters] = useState<SubledgerFilterValue>(() => initialFilters ?? {});

  // create modal
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isWithheldOpen, setIsWithheldOpen] = useState(false);
  const [revenueAccounts, setRevenueAccounts] = useState<Account[]>([]);
  const [counterparties, setCounterparties] = useState<Counterparty[]>([]);

  // action modal (receive / cancel receivable / cancel receipt)
  const [action, setAction] = useState<ActionState>(null);
  const [actionDate, setActionDate] = useState<string>(scopeToday);
  const [method, setMethod] = useState<ReceiptMethod>('Pix');
  const [withheld, setWithheld] = useState<WithholdingRow[]>([]);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionPeriodError, setActionPeriodError] = useState(false);
  // Item 18: 409 `receivable_has_live_charge` no cancelamento do título ⇒ atalho para as cobranças.
  const [actionLiveCharge, setActionLiveCharge] = useState(false);

  // ── cobrança por provedor (FE-INCR-PAYMENT-PROVIDER PR-2) ─────────────────────
  // Item 20: `true`/`false` = há/não há conta ACTIVE; `null` = não deu para saber (403 ou erro) ⇒ botão habilitado.
  const [hasActiveAccount, setHasActiveAccount] = useState<boolean | null>(null);
  // Item 13: 403 na sugestão do pagador ⇒ quem só lê não vê mais o botão.
  const [canCharge, setCanCharge] = useState(true);
  const [chargeTarget, setChargeTarget] = useState<ChargeTarget | null>(null);
  const [chargeSuggestion, setChargeSuggestion] = useState<Partial<PayerInput>>({});
  const [chargesOpenId, setChargesOpenId] = useState<string | null>(() => initialChargesReceivableId ?? null);
  // Remonta o drawer aberto depois de emitir (a lista dele é lida ao montar).
  const [chargesVersion, setChargesVersion] = useState(0);

  const beginReceivables = useLatestRequest();
  // ── fetch ──────────────────────────────────────────────────────────────────
  const fetchReceivables = useCallback(() => {
    if (!unitId) return Promise.resolve();
    const isCurrent = beginReceivables();
    return accountsReceivableService
      .listReceivables({
        unitId,
        page,
        limit: RECEIVABLES_PER_PAGE,
        counterpartyId: filters.counterpartyId,
        dueFrom: filters.dueFrom,
        dueTo: filters.dueTo,
        q: filters.q,
        overdue: filters.overdue,
      })
      .then((result) => {
        if (!isCurrent()) return;
        setReceivables(result.receivables);
        setTotal(result.total);
      })
      .catch((err: unknown) => {
        if (!isCurrent()) return;
        setError(resolveErrorWithCode(err, tRef.current('contasAReceber.error.load', 'Erro ao carregar as contas a receber.')).message);
      })
      .finally(() => {
        if (isCurrent()) setLoading(false);
      });
  }, [unitId, tRef, filters, page, beginReceivables]);
  // Recorte novo (as mesmas entradas do carregador): liga o "carregando" e limpa o erro já no render.
  const [seenLoad, setSeenLoad] = useState<{ unitId: typeof unitId; filters: typeof filters; page: typeof page } | null>(null);
  if (seenLoad?.unitId !== unitId || seenLoad?.filters !== filters || seenLoad?.page !== page) {
    setSeenLoad({ unitId, filters, page });
    if (unitId) {
      setLoading(true);
      setError(null);
    }
  }

  useEffect(() => {
    void fetchReceivables();
  }, [fetchReceivables]);
  const refetchReceivables = useLatestCallback(() => {
    if (unitId) {
      setLoading(true);
      setError(null);
    }
    return fetchReceivables();
  });

  const beginCounterparties = useLatestRequest();
  // Customers feed both the filter bar's counterparty select and the create modal;
  // a failed fetch must not block either — falls back to an empty list.
  const fetchCounterparties = useCallback(() => {
    if (!unitId) return;
    const isCurrent = beginCounterparties();
    counterpartiesService
      .listCounterparties({ unitId, type: 'CUSTOMER' })
      .then((list) => {
        if (isCurrent()) setCounterparties(list);
      })
      .catch(() => {
        if (isCurrent()) setCounterparties([]);
      });
  }, [unitId, beginCounterparties]);

  useEffect(() => {
    fetchCounterparties();
  }, [fetchCounterparties]);

  // Item 20: lida uma vez por montagem do painel. O BE continua sendo a autoridade (409 do item 15).
  useEffect(() => {
    let active = true;
    paymentAccountsService
      .list(unitId, { silent: true })
      .then((list) => {
        if (active) setHasActiveAccount(list.some((a) => a.status === 'ACTIVE'));
      })
      .catch(() => {
        if (active) setHasActiveAccount(null);
      });
    return () => {
      active = false;
    };
  }, [unitId]);

  async function openCharge(r: ReceivableWithReceipts) {
    let suggestion: Partial<PayerInput> = {};
    try {
      suggestion = await collectionChargesService.payerSuggestion(r.id, unitId);
    } catch (err: unknown) {
      if ((err as { status?: number })?.status === 403) {
        setCanCharge(false);
        return;
      }
      suggestion = {}; // erro na sugestão ⇒ formulário vazio, sem bloquear (item 13)
    }
    setChargeSuggestion(suggestion);
    setChargeTarget({
      id: r.id,
      customerName: r.customerName,
      description: r.description,
      openCents: r.remainingCents,
    });
  }

  function toggleCharges(r: ReceivableWithReceipts) {
    setChargesOpenId((cur) => (cur === r.id ? null : r.id));
  }

  const chargeState: RowProps['chargeState'] = !canCharge ? 'hidden' : hasActiveAccount === false ? 'disabled' : 'enabled';

  // ── create ─────────────────────────────────────────────────────────────────
  function openCreate() {
    if (!unitId) return;
    accountingService
      .getAccounts(unitId)
      .then((r) => setRevenueAccounts(r.accounts.filter((a) => a.nature === 'Revenue' && a.acceptsEntries)))
      .catch(() => setRevenueAccounts([]))
      .finally(() => setIsCreateOpen(true));
  }

  // ── action open helpers ──────────────────────────────────────────────────────
  function openAction(next: ActionState) {
    const hoje = scopeToday();
    const minimo = minReversalDate(next) ?? '';
    setActionDate(hoje < minimo ? minimo : hoje);
    setMethod('Pix');
    setWithheld([]);
    setReason('');
    setActionError(null);
    setActionPeriodError(false);
    setActionLiveCharge(false);
    setAction(next);
  }

  function closeAction() {
    if (busy) return;
    setAction(null);
    setActionError(null);
    setActionPeriodError(false);
    setActionLiveCharge(false);
  }

  // Vazio ⇒ caixa = saldo inteiro, como antes.
  const received = buildWithholdings(withheld, action?.type === 'receive' ? action.receivable.remainingCents : 0);

  // ── run the selected action ──────────────────────────────────────────────────
  async function runAction() {
    if (!action) return;
    if (action.type === 'receive' && received.error) {
      setActionPeriodError(false);
      setActionError(
        received.error === 'withholdingExceeds'
          ? t('contasAReceber.error.withholdingExceeds', 'O imposto retido precisa ser menor que o saldo da conta.')
          : t('contasAReceber.error.withholdingIncomplete', 'Informe o valor e o número do comprovante de cada imposto retido.'),
      );
      return;
    }
    setBusy(true);
    setActionError(null);
    setActionPeriodError(false);
    setActionLiveCharge(false);
    try {
      if (action.type === 'receive') {
        await accountsReceivableService.registerReceipt(action.receivable.id, {
          unitId,
          method,
          receivedAt: actionDate,
          amountCents: received.cashCents,
          ...(received.withholdings.length > 0 ? { withholdings: received.withholdings } : {}),
        });
      } else if (action.type === 'cancelReceivable') {
        await accountsReceivableService.cancelReceivable(action.receivable.id, {
          unitId,
          reversalDate: actionDate,
          reason: reason.trim() || undefined,
        });
      } else {
        await accountsReceivableService.cancelReceipt(action.receivable.id, action.receipt.id, {
          unitId,
          reversalDate: actionDate,
          reason: reason.trim() || undefined,
        });
      }
      setAction(null);
      await refetchReceivables();
      onLedgerChange?.();
    } catch (err: unknown) {
      const { message, code } = resolveErrorWithCode(err, t('contasAReceber.error.action', 'Não foi possível concluir a operação.'));
      if (code === 'ACCOUNTING_PERIOD_NOT_OPEN') setActionPeriodError(true);
      if (code === 'receivable_has_live_charge') {
        setActionLiveCharge(true);
        setActionError(t('contasAReceber.error.liveCharge', 'Cancele a cobrança do título antes.'));
      } else if (code === 'CONTA_RETENCAO_NAO_CONFIGURADA') {
        setActionError(t('contasAReceber.error.withholdingAccount', 'Escolha as contas de retenções a conciliar no Perfil fiscal antes de registrar o imposto retido.'));
      } else if (code === 'RETENCAO_SEM_PARAMETRO_VIGENTE') {
        setActionError(t('contasAReceber.error.withholdingNotInForce', 'Um dos impostos informados não tem retenção em vigor na data do recebimento. Confira a data e o comprovante.'));
      } else {
        setActionError(message);
      }
    } finally {
      setBusy(false);
    }
  }

  // ── action modal copy (per type) ─────────────────────────────────────────────
  const isReceive = action?.type === 'receive';
  const modalTheme = isReceive ? 'bg-emerald-600' : 'bg-red-600';
  const confirmBtnClass = isReceive
    ? 'bg-emerald-600 hover:bg-emerald-500'
    : 'bg-red-700 hover:bg-red-600';
  const dateLabel = isReceive
    ? t('contasAReceber.actionModal.receivedAtLabel', 'Data do recebimento')
    : t('contasAReceber.actionModal.reversalDateLabel', 'Data da reversão');

  let modalTitle = '';
  let confirmLabel = '';
  let busyLabel = '';
  if (action?.type === 'receive') {
    modalTitle = t('contasAReceber.actionModal.receiveTitle', 'Registrar recebimento');
    confirmLabel = t('contasAReceber.actionModal.receiveConfirm', 'Confirmar recebimento');
    busyLabel = t('contasAReceber.actionModal.receiving', 'Registrando…');
  } else if (action?.type === 'cancelReceivable') {
    modalTitle = t('contasAReceber.actionModal.cancelTitle', 'Cancelar conta a receber');
    confirmLabel = t('contasAReceber.actionModal.cancelConfirm', 'Confirmar cancelamento');
    busyLabel = t('contasAReceber.actionModal.cancelling', 'Cancelando…');
  } else if (action?.type === 'cancelReceipt') {
    modalTitle = t('contasAReceber.actionModal.undoTitle', 'Desfazer recebimento');
    confirmLabel = t('contasAReceber.actionModal.undoConfirm', 'Confirmar');
    busyLabel = t('contasAReceber.actionModal.undoing', 'Desfazendo…');
  }

  // ── render ───────────────────────────────────────────────────────────────────
  return (
    <div className="space-y-4">
      {/* Header row: title + new button */}
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-neutral-200">{t('contasAReceber.heading', 'Contas a Receber')}</h2>
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-expanded={isWithheldOpen}
            onClick={() => setIsWithheldOpen((o) => !o)}
            className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 px-4 py-2 text-sm text-neutral-200 transition-colors hover:bg-neutral-800"
          >
            <FiList size={16} />
            {t('contasAReceber.withheldSummary.open', 'Impostos retidos')}
          </button>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-500 active:bg-emerald-700"
          >
            <FiPlusCircle size={16} />
            {t('contasAReceber.newReceivable', 'Nova Conta')}
          </button>
        </div>
      </div>
      {isWithheldOpen && <SufferedWithholdingSummary unitId={unitId} />}

      {/* Filters (BE-INCR-SUBLEDGER-FILTERS / C4) */}
      <SubledgerFilterBar
        value={filters}
        onChange={(next) => {
          setFilters(next);
          // A new filter changes the result set — stay on a stale page number and the
          // user can land on an empty "page 3" of a 1-page result.
          setPage(1);
        }}
        counterpartyOptions={counterparties}
        t={t}
      />

      {/* Error banner */}
      {error && (
        <div className="rounded-xl border border-red-900/50 bg-red-950/30 px-4 py-3 text-sm text-red-300">{error}</div>
      )}

      {/* Loading */}
      {loading && (
        <div className="py-16 text-center text-neutral-400">{t('contasAReceber.loading', 'Carregando contas a receber…')}</div>
      )}

      {/* Empty */}
      {!loading && receivables.length === 0 && !error && (
        <div className="py-16 text-center text-neutral-500">
          {t('contasAReceber.empty', 'Nenhuma conta a receber registrada nesta unidade ainda.')}
        </div>
      )}

      {/* Table */}
      {!loading && receivables.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-neutral-800 bg-neutral-900/50">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-neutral-800 text-left text-neutral-400">
                <th className="w-8 px-3 py-3" aria-label={t('contasAReceber.col.expand', 'Expandir')} />
                <th className="px-4 py-3 font-medium">{t('contasAReceber.col.customer', 'Cliente')}</th>
                <th className="px-4 py-3 font-medium">{t('contasAReceber.col.description', 'Descrição')}</th>
                <th className="px-4 py-3 font-medium">{t('contasAReceber.col.dueDate', 'Vencimento')}</th>
                <th className="px-4 py-3 text-right font-medium">{t('contasAReceber.col.amount', 'Valor')}</th>
                <th className="px-4 py-3 font-medium">{t('contasAReceber.col.status', 'Status')}</th>
                <th className="px-4 py-3 font-medium">{t('contasAReceber.col.actions', 'Ações')}</th>
              </tr>
            </thead>
            <tbody>
              {receivables.map((r) => (
                <ReceivableRow
                  key={`${r.id}-${chargesOpenId === r.id ? chargesVersion : 0}`}
                  receivable={r}
                  onReceive={(re) => openAction({ type: 'receive', receivable: re })}
                  onCancel={(re) => openAction({ type: 'cancelReceivable', receivable: re })}
                  onUndoReceipt={(re, receipt) => openAction({ type: 'cancelReceipt', receivable: re, receipt })}
                  chargeState={chargeState}
                  onCharge={(re) => void openCharge(re)}
                  chargesOpen={chargesOpenId === r.id}
                  onToggleCharges={toggleCharges}
                  unitId={unitId}
                />
              ))}
            </tbody>
          </table>
          <StandardPagination
            currentPage={page}
            totalPages={Math.max(1, Math.ceil(total / RECEIVABLES_PER_PAGE))}
            totalItems={total}
            itemsPerPage={RECEIVABLES_PER_PAGE}
            onPageChange={setPage}
            scrollToTop={false}
          />
        </div>
      )}

      {/* Create modal */}
      <CreateReceivableModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        unitId={unitId}
        revenueAccounts={revenueAccounts}
        counterparties={counterparties}
        onSuccess={() => {
          setIsCreateOpen(false);
          void refetchReceivables();
          onLedgerChange?.();
        }}
        onNavigateToPeriods={onNavigateToPeriods}
        onNavigateToCounterparties={onNavigateToCounterparties}
      />

      {/* Cobrar título (itens 12–15). Emitir ou cancelar cobrança NÃO chama onLedgerChange (item 21, P2-8). */}
      <ChargeReceivableModal
        isOpen={!!chargeTarget}
        onClose={() => {
          setChargeTarget(null);
          setChargesVersion((v) => v + 1);
        }}
        unitId={unitId}
        receivable={chargeTarget}
        suggestion={chargeSuggestion}
        onNavigateToCobranca={onNavigateToCobranca}
        onShowCharges={(id) => {
          setChargeTarget(null);
          setChargesOpenId(id);
          setChargesVersion((v) => v + 1);
        }}
      />

      {/* Action modal (receive / cancel / undo) */}
      <Modal
        isOpen={!!action}
        onClose={closeAction}
        title={modalTitle}
        themeColor={modalTheme}
        maxWidth="max-w-lg"
        footer={
          <>
            <button
              onClick={closeAction}
              disabled={busy}
              className="rounded-xl border border-neutral-700 bg-neutral-800 px-4 py-2 text-sm font-medium text-neutral-300 transition-colors hover:bg-neutral-700 disabled:opacity-50"
            >
              {t('contasAReceber.actionModal.cancel', 'Voltar')}
            </button>
            <button
              onClick={() => void runAction()}
              disabled={busy}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium text-white transition-colors disabled:opacity-50 ${confirmBtnClass}`}
            >
              {busy ? (
                <>
                  <span className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                  {busyLabel}
                </>
              ) : (
                confirmLabel
              )}
            </button>
          </>
        }
      >
        <div className="space-y-4 px-6 py-5 text-sm text-neutral-300">
          {action && (
            <p>
              <span className="font-semibold text-neutral-100">{action.receivable.customerName}</span>
              {' — '}
              {action.receivable.description}
              {' · '}
              <span className="tabular-nums text-neutral-100">{formatCents(action.receivable.amountCents)}</span>
            </p>
          )}

          {/* Method (receive only) */}
          {isReceive && (
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold uppercase tracking-widest text-neutral-400">
                {t('contasAReceber.actionModal.methodLabel', 'Forma de recebimento')}
              </label>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value as ReceiptMethod)}
                className="rounded-xl border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-neutral-100 focus:border-emerald-500 focus:outline-none"
              >
                {RECEIPT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {t('contasAReceber.actionModal.method.' + m, m === 'Cash' ? 'Dinheiro' : m)}
                  </option>
                ))}
              </select>
            </div>
          )}

          {isReceive && (
            <SufferedWithholdingFields rows={withheld} onChange={setWithheld} totalCents={received.totalCents} cashCents={received.cashCents} />
          )}

          {/* Date */}
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold uppercase tracking-widest text-neutral-400">{dateLabel}</label>
            <input
              type="date"
              value={actionDate}
              min={minReversalDate(action)}
              onChange={(e) => setActionDate(e.target.value)}
              className={`rounded-xl border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-neutral-100 focus:outline-none ${isReceive ? 'focus:border-emerald-500' : 'focus:border-red-500'}`}
            />
          </div>

          {/* Reason (cancels only) */}
          {!isReceive && action && (
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold uppercase tracking-widest text-neutral-400">
                {t('contasAReceber.actionModal.reasonLabel', 'Motivo')}
                <span className="ml-1 normal-case text-neutral-600">{t('contasAReceber.createModal.optional', '(opcional)')}</span>
              </label>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="rounded-xl border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-neutral-100 focus:border-red-500 focus:outline-none"
              />
            </div>
          )}

          {/* Contextual note */}
          {isReceive && (
            <p className="text-neutral-400">
              {received.totalCents > 0
                ? t('contasAReceber.actionModal.receiveNoteWithheld', 'Será lançado D Banco pelo valor líquido e D Retenções a conciliar pelo imposto retido / C Clientes pelo saldo integral. Recebimento parcial não é suportado.')
                : t('contasAReceber.actionModal.receiveNote', 'Será lançado D Banco / C Clientes pelo saldo integral. Recebimento parcial não é suportado.')}
            </p>
          )}
          {action?.type === 'cancelReceivable' && (
            <p className="text-neutral-400">
              {t('contasAReceber.actionModal.cancelNote', 'O lançamento de reconhecimento será estornado na data acima. Esta ação não pode ser desfeita.')}
            </p>
          )}
          {action?.type === 'cancelReceipt' && (
            <p className="text-neutral-400">
              {t('contasAReceber.actionModal.undoNote', 'O recebimento será estornado e a conta voltará para “Em aberto”.')}
            </p>
          )}

          {/* Error */}
          {actionError && (
            <div className="rounded-xl border border-red-900/50 bg-red-950/30 px-3 py-2 text-xs text-red-300">
              {actionError}
              {actionLiveCharge && action && (
                <>
                  {' '}
                  <button
                    type="button"
                    onClick={() => { const id = action.receivable.id; setAction(null); setChargesOpenId(id); }}
                    className="underline hover:text-red-200"
                  >
                    {t('contasAReceber.viewCharges', 'Ver cobranças do título')}
                  </button>
                </>
              )}
              {actionPeriodError && onNavigateToPeriods && (
                <>
                  {' '}
                  <button
                    type="button"
                    onClick={() => { setAction(null); onNavigateToPeriods(); }}
                    className="underline hover:text-red-200"
                  >
                    {t('contasAReceber.viewPeriods', 'Ver Períodos')}
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
