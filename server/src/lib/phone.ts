/**
 * Telefone brasileiro em dígitos: 10 (fixo) ou 11 (móvel) com DDD. Mora em `lib/` porque duas features usam
 * (contador no J930 e telefone de recuperação da conta); `AccountingContact.model` reexporta.
 */

/** Tira a máscara usual. */
export function normalizePhone(value: string): string {
  return value.replace(/[\s()\-+.]/g, '');
}

export const PHONE_RE = /^\d{10,11}$/;
