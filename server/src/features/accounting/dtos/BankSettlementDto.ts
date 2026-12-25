import { z } from 'zod';
import { PAYMENT_METHODS } from '../models/Payable.model';
import { BANK_SETTLEMENT_STATUSES } from '../models/BankSettlement.model';
import { PROVIDER_BALANCE_METHOD } from '../models/Receivable.model';
import { MAX_CENTS } from '../../platform/public/money';
import { SufferedWithholdingSchema } from './ReceivableDto';

/**
 * F5 PR-3 (P3-9, F-PP-7 a): o F7 aceita também `ProviderBalance` — a conta vem da PaymentAccount do extrato, não do
 * mapa fechado; fora desse caminho o pré-cheque responde 400 `provider_balance_requires_payment_account`.
 */
const BANK_SETTLEMENT_METHODS = [...PAYMENT_METHODS, PROVIDER_BALANCE_METHOD] as [string, ...string[]];

/**
 * BE-INCR-BANK-SETTLEMENT (nó F7) — DTOs Zod, todos `.strict()` (campo extra = 400, classe
 * `param-aceito-e-ignorado-e-bug`). Contratos do BRIEF §2 ("DTOs").
 *
 * `method` reusa `PAYMENT_METHODS` (mapa fechado `PAYMENT_METHOD_ACCOUNTS`, D2 do AP) — F-F7-3 (a): o
 * método vem do humano e o pré-cheque exige que a conta resolvida seja a conta do extrato. O AR usa o
 * MESMO alfabeto (`RECEIPT_METHOD_ACCOUNTS` é espelho) — um enum só.
 */

/** POST /api/bank-settlements/scan */
export const ScanBankSettlementsSchema = z
  .object({
    unitId: z.string().min(1),
    statementId: z.string().min(1),
  })
  .strict();
export type ScanBankSettlementsInput = z.infer<typeof ScanBankSettlementsSchema>;

/**
 * IBS-CBS-2027 PR-4 (item 19a + EMENDA PR-4, dono 22/10): split payment informado no confirm — o IBS e a CBS retidos
 * pelo provedor, em valores separados, e a competência (AAAA-MM) do débito extinto (padrão = mês da linha do extrato).
 * Só recebível; `|linha| + tarifa + ibsCents + cbsCents = saldo` é re-checado no pré-cheque (400 `split_mismatch`).
 * `competencia` antes do início da apuração de IBS/CBS ⇒ 400 nomeado (F-IBS-7 b) no serviço (Onda 3.2: o marco é linha, não literal de DTO).
 */
const SplitCents = z.number().int().min(0).max(MAX_CENTS);
export const BankSettlementSplitSchema = z
  .object({
    ibsCents: SplitCents,
    cbsCents: SplitCents,
    competencia: z
      .string()
      .regex(/^\d{4}-(0[1-9]|1[0-2])$/, { message: 'competencia no formato AAAA-MM' })
      .optional(),
  })
  .strict()
  .refine((s) => s.ibsCents + s.cbsCents > 0, { message: 'split sem valor: informe ibsCents e/ou cbsCents maiores que zero' });
export type BankSettlementSplitInput = z.infer<typeof BankSettlementSplitSchema>;

/** POST /api/bank-settlements/:id/confirm */
export const ConfirmBankSettlementSchema = z
  .object({
    unitId: z.string().min(1),
    method: z.enum(BANK_SETTLEMENT_METHODS),
    split: BankSettlementSplitSchema.optional(),
    /**
     * RETENCOES-FONTE item 26 (F-RET-13 a): o que o cliente reteve, por tributo. Só recebível; a soma tem de ser a falta da
     * linha (400 `withholding_mismatch`) e não combina com `split`. Mesma parte do recebimento avulso (item 24).
     */
    withholdings: z.array(SufferedWithholdingSchema).max(5).optional(),
  })
  .strict();
export type ConfirmBankSettlementInput = z.infer<typeof ConfirmBankSettlementSchema>;

/** POST /api/bank-settlements/:id/reject */
export const RejectBankSettlementSchema = z
  .object({
    unitId: z.string().min(1),
    reason: z.string().min(1).max(500),
  })
  .strict();
export type RejectBankSettlementInput = z.infer<typeof RejectBankSettlementSchema>;

/** POST /api/bank-settlements/:id/retry — `method` de novo porque a etapa (i) pode não ter rodado (item 9). */
export const RetryBankSettlementSchema = z
  .object({
    unitId: z.string().min(1),
    method: z.enum(BANK_SETTLEMENT_METHODS),
  })
  .strict();
export type RetryBankSettlementInput = z.infer<typeof RetryBankSettlementSchema>;

/** GET /api/bank-settlements — paginação offset (`StandardPagination` do FE consome page/limit). */
export const ListBankSettlementsQuerySchema = z
  .object({
    unitId: z.string().min(1),
    statementId: z.string().min(1).optional(),
    status: z.enum(BANK_SETTLEMENT_STATUSES).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();
export type ListBankSettlementsQueryInput = z.infer<typeof ListBankSettlementsQuerySchema>;
