/**
 * Preset de grade de KPIs sem indicador escolhido: o widget entra em modo de configuração já no primeiro render
 * (o ajuste acontece no render, não num efeito depois do commit).
 */
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

(globalThis as unknown as { React: typeof React }).React = React;

vi.mock('next-i18next', () => ({ useTranslation: () => ({ t: (_k: string, d?: string) => d ?? _k }) }));
vi.mock('@/features/dashboard/category-views/finance/hooks', () => ({
  useWidgetAnalyticsData: () => ({
    presetGroups: [{ charts: [{ key: 'kpis', title: 'KPIs', options: { layout: 'kpiGrid' } }] }],
    chartData: { data: [{ name: 'Receita', value: 1 }] },
    loadingPresets: false,
    loadingData: false,
  }),
}));
vi.mock('@/features/dashboard/category-views/finance/components/analytics/charts/ChartRenderer', () => ({ default: () => null }));
vi.mock('../GoldKpiWidgetView', () => ({ default: () => <div>kpi-view</div> }));

import AnalyticsWidget from '../AnalyticsWidget';

describe('AnalyticsWidget: configuração forçada', () => {
  it('chartKey de grade de KPIs sem kpiName: mostra a escolha do indicador no primeiro render', () => {
    render(<AnalyticsWidget id="a1" initialConfig={{ chartKey: 'kpis' }} />);
    expect(screen.getByText('Escolha o indicador exato para exibir no widget:')).toBeInTheDocument();
    expect(screen.getByText('Receita')).toBeInTheDocument();
  });

  it('com o kpiName escolhido: não força a configuração', () => {
    render(<AnalyticsWidget id="a1" initialConfig={{ chartKey: 'kpis', kpiName: 'Receita' }} />);
    expect(screen.queryByText('Escolha o indicador exato para exibir no widget:')).not.toBeInTheDocument();
  });
});
