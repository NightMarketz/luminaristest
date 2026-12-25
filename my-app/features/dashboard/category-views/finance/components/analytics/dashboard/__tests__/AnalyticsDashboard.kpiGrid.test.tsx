import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, cleanup, screen } from '@testing-library/react';

vi.mock('next-i18next', () => ({ useTranslation: () => ({ t: (_k: string, d?: string) => d ?? _k }) }));
vi.mock('@/lib/context/CurrencyContext', () => ({ useFormatCurrency: () => (v: number) => `R$ ${v}` }));
vi.mock('../DashboardBarComparison', () => ({ default: () => <div>grafico-de-barras</div> }));

vi.mock('../Sparkline', () => ({ default: () => <div>minigrafico</div> }));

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

  const renderizar = (data: { name: string; value: number; previousValue?: number }[], grafico: object = chart) => {
    hook.value = {
      presetGroups: [{ key: 'g1', title: 'Receita', charts: [grafico] }],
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

  it('metricHigherIsBetter=false: custo subindo não sai em verde, e a seta segue a direção', () => {
    const custo = { ...chart, options: { ...chart.options, metricHigherIsBetter: { 'Custo Fixo Total': false } } };
    renderizar([{ name: 'Custo Fixo Total', value: 200, previousValue: 100 }, { name: 'Receita Bruta', value: 200, previousValue: 100 }], custo);

    const selos = screen.getAllByText(/\+100\.0%/);
    expect(selos[0].textContent).toContain('▲');
    expect(selos[0].className).toContain('text-red-700');
    expect(selos[0].className).not.toContain('emerald');
    expect(selos[1].className).toContain('text-emerald-700');
  });

  it('preset kpiGrid de tipo bar não vira gráfico de barras misturando R$, % e índice', () => {
    renderizar([{ name: 'Receita Bruta', value: 180 }, { name: 'Receita Nova (%)', value: 25 }]);

    expect(screen.queryByText('grafico-de-barras')).toBeNull();
  });

  it.each([['donut', 0], ['area', 1]])('records de indicador %s: %d minigráfico', (tipo, quantos) => {
    const grafico = { ...chart, options: { ...chart.options, metricChartTypes: { 'Receita Operacional': tipo } } };
    const fullRecords = { records: [{ data: { value: 180 } }, { data: { value: 20 } }] };
    renderizar([{ name: 'Receita Operacional', value: 180, fullRecords } as never], grafico);

    expect(screen.queryAllByText('minigrafico')).toHaveLength(quantos);
  });

  it('controle: com previousValue do próprio indicador, mostra a variação dele', () => {
    renderizar([{ name: 'Receita Bruta', value: 180, previousValue: 90 }]);

    expect(valorDe('Receita Bruta')).toContain('+100.0%');
  });
});
