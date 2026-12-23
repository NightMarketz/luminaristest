import { describe, it, expect } from 'vitest';
import {
  getReadablePeriodInfo,
  getPreviousPeriodLabel,
} from '@/features/dashboard/category-views/finance/components/analytics/dashboard/kpiUtils';

/**
 * Lote 3 (L12, L20, L21): rótulos de período dos KPIs seguem o idioma da tela.
 * Sem tradutor, o texto continua em português (comportamento anterior).
 */
const en: Record<string, string> = {
  'analytics.period.today': 'Today',
  'analytics.period.yesterday': 'Yesterday',
  'analytics.period.daily': 'Daily',
  'analytics.period.monthly': 'Monthly',
  'analytics.period.vs_yesterday': 'yesterday',
  'analytics.period.vs_last_month': 'last month',
};
const tEn = (key: string, defaultValue: string) => en[key] ?? defaultValue;

describe('getReadablePeriodInfo — rótulos de período', () => {
  it('sem tradutor, mantém o texto em português', () => {
    const info = getReadablePeriodInfo('today');
    expect(info.label).toBe('Diário');
    expect(info.current.startsWith('Hoje (')).toBe(true);
    expect(info.previous.startsWith('Ontem (')).toBe(true);
  });

  it('com tradutor, usa as chaves traduzidas', () => {
    const info = getReadablePeriodInfo('today', 'en-US', tEn);
    expect(info.label).toBe('Daily');
    expect(info.current.startsWith('Today (')).toBe(true);
    expect(info.previous.startsWith('Yesterday (')).toBe(true);
  });

  it('mensal usa o rótulo traduzido', () => {
    expect(getReadablePeriodInfo('thisMonth', 'en-US', tEn).label).toBe('Monthly');
    expect(getReadablePeriodInfo('thisMonth').label).toBe('Mensal');
  });

  it('período desconhecido usa textos traduzidos padrão', () => {
    const info = getReadablePeriodInfo('custom', 'en-US', (_k, d) => `[${d}]`);
    expect(info.current).toBe('[Período atual]');
    expect(info.previous).toBe('[Período anterior]');
  });
});

describe('getPreviousPeriodLabel', () => {
  it('sem tradutor, mantém "ontem"', () => {
    expect(getPreviousPeriodLabel('today')).toBe('ontem');
  });

  it('com tradutor, devolve o texto traduzido', () => {
    expect(getPreviousPeriodLabel('today', tEn)).toBe('yesterday');
    expect(getPreviousPeriodLabel('lastMonthX', tEn)).toBe('last month');
  });
});
