import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';

/**
 * Lote 3 (L20): textos do rodapé, do cabeçalho e da dica do indicador seguem o idioma da tela.
 * O idioma vem de um estado controlado pelo teste.
 */
const state = vi.hoisted(() => ({
  lang: 'pt-BR',
  en: {
    'analytics.kpi_info.period_info': 'Period information',
    'analytics.kpi_info.display_type.bar': 'Column chart',
    'analytics.kpi_info.analysis_kind.evolution': 'Evolution over time',
  } as Record<string, string>,
}));

vi.mock('next-i18next', () => ({
  useTranslation: () => ({
    t: (k: string, d?: string) => (state.lang.startsWith('en') ? (state.en[k] ?? d ?? k) : (d ?? k)),
    i18n: { language: state.lang },
  }),
}));

import KpiTooltip from '@/features/dashboard/category-views/finance/components/analytics/kpi/KpiTooltip';
import KpiInfoFooter from '@/features/dashboard/category-views/finance/components/analytics/dashboard/KpiInfoFooter';

const footerProps = {
  datePreset: 'today',
  chartType: 'bar',
  format: 'number',
  isTemporal: true,
  analysisKind: 'evolution',
  description: '',
};

describe('L20 — dica do indicador', () => {
  beforeEach(() => {
    state.lang = 'pt-BR';
  });

  it('mostra a descrição em português com idioma pt-BR', () => {
    render(<KpiTooltip kpiName="Lucro Bruto" isVisible />);
    expect(screen.getByRole('tooltip').textContent).toContain('Receita menos custos variáveis');
  });

  it('mostra a descrição em inglês com idioma en', () => {
    state.lang = 'en';
    render(<KpiTooltip kpiName="Lucro Bruto" isVisible />);
    expect(screen.getByRole('tooltip').textContent).toContain('Revenue minus variable costs');
  });

  it('nome sem descrição não renderiza, em qualquer idioma', () => {
    state.lang = 'en';
    const { container } = render(<KpiTooltip kpiName="Nome Inexistente" isVisible />);
    expect(container.textContent).toBe('');
  });
});

describe('L20 — rodapé do indicador', () => {
  beforeEach(() => {
    state.lang = 'pt-BR';
  });

  it('rótulos em português com idioma pt-BR', () => {
    render(<KpiInfoFooter {...footerProps} />);
    expect(screen.getByText('Informações do Período')).toBeTruthy();
    expect(screen.getByText('Gráfico de Colunas')).toBeTruthy();
    expect(screen.getByText('Evolução Temporal')).toBeTruthy();
  });

  it('rótulos em inglês com idioma en', () => {
    state.lang = 'en';
    render(<KpiInfoFooter {...footerProps} />);
    expect(screen.getByText('Period information')).toBeTruthy();
    expect(screen.getByText('Column chart')).toBeTruthy();
    expect(screen.getByText('Evolution over time')).toBeTruthy();
    expect(screen.queryByText('Informações do Período')).toBeNull();
  });
});
