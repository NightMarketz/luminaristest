import { scopeToday } from '../../shared/utils/formatters';

/** Quantos dias antes do vencimento o produto entra em "vencendo". */
export const EXPIRY_WARNING_DAYS = 30;

export type ExpiryStatus = 'expired' | 'expiring';

/** Hoje (AAAA-MM-DD) no fuso da unidade; sem fuso, ou com fuso inválido, o do escopo. */
export function todayInUnit(timeZone: unknown): string {
    if (typeof timeZone !== 'string' || !timeZone) return scopeToday();
    try {
        return new Date().toLocaleDateString('en-CA', { timeZone });
    } catch {
        return scopeToday();
    }
}

function plusDays(day: string, days: number): string {
    const d = new Date(`${day}T00:00:00.000Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
}

/** O dia ESCRITO na validade. O motor grava instante UTC: `new Date` no fuso do navegador recuaria um dia. */
export function writtenDay(value: unknown): string {
    const day = String(value ?? '').slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : '';
}

/** Vencido: antes de hoje. Vencendo: de hoje até {@link EXPIRY_WARNING_DAYS} dias. Sem data: nada (CP-10). */
export function expiryStatus(nextExpiryDate: unknown, today: string): ExpiryStatus | null {
    const day = writtenDay(nextExpiryDate);
    if (!day) return null;
    if (day < today) return 'expired';
    return day <= plusDays(today, EXPIRY_WARNING_DAYS) ? 'expiring' : null;
}
