/**
 * Regras PURAS da linha de venda (`saleItems`), numa fonte só para o motor (SalesPlugin), as pontes contábeis
 * (`services/bridges/saleItems.ts`) e a guarda fiscal (EFICIENCIA-FISCAL PR-1, review do #913). Mora em `lib/`: o motor não
 * importa o núcleo contábil (B1) e o núcleo não importa `features/sales` (core-boundary, item 42). Os únicos imports são
 * `lib/decimalMoney` (o arredondamento), `lib/errors` e o teto `MAX_CENTS` (`features/accounting/models/money`, sem dependências), desde o SOT F-11.1.
 *
 * - Classificação: relação primeiro (`productId`/`serviceId`/`packageId`), depois `type`.
 * - Quantidade da linha para as guardas: `quantity` (1 se a coluna não existe — preset só-serviços). As pontes contábeis
 *   contam quantidade ausente como 0 (contrato do X14/REVENUE-SPLIT); o total da venda, como 1 (toda linha conta a quantidade,
 *   D-2026-11-04-VENDA-QUANTIDADE-SERVICO-E-PV-A).
 * - Valor da linha: `quantity × unitPrice` em decimal, arredondado UMA vez por linha; total = Σ das linhas (CENTAVOS-EXATOS
 *   PR-4, F-CE-3 a). É a ordem da NF-e: MOC 7.0 Anexo I, I11-10 com a nota (*4) (vProd = vUnCom × qCom, 2 casas) e W07-10 (total = Σ vProd).
 * - Fronteira reais → centavos: o arredondamento é do `lib/decimalMoney` (meio-para-cima decimal; CENTAVOS-EXATOS); ausente ⇒ 0, lixo/NaN/Infinity e acima de `MAX_CENTS` ⇒
 *   `ValidationError` (SOT F-11.1, Q-07 = a, dono, questionário 2026-11-10).
 */

import { multiplyToCentsHalfUp, roundReaisToCents } from './decimalMoney';
import { ValidationError } from './errors';
import { MAX_CENTS } from '../features/platform/models/money';

export type SaleLineKind = 'Product' | 'Service' | 'Package' | 'Unknown';

/** Meio de pagamento que consome o adiantamento de pacote (`SelectPresets.paymentMethod`). */
export const MEIO_PACOTE = 'Package Balance';

/** Coerção numérica que nunca propaga NaN para o dinheiro (ausente/lixo → 0). */
export function toNum(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

/** Reais (float do DynamicTable) → centavos inteiros. Ausente ⇒ 0; lixo ou acima de `MAX_CENTS` ⇒ erro (SOT F-11.1). */
export function reaisToCents(v: unknown): number {
  if (v === undefined || v === null || v === '') return 0;
  const n = Number(v);
  if (!Number.isFinite(n)) throw new ValidationError('Valor em reais inválido: não é um número finito.');
  const cents = roundReaisToCents(n);
  if (Math.abs(cents) > MAX_CENTS) throw new ValidationError('Valor em reais fora da faixa suportada de centavos.');
  return cents;
}

export function classifySaleItem(d: Record<string, unknown>): SaleLineKind {
  if (d.productId || String(d.type ?? '') === 'Product') return 'Product';
  if (d.serviceId || String(d.type ?? '') === 'Service') return 'Service';
  if (d.packageId || String(d.type ?? '') === 'Package') return 'Package';
  return 'Unknown';
}

/** Quantidade da linha para as guardas: `quantity`, ou 1 quando a coluna não existe. */
export function saleLineQuantity(d: Record<string, unknown>): number {
  const q = d.quantity;
  return q === undefined || q === null || q === '' ? 1 : toNum(q);
}

/** Valor da linha em centavos inteiros (F-CE-3 a). Não finito ou acima de `MAX_CENTS` ⇒ erro, como `reaisToCents`. */
export function saleLineCents(quantity: number, unitPriceReais: number): number {
  if (!Number.isFinite(quantity) || !Number.isFinite(unitPriceReais)) {
    throw new ValidationError('Quantidade ou preço da linha inválido: não é um número finito.');
  }
  const cents = Number(multiplyToCentsHalfUp(quantity, unitPriceReais));
  if (Math.abs(cents) > MAX_CENTS) throw new ValidationError('Valor da linha fora da faixa suportada de centavos.');
  return cents;
}

/**
 * Totais da venda em centavos, derivados dos itens: a conta do `SalesPlugin` e a do aceite de pacote, que precisa chegar ao
 * mesmo total antes do PUT Finalized. Quantidade ausente ou 0 conta como 1. `discountCents` sai sem limite: recusar desconto
 * maior que o subtotal é da guarda do finalize; o total nunca fica negativo.
 */
export function saleTotalsCents(
  items: ReadonlyArray<Record<string, unknown> | null | undefined>,
  discountAmountReais: unknown,
): { subtotalCents: number; discountCents: number; totalCents: number } {
  const subtotalCents = items.reduce<number>((s, d) => s + saleLineCents(Number(d?.quantity || 1), Number(d?.unitPrice || 0)), 0);
  const discountCents = reaisToCents(Number(discountAmountReais ?? 0) || 0);
  return { subtotalCents, discountCents, totalCents: Math.max(0, subtotalCents - discountCents) };
}
