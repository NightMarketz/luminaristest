import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, cleanup, screen } from '@testing-library/react';

vi.mock('next-i18next', () => ({ useTranslation: () => ({ t: (_k: string, d?: string) => d ?? _k }) }));
vi.mock('@/lib/context/CurrencyContext', () => ({ useFormatCurrency: () => (v: number) => `R$ ${v}` }));
vi.mock('../DashboardBarComparison', () => ({ default: () => null }));

const { hook } = vi.hoisted(() => ({ hook: { value: {} as Record<string, unknown> } }));
vi.mock('@/features/dashboard/category-views/finance/hooks/analytics/useAnalyticsData', () => ({
  useAnalyticsData: () => hook.value,
}));

import AnalyticsDashboard from '../AnalyticsDashboard';

/** L-20261223-041204-65f1: no `kpiGrid` a "série" é uma lista de indicadores diferentes. */
describe('AnalyticsDashboard — cartões de um preset kpiGrid', () => {
  afterEach(cleanup);

  const chart = {
    key: 'revenueKpis',
    title: 'KPIs de Receita',
    type: 'bar',
    processor: 'revenue',
    options: {
      layout: 'kpiGrid',
      currency: 'BRL',
      metricFormats: {
        'Receita Bruta': 'currency',
        'Receita Nova (%)': 'percent',
        'Receita Sazonal (Índice)': 'number',
        'Receita Atribuída a Campanhas': 'currency',
      },
    },
  };

  const renderizar = (data: { name: string; value: number; previousValue?: number }[]) => {
    hook.value = {
      presetGroups: [{ key: 'g1', title: 'Receita', charts: [chart] }],
      chartData: { revenueKpis: { chart, data } },
      loading: false,
      errors: {},
      discoverKPIs: vi.fn(),
      datePreset: 'thisMonth',
      setDatePreset: vi.fn(),
    };
    return render(<AnalyticsDashboard presetKey="beautySalon" />);
  };

  const valorDe = (titulo: string) => screen.getByText(titulo, { selector: 'h3' }).parentElement!.nextElementSibling!.textContent;

  it('cada indicador tem o próprio cartão, no próprio formato, sem variação contra o vizinho', () => {
    const { container } = renderizar([
      { name: 'Receita Bruta', value: 180 },
      { name: 'Receita Nova (%)', value: 25 },
      { name: 'Receita Sazonal (Índice)', value: 100 },
      { name: 'Receita Atribuída a Campanhas', value: 0 },
    ]);

    expect(container.textContent).not.toContain('-100');
    expect(valorDe('Receita Bruta')).toBe('R$ 180');
    expect(valorDe('Receita Nova (%)')).toBe('25.0%');
    expect(valorDe('Receita Sazonal (Índice)')).toBe('100');
  });

  it('indicador percentual com value null não derruba a tela', () => {
    renderizar([{ name: 'Receita Nova (%)', value: null as unknown as number }]);

    expect(valorDe('Receita Nova (%)')).toBe('0.0%');
  });

  it('controle: com previousValue do próprio indicador, mostra a variação dele', () => {
    renderizar([{ name: 'Receita Bruta', value: 180, previousValue: 90 }]);

    expect(valorDe('Receita Bruta')).toContain('+100.0%');
  });
});
