import { apiClient } from '../api/api-client';
import { notify } from '../notifications/notify';
import type { CreateSaleInput } from '@/types/contracts/sales/CreateSaleDto.gen';
import type { RegisterPaymentInput } from '@/types/contracts/sales/RegisterPaymentDto.gen';
import type { CancelSaleInput, ReturnSaleInput } from '@/types/contracts/sales/SalesCancellationDto.gen';

/**
 * Sales lifecycle service — thin typed client over the DEDICATED sale endpoints
 * (`/api/sales`, `/api/sales/pay|cancel|return`). FE-INCR-SALE-ACTIONS (LAC-A): these are the ONLY legitimate
 * paths for settle/cancel/return of a Finalized sale — the generic DynamicTable PUT hits the
 * `immutableAfter` freeze and, worse, would skip the accounting bridges (settlement posting,
 * reversal, contra-revenue). The server DTOs are `.strict()`: send EXACTLY these fields.
 */

const CTX = 'Vendas';

interface ApiEnvelope<T> {
  success: boolean;
  data: T;
}

// Contrato gerado (sales/RegisterPaymentDto) — nunca espelho à mão.
export type SalePaymentMethod = RegisterPaymentInput['paymentMethod'];

export const SALE_PAYMENT_METHODS: readonly SalePaymentMethod[] = [
  'Cash',
  'Pix',
  'Credit Card',
  'Debit Card',
  'Package Balance',
];

/** REQUIRED packageId iff paymentMethod === 'Package Balance'; FORBIDDEN otherwise (server superRefine — não está no tipo). */
export type PaySalePayload = RegisterPaymentInput;

/** The endpoints return the updated raw DynamicTable row — treat as opaque and refetch. */
type RawSaleRow = { id: string; data: Record<string, unknown> };

/** Venda + itens (+ finalização) numa transação só (`.strict()` no servidor). Contrato gerado — nunca espelho à mão. */
export type CreateSalePayload = CreateSaleInput;

export const salesService = {
  /** Ou grava tudo, ou nada (inclusive a reserva de estoque). */
  async createSale(payload: CreateSalePayload): Promise<RawSaleRow> {
    const res = await apiClient.post<ApiEnvelope<RawSaleRow>>('/sales', payload);
    notify('Venda registrada.', 'success', CTX);
    return res.data;
  },

  /** Settle a Finalized sale — isSystem whitelist write + post-commit settlement bridge. */
  async paySale(payload: PaySalePayload): Promise<RawSaleRow> {
    const res = await apiClient.post<ApiEnvelope<RawSaleRow>>('/sales/pay', payload);
    notify('Pagamento registrado.', 'success', CTX);
    return res.data;
  },

  /** Cancel a Finalized sale — reverses the revenue entry via the reversal bridge. */
  async cancelSale(payload: CancelSaleInput): Promise<RawSaleRow> {
    const res = await apiClient.post<ApiEnvelope<RawSaleRow>>('/sales/cancel', payload);
    notify('Venda cancelada.', 'success', CTX);
    return res.data;
  },

  /** Return a Finalized sale — books the 3.2 contra-revenue (original entry untouched). */
  async returnSale(payload: ReturnSaleInput): Promise<RawSaleRow> {
    const res = await apiClient.post<ApiEnvelope<RawSaleRow>>('/sales/return', payload);
    notify('Devolução registrada.', 'success', CTX);
    return res.data;
  },
};
