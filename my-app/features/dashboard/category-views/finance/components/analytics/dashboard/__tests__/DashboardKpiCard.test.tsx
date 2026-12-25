import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';

// DashboardKpiCard não importa React (jsx preserve + runtime clássico): shim só no teste (my-app/CLAUDE.md).
(globalThis as unknown as { React: typeof React }).React = React;

import DashboardKpiCard from '../DashboardKpiCard';

/**
 * GAP-MAP Nível 5 — badge ▼ vermelho em tendência FLAT (memória `dashboard-kpi-card-flat-badge`).
 *
 * `DashboardKpiCard.tsx` só conhecia dois estados (`trend === 'up' ? '▲' : '▼'`): variação 0,00% saía como queda,
 * em vermelho. Esperado: flat não mostra seta de queda nem de alta, nem a cor de alerta.
 */
describe('DashboardKpiCard — trend flat', () => {
  afterEach(cleanup);

  const base = { title: 'Receita', value: 'R$ 1,0K', details: [], showGraph: false };

  it('flat com 0.00% não mostra ▼ nem ▲ e não usa a cor de queda', () => {
    const { container } = render(<DashboardKpiCard {...base} change="0.00%" trend="flat" />);

    expect(container.textContent).not.toContain('▼');
    expect(container.textContent).not.toContain('▲');
    expect(container.querySelector('.text-red-700')).toBeNull();
  });

  // Resíduo do #770 (dono, chat 2026-11-04: "a badge do kpi"): os chamadores decidem `trend` pela variação CRUA e
  // formatam o texto arredondado. −0,001% → `AnalyticsDashboard.getCardData` manda trend 'down' + change "0.00%";
  // `CrmAnalyticsDashboard` manda 'down' + "-0.00%". A variação exibida é zero, e a badge sai ▼ vermelha.
  it.each(['0.00%', '-0.00%', '+0.00%'])('variação exibida %s com trend down/up não mostra seta nem a cor de queda', (change) => {
    for (const trend of ['down', 'up'] as const) {
      const { container } = render(<DashboardKpiCard {...base} change={change} trend={trend} />);
      expect(container.textContent, `trend ${trend}`).not.toContain('▼');
      expect(container.textContent, `trend ${trend}`).not.toContain('▲');
      expect(container.querySelector('.text-red-700'), `trend ${trend}`).toBeNull();
      cleanup();
    }
  });

  it('controle: down mostra ▼ e up mostra ▲', () => {
    const down = render(<DashboardKpiCard {...base} change="-5.00%" trend="down" />);
    expect(down.container.textContent).toContain('▼');
    cleanup();
    const up = render(<DashboardKpiCard {...base} change="+5.00%" trend="up" />);
    expect(up.container.textContent).toContain('▲');
  });
});

describe('DashboardKpiCard — cor do minigráfico', () => {
  afterEach(cleanup);

  const VERDE = 'rgb(16, 185, 129)';
  const VERMELHO = 'rgb(239, 68, 68)';
  const cores = (props: Partial<React.ComponentProps<typeof DashboardKpiCard>>) => {
    const { container } = render(<DashboardKpiCard title="Custo" value="R$ 1,0K" details={[]} change="+5.00%" trend="up" {...props} />);
    const barras = [...container.querySelectorAll<HTMLElement>('[style*="background-color"]')];
    cleanup();
    return [...new Set(barras.map((b) => b.style.backgroundColor))];
  };

  it('custo subindo (isGood falso) sai na cor da pílula, não em verde; custo caindo sai em verde', () => {
    expect(cores({ isGood: false, sparklineData: [10, 20, 30] })).toEqual([VERMELHO]);
    expect(cores({ isGood: true, trend: 'down', change: '-5.00%', sparklineData: [30, 20, 10] })).toEqual([VERDE]);
  });

  it('variação zero não sai em vermelho nem em verde', () => {
    const [cor, ...resto] = cores({ trend: 'flat', change: '0.00%', sparklineData: [10, 20, 10] });
    expect(resto).toEqual([]);
    expect([VERDE, VERMELHO]).not.toContain(cor);
    expect(cor).toBeTruthy();
  });

  it('controle: sem o sentido no preset, subir segue verde e cair segue vermelho', () => {
    expect(cores({ sparklineData: [10, 20, 30] })).toEqual([VERDE]);
    expect(cores({ trend: 'down', change: '-5.00%', sparklineData: [30, 20, 10] })).toEqual([VERMELHO]);
  });
});
