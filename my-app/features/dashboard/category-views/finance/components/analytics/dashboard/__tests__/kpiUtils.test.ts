import { describe, it, expect, vi, afterEach } from 'vitest';
import { formatKpiDisplayValue, getTrend, getReadablePeriodInfo, getPreviousPeriodLabel } from '../kpiUtils';

const day = (y: number, m: number, d: number) => new Date(y, m, d).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
const month = (y: number, m: number) => new Date(y, m, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });

afterEach(() => { vi.useRealTimers(); });

describe('kpiUtils do painel', () => {
  it('formata percentual e moeda, com o formatador recebido na frente', () => {
    expect(formatKpiDisplayValue(7.25, 'percent')).toBe('7.3%');
    expect(formatKpiDisplayValue(5, 'currency', 'BRL', v => `x${v}`)).toBe('x5');
    expect(formatKpiDisplayValue(5, 'currency')).toContain('R$');
    expect(formatKpiDisplayValue(5, 'number')).not.toContain('R$');
  });

  it('tendência: variação sobre o anterior, com "bom" invertido quando menor é melhor', () => {
    expect(getTrend(120, 100)).toEqual({ value: '20.0', isPositive: true, isGood: true, formatted: '▲ 20.0%' });
    expect(getTrend(80, 100, false)).toMatchObject({ isPositive: false, isGood: true, formatted: '▼ 20.0%' });
    // Base negativa: subir de -100 para -50 é melhora.
    expect(getTrend(-50, -100)).toMatchObject({ isPositive: true });
    expect([getTrend(1, undefined), getTrend(1, 0), getTrend(100.05, 100)]).toEqual([null, null, null]);
  });

  it('intervalos do período a partir de hoje', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 5, 17, 12)); // quarta, 17/06/2026
    expect(getReadablePeriodInfo('today').previous).toBe(`Ontem (${day(2026, 5, 16)})`);
    expect(getReadablePeriodInfo('thisWeek')).toMatchObject({
      current: `${day(2026, 5, 14)} – ${day(2026, 5, 17)}`, previous: `${day(2026, 5, 7)} – ${day(2026, 5, 13)}`,
    });
    expect(getReadablePeriodInfo('thisMonth')).toMatchObject({
      current: `${day(2026, 5, 1)} – ${day(2026, 5, 17)}`, previous: `${day(2026, 4, 1)} – ${day(2026, 4, 31)}`,
    });
    expect(getReadablePeriodInfo('last30Days').previous).toBe(`${day(2026, 3, 18)} – ${day(2026, 4, 17)}`);
    expect(getReadablePeriodInfo('lastMonth')).toMatchObject({ current: month(2026, 4), previous: month(2026, 3) });
    expect(getReadablePeriodInfo('thisYear').previous).toBe('Ano anterior (2025)');
    expect(getReadablePeriodInfo('livre').label).toBe('livre');
  });

  it('rótulo do período anterior usa o tradutor recebido', () => {
    expect(['today', 'thisWeek', 'last30Days', 'thisYear', 'x'].map(p => getPreviousPeriodLabel(p))).toEqual(
      ['ontem', 'semana passada', '30d anteriores', 'ano passado', 'mês passado'],
    );
    expect(getPreviousPeriodLabel('today', key => key)).toBe('analytics.period.vs_yesterday');
  });
});
