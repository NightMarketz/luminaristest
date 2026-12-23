import { describe, it, expect, vi } from 'vitest';
import { formatCurrency, formatDateNumericBR } from '@/features/dashboard/shared/utils/formatters';
import { formatKpiValue } from '@/features/dashboard/category-views/finance/utils/kpiHelpers';
import { formatKpiDisplayValue, getReadablePeriodInfo } from '@/features/dashboard/category-views/finance/components/analytics/dashboard/kpiUtils';
import { render } from '@testing-library/react';
import { SortSelect } from '@/features/dashboard/category-views/shared/SortSelect';

/**
 * Lote 2 (L12–L15): formatadores seguem o idioma da tela e a moeda pedida não muda.
 */

describe('L15 — formatCurrency mantém a moeda pedida quando o idioma falha', () => {
  it('idioma válido formata com a moeda pedida (comportamento atual preservado)', () => {
    expect(formatCurrency(10, 'pt-BR', 'BRL')).toContain('R$');
  });

  it('idioma inválido não cai para USD quando a moeda pedida é BRL', () => {
    const out = formatCurrency(10, 'xx_invalido', 'BRL');
    // en-US formata BRL como "R$"; o bug antigo saía como "$10.00" (USD).
    expect(out.startsWith('R$')).toBe(true);
  });
});

describe('L13 — data só de dia não muda de dia por fuso', () => {
  it('2026-07-08 sai como 7/8/2026 em en-US (sem deslocar o dia)', () => {
    expect(formatDateNumericBR('2026-07-08', 'en-US')).toBe('7/8/2026');
  });

  it('padrão continua dd/mm/yyyy em pt-BR', () => {
    expect(formatDateNumericBR('2026-07-08')).toBe('08/07/2026');
  });
});

describe('L12 — funções de KPI seguem o idioma informado', () => {
  it('número em en-US usa vírgula de milhar e ponto decimal', () => {
    expect(formatKpiValue(1234.5, 'number', undefined, undefined, 'en-US')).toBe('1,234.5');
  });

  it('sem idioma informado, o padrão pt-BR continua', () => {
    expect(formatKpiValue(1234.5, 'number')).toBe('1.234,5');
  });

  it('moeda em en-US mantém o real (R$), sem trocar a moeda', () => {
    const out = formatKpiValue(1234.5, 'currency', undefined, undefined, 'en-US');
    expect(out).toContain('R$');
    expect(out).toContain('1,234.50');
  });

  it('formatKpiDisplayValue repassa o idioma para número', () => {
    expect(formatKpiDisplayValue(1234.5, 'number', undefined, undefined, 'en-US')).toBe('1,234.5');
  });

  it('getReadablePeriodInfo usa o idioma informado nas datas', () => {
    const pt = getReadablePeriodInfo('thisYear', 'pt-BR').current;
    const en = getReadablePeriodInfo('thisYear', 'en-US').current;
    expect(en).not.toBe(pt);
  });
});

const lang = vi.hoisted(() => ({ value: 'de' }));
vi.mock('next-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, def?: unknown) => (typeof def === 'string' ? def : key),
    i18n: { language: lang.value },
  }),
}));

describe('L14 — lista de ordenação segue o idioma do app', () => {
  const records = [{ id: '1', data: { ä: 'x', z: 'y' } }];

  it('idioma alemão: ä fica antes de z', () => {
    lang.value = 'de';
    const { container, unmount } = render(<SortSelect value={null} onChange={() => {}} records={records} />);
    const opts = Array.from(container.querySelectorAll('option')).map((o) => o.textContent);
    expect(opts.indexOf('ä')).toBeLessThan(opts.indexOf('z'));
    unmount();
  });

  it('idioma sueco: ä fica depois de z (ordem do app, não do navegador)', () => {
    lang.value = 'sv';
    const { container, unmount } = render(<SortSelect value={null} onChange={() => {}} records={records} />);
    const opts = Array.from(container.querySelectorAll('option')).map((o) => o.textContent);
    expect(opts.indexOf('z')).toBeLessThan(opts.indexOf('ä'));
    unmount();
  });
});
