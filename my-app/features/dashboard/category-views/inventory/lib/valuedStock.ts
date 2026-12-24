/** Teto de centavos aceito pelo servidor (`MAX_CENTS`, 2^43 − 1). */
const MAX_CENTS_INPUT = Math.floor(Number.MAX_SAFE_INTEGER / 1024);

/**
 * Reais digitados → centavos inteiros, só com texto: `Math.round(x * 100)` grava 1,005 como 100 e 0,285 como 28.
 * Aceita "1234,5", "1.234,56" e "12.50". Mais de 2 casas, sinal, símbolo ou formato ambíguo: `null` (a tela pede de novo).
 */
export function parseReaisToCents(text: string): number | null {
  const s = text.trim();
  const br = /^(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?$/.exec(s);
  const dot = br ? null : /^(\d+)\.(\d{1,2})$/.exec(s);
  const match = br ?? dot;
  if (!match) return null;
  const cents = Number(match[1].replace(/\./g, '')) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
  return cents <= MAX_CENTS_INPUT ? cents : null;
}

/** `(preço − custo médio) ÷ preço`, só para exibir. Sem preço ou sem custo não há margem (nunca `NaN`/`Infinity`). */
export function marginRatio(priceReais: number, averageCostCents: number | null | undefined): number | null {
  const priceCents = Math.round(priceReais * 100);
  if (averageCostCents == null || !Number.isFinite(priceCents) || priceCents <= 0) return null;
  return (priceCents - averageCostCents) / priceCents;
}

/** UUID v4. `crypto.randomUUID` só existe em HTTPS/localhost; `getRandomValues` existe sempre. */
export function newClientKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Hoje no calendário de quem usa (não em UTC, que já é amanhã à noite no Brasil). */
export function todayLocal(now = new Date()): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}
