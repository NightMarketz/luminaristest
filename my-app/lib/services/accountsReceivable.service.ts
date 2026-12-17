import { apiClient } from '../api/api-client';
import { notify } from '../notifications/notify';
import type {
  CreateReceivableInput,
  RegisterReceiptInput,
  CancelReceivableInput,
  CancelReceiptInput,
} from '@/types/contracts/accounting/ReceivableDto.gen';
import type { SettlementKind } from './accountsPayable.service';

/**
 * Accounts Receivable (Contas a Receber) service — thin typed client over the AR
 * command endpoints (`/api/receivables/*`). All invariants (double-entry recognition/
 * receipt, period gate, status CAS, full-receipt rule) live on the backend
 * (ReceivableService); this only shapes requests/responses. Money is INTEGER CENTS
 * end to end; date fields are `YYYY-MM-DD` strings. MIRROR of accountsPayable.service.
 */

const CTX = 'Contas a Receber';

/** The standard server response envelope: { success, data }. */
interface ApiEnvelope<T> {
  success: boolean;
  data: T;
}

// ── Domain types ───────────────────────────────────────────────────────────────
// PARTIALLY_RECEIVED: status do BE desde o BE-INCR-PARTIAL-SETTLEMENT (Receivable.model.ts) — entra aqui pelo botão
// "Cobrar" (FE-INCR-PAYMENT-PROVIDER item 11); filtros e aging para esse status são outra frente (BRIEF §7 item 2).
export type ReceivableStatus = 'OPEN' | 'PARTIALLY_RECEIVED' | 'RECEIVING' | 'RECEIVED' | 'CANCELLED';

/** Títulos em que a cobrança por provedor é oferecida — espelho de `CHARGEABLE_RECEIVABLE_STATUSES` do BE (F9). */
export const CHARGEABLE_RECEIVABLE_STATUSES: readonly ReceivableStatus[] = ['OPEN', 'PARTIALLY_RECEIVED', 'RECEIVING'];
/** Método aceito na escrita — deriva do contrato gerado (inclui `ProviderBalance`; SOT F-02.1). */
export type ReceiptMethod = RegisterReceiptInput['method'];
/** Método gravado no recibo: os da escrita + `'SplitPayment'` do split do IBS/CBS (`SPLIT_IBS_CBS_METHOD`, `BankSettlement.model.ts`). */
export type ReceiptRecordMethod = ReceiptMethod | 'SplitPayment' | 'NONE'; // NONE: retenção sofrida, sem caixa
export type ReceiptStatus = 'ACTIVE' | 'CANCELLED';

export const RECEIPT_METHODS: readonly ReceiptMethod[] = ['Cash', 'Pix', 'TED', 'Boleto'];

export interface ReceivableReceipt {
  id: string;
  userId: string;
  unitId: string;
  receivableId: string;
  amountCents: number;
  method: ReceiptRecordMethod;
  kind: SettlementKind;
  receivedAt: string;
  receivedByUserId: string | null;
  status: ReceiptStatus;
  entryId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Receivable {
  id: string;
  userId: string;
  unitId: string;
  customerName: string;
  customerRef: string | null;
  /** FK to a Counterparty(CUSTOMER) of this unit (INCR-COUNTERPARTY / A1); nullable. */
  counterpartyId: string | null;
  documentNumber: string | null;
  description: string;
  issueDate: string;
  dueDate: string;
  amountCents: number;
  revenueAccountId: string;
  status: ReceivableStatus;
  createdById: string | null;
  cancelledById: string | null;
  cancelReason: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

/** List/get reads embed the receipt history. */
export interface ReceivableWithReceipts extends Receivable {
  receipts: ReceivableReceipt[];
  /** Saldo em aberto derivado pelo servidor (`amountCents − receivedCents`, `ReceivableService.withBalance`) — SOT F-01.1. */
  remainingCents: number;
}

// ── Request payloads ─────────────────────────────────────────────────────────────
export interface ListReceivablesQuery {
  unitId: string;
  status?: ReceivableStatus;
  /** FK filter — Counterparty(CUSTOMER) of this unit (BE-INCR-SUBLEDGER-FILTERS). */
  counterpartyId?: string;
  /** Data-only YYYY-MM-DD — início da faixa de vencimento (inclusivo). */
  dueFrom?: string;
  /** Data-only YYYY-MM-DD — fim da faixa de vencimento (inclusivo). */
  dueTo?: string;
  /** Substring em description OU documentNumber (LIKE do SQLite — dobra caixa ASCII, não acento). */
  q?: string;
  /** Vencidos: dueDate < hoje E status em aberto. `true` para ligar; omitir (não `false`) para desligar. */
  overdue?: boolean;
  page?: number;
  limit?: number;
}

// ── Requests — contrato gerado (accounting/ReceivableDto). Datas YYYY-MM-DD; centavos inteiros.
// `revenueAccountId` é o id da conta analítica (nature=Revenue); RegisterReceipt: `amountCents` =
// saldo restante inteiro (sem recebimento parcial).
export type CreateReceivablePayload = CreateReceivableInput;
export type RegisterReceiptPayload = RegisterReceiptInput;
export type CancelReceivablePayload = CancelReceivableInput;
export type CancelReceiptPayload = CancelReceiptInput;

export interface ListReceivablesResult {
  receivables: ReceivableWithReceipts[];
  total: number;
}

/** Build a `?a=x&b=y` query string, dropping undefined/empty values and encoding. */
function buildQuery(params: Record<string, string | undefined>): string {
  const pairs = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v as string)}`);
  return pairs.length ? `?${pairs.join('&')}` : '';
}

export const accountsReceivableService = {
  /** List receivables for a unit (paginated, receipt history embedded), read-only. */
  async listReceivables(query: ListReceivablesQuery): Promise<ListReceivablesResult> {
    const qs = buildQuery({
      unitId: query.unitId,
      status: query.status,
      counterpartyId: query.counterpartyId,
      dueFrom: query.dueFrom,
      dueTo: query.dueTo,
      q: query.q,
      // REGRA DURA: omitir o param quando desligado, nunca `overdue=false` — String(enabled)
      // mandaria 'false' que o buildQuery NÃO dropa (só dropa undefined/'').
      overdue: query.overdue ? 'true' : undefined,
      page: query.page !== undefined ? String(query.page) : undefined,
      limit: query.limit !== undefined ? String(query.limit) : undefined,
    });
    const res = await apiClient.get<ApiEnvelope<ListReceivablesResult>>(`/receivables${qs}`);
    return res.data;
  },

  /** Create a receivable — books the recognition posting (D clientes / C receita). */
  async createReceivable(payload: CreateReceivablePayload): Promise<Receivable> {
    const res = await apiClient.post<ApiEnvelope<Receivable>>('/receivables', payload);
    notify('Conta a receber registrada.', 'success', CTX);
    return res.data;
  },

  /** Register the (full) receipt — books the receipt (D banco / C clientes) → RECEIVED. */
  async registerReceipt(receivableId: string, payload: RegisterReceiptPayload): Promise<ReceivableReceipt> {
    const res = await apiClient.post<ApiEnvelope<ReceivableReceipt>>(
      `/receivables/${encodeURIComponent(receivableId)}/receive`,
      payload,
    );
    notify('Recebimento registrado.', 'success', CTX);
    return res.data;
  },

  /** Cancel an OPEN receivable — reverses the recognition posting. */
  async cancelReceivable(receivableId: string, payload: CancelReceivablePayload): Promise<Receivable> {
    const res = await apiClient.post<ApiEnvelope<Receivable>>(
      `/receivables/${encodeURIComponent(receivableId)}/cancel`,
      payload,
    );
    notify('Conta a receber cancelada.', 'success', CTX);
    return res.data;
  },

  /** Undo a receipt — reverses the receipt posting and reopens the receivable. */
  async cancelReceipt(
    receivableId: string,
    receiptId: string,
    payload: CancelReceiptPayload,
  ): Promise<ReceivableReceipt> {
    const res = await apiClient.post<ApiEnvelope<ReceivableReceipt>>(
      `/receivables/${encodeURIComponent(receivableId)}/receipts/${encodeURIComponent(receiptId)}/cancel`,
      payload,
    );
    notify('Recebimento desfeito.', 'success', CTX);
    return res.data;
  },
};
