import { describe, it, expect } from 'vitest';
import {
  formatKpiValue, formatCompactNumber, getKpiGroups, filterKpisByGroup,
  getKpiVisualMeta, getPreferredChartType, shouldShowAsChart, isExpandableKpi,
} from '../kpiHelpers';

const plain = (s: string) => s.replace(/\s/g, ' ');
const kpi = (name: string) => ({ name, value: 1 }) as never;

describe('kpiHelpers', () => {
  it('formata moeda, percentual e número; o formatador recebido vence na moeda', () => {
    expect(plain(formatKpiValue(1234.5, 'currency'))).toBe('R$ 1.234,50');
    expect(formatKpiValue(10, 'currency', 'BRL', v => `x${v}`)).toBe('x10');
    expect(formatKpiValue(12.345, 'percent')).toBe('12.3%');
    expect(formatKpiValue(1234.567, 'number')).toBe('1.234,57');
  });

  it('abrevia por faixa, também nos negativos', () => {
    expect([999, 1000, -2_500_000, 3_000_000_000].map(formatCompactNumber)).toEqual(['999', '1.0K', '-2.5M', '3.0B']);
  });

  it('grupos vêm do processador, com "todos" como padrão', () => {
    expect(getKpiGroups('costKpis').map(g => g.id)).toEqual(['all', 'fixed', 'variable', 'operational', 'structure']);
    expect(getKpiGroups('outro')).toEqual([{ id: 'all', label: 'finance_view:kpi_groups.all' }]);
  });

  it('filtra pelo tipo de análise do servidor e mantém o que ainda não tem tipo', () => {
    const items = [kpi('a'), kpi('b'), kpi('novo')];
    const analysis = { a: 'evolution', b: 'snapshot' };
    expect(filterKpisByGroup('global', items, analysis).map(k => k.name)).toEqual(['a', 'novo']);
    expect(filterKpisByGroup('fixed', items, analysis).map(k => k.name)).toEqual(['b', 'novo']);
    expect(filterKpisByGroup('all', items, analysis)).toBe(items);
    expect(filterKpisByGroup('fixed', items, {})).toBe(items);
  });

  it('tendência e cor seguem o sinal; alerta muda o cartão', () => {
    expect(getKpiVisualMeta('Margem', 1, 'number', 'card' as never).trend).toBe('up');
    expect(getKpiVisualMeta('x', -1, 'percent', 'card' as never).trend).toBe('down');
    expect(getKpiVisualMeta('x', 0, 'percent', 'card' as never).trend).toBe('flat');
    const money = getKpiVisualMeta('Caixa', -5, 'currency', 'card' as never);
    expect(money.trend).toBeNull();
    expect(money.colorClass).toContain('text-red-600');
    expect(getKpiVisualMeta('x', 1, 'number', 'alert').cardClass).toContain('border-amber-400/70');
  });

  it('tipo de gráfico: preferência do servidor, depois formato e nome', () => {
    expect(getPreferredChartType('x', 'percent', { x: 'area' })).toBe('area');
    expect(getPreferredChartType('x', 'percent')).toBe('donut');
    expect(getPreferredChartType('Evolução da receita', 'currency')).toBe('line');
    expect(getPreferredChartType('Lucro acumulado', 'currency')).toBe('area');
    expect(getPreferredChartType('Receita', 'currency')).toBe('bar');
  });

  it('decide quando é gráfico e quando expande', () => {
    expect(shouldShowAsChart('a', { a: 'graph' })).toBe(true);
    expect(shouldShowAsChart('a', { a: 'card' })).toBe(false);
    expect(shouldShowAsChart('a')).toBe(false);
    expect(isExpandableKpi('a', 'graph')).toBe(true);
    expect(isExpandableKpi('a', 'alert')).toBe(true);
    expect(isExpandableKpi('a', 'card' as never, { a: true })).toBe(true);
    expect(isExpandableKpi('a', 'card' as never)).toBe(false);
  });
});
