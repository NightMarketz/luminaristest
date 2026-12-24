import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { expiryStatus, todayInUnit } from '../expiry';

const at = (iso: string) => vi.setSystemTime(new Date(iso));
const status = (day: unknown, timeZone: unknown = 'America/Sao_Paulo') => expiryStatus(day, todayInUnit(timeZone));

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('expiryStatus (CP-9, CP-10)', () => {
  it('no último dia em São Paulo ainda está vencendo; meia-noite de lá, venceu', () => {
    at('2027-02-01T01:30:00Z');
    expect(status('2027-01-31T00:00:00.000Z')).toBe('expiring');
    at('2027-02-01T03:30:00Z');
    expect(status('2027-01-31T00:00:00.000Z')).toBe('expired');
  });

  it('cada unidade tem o seu hoje', () => {
    at('2027-02-01T03:30:00Z');
    expect(status('2027-01-31', 'America/Manaus')).toBe('expiring');
    expect(status('2027-01-31', 'America/Sao_Paulo')).toBe('expired');
  });

  it('vencendo vai de hoje a hoje mais 30 dias', () => {
    at('2027-01-31T15:00:00Z');
    expect(status('2027-01-30')).toBe('expired');
    expect(status('2027-01-31')).toBe('expiring');
    expect(status('2027-03-02')).toBe('expiring');
    expect(status('2027-03-03')).toBeNull();
  });

  it.each([undefined, null, '', 'sem data'])('sem data legível (%s) não aparece em lista nenhuma', (value) => {
    at('2027-01-31T15:00:00Z');
    expect(status(value)).toBeNull();
  });

  it('unidade sem fuso, ou com fuso inválido, usa o do escopo', () => {
    at('2027-02-01T01:30:00Z');
    expect(todayInUnit(undefined)).toBe('2027-01-31');
    expect(todayInUnit('Lugar/Nenhum')).toBe('2027-01-31');
  });
});
