import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import BarLineAreaChart, { type BarLineAreaChartProps } from '../BarLineAreaChart';

(globalThis as unknown as { React: typeof React }).React = React;

const mocks = vi.hoisted(() => ({ props: {} as Record<string, unknown[]> }));

// recharts não desenha em jsdom (sem largura): peças falsas guardam as props recebidas.
vi.mock('recharts', () => {
  const part = (name: string) => {
    const Part = ({ children, ...props }: { children?: React.ReactNode }) => {
      (mocks.props[name] ??= []).push(props);
      return <div data-testid={name}>{children}</div>;
    };
    return Part;
  };
  return Object.fromEntries(
    ['BarChart', 'Bar', 'Cell', 'XAxis', 'YAxis', 'Tooltip', 'LineChart', 'Line', 'AreaChart', 'Area', 'ResponsiveContainer']
      .map(n => [n, part(n)]),
  );
});
vi.mock('next-i18next', () => ({
  useTranslation: () => ({ t: (_k: string, fallback: string) => fallback, i18n: { language: 'pt-BR' } }),
}));
vi.mock('@/lib/hooks/useTheme', () => ({ useTheme: () => ({ theme: 'light' }) }));
vi.mock('@/lib/context/CurrencyContext', () => ({ useFormatCurrency: () => (v: number) => `moeda:${v}` }));

const points = [{ name: 'jan', value: 1500 }, { name: 'fev', value: -200 }] as never[];
const chart = (over: Partial<BarLineAreaChartProps> = {}) =>
  render(<BarLineAreaChart data={points} title="Receita" chartType="bar" colors={['#123456']} {...over} />);
const last = <T,>(name: string) => mocks.props[name].at(-1) as T;

beforeEach(() => { cleanup(); mocks.props = {}; });

describe('BarLineAreaChart', () => {
  it('barras: negativo com cor própria e eixo que abre abaixo de zero', () => {
    chart();
    const fills = mocks.props.Cell.map(p => (p as { fill: string }).fill);
    expect(fills[0]).toBe('#123456');
    expect(fills[1]).not.toBe('#123456');
    const [min, max] = last<{ domain: number[] }>('YAxis').domain;
    expect(min).toBeCloseTo(-220);
    expect(max).toBeCloseTo(1650);
  });

  it('eixo e dica usam a moeda só quando há moeda', () => {
    chart({ currency: 'BRL' });
    const axis = last<{ tickFormatter: (v: number) => string }>('YAxis');
    expect(axis.tickFormatter(5)).toBe('moeda:5');
    expect(axis.tickFormatter(1500)).toMatch(/R\$\s?1,5\smil/);
    expect(last<{ formatter: (v: unknown) => string }>('Tooltip').formatter('1500')).toBe('moeda:1500');
    cleanup();
    chart();
    expect(last<{ tickFormatter: (v: number) => string }>('YAxis').tickFormatter(1500)).toBe('1.5K');
  });

  it('linha com um ponto só mostra o valor; sem pontos, "Sem dados"', () => {
    chart({ chartType: 'line', data: [points[0]], currency: 'BRL' });
    expect(screen.getByText('moeda:1500')).toBeInTheDocument();
    expect(screen.getByText('Dados insuficientes para exibir evolução')).toBeInTheDocument();
    expect(screen.queryByTestId('LineChart')).toBeNull();
    cleanup();
    chart({ chartType: 'area', data: [] });
    expect(screen.getByText('Sem dados')).toBeInTheDocument();
  });

  it('desenha o tipo pedido e avisa barra de registro único', () => {
    chart({ chartType: 'line' });
    expect(screen.getByTestId('LineChart')).toBeInTheDocument();
    cleanup();
    chart({ chartType: 'area' });
    expect(screen.getByTestId('AreaChart')).toBeInTheDocument();
    expect(screen.queryByText('Único registro no período selecionado')).toBeNull();
    cleanup();
    chart({ data: [points[0]] });
    expect(screen.getByText('Único registro no período selecionado')).toBeInTheDocument();
  });

  it('seletor de período só em gráfico temporal; a escolha fica e é repassada', () => {
    chart({ isTemporal: true });
    expect(screen.queryByRole('combobox')).toBeNull();
    cleanup();
    const onPeriodChange = vi.fn();
    chart({ isTemporal: true, onPeriodChange, currentPeriod: 'week' });
    const select = screen.getByRole('combobox') as HTMLSelectElement;
    expect(select.value).toBe('week');
    fireEvent.change(select, { target: { value: 'year' } });
    expect(onPeriodChange).toHaveBeenCalledWith('year');
    expect(select.value).toBe('year');
  });
});
