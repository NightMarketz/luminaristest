import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useInventoryLogic } from '../useInventoryLogic';

const mocks = vi.hoisted(() => ({ notify: vi.fn() }));
vi.mock('@/lib/notifications/notify', () => ({ notify: mocks.notify }));
vi.mock('next-i18next', () => ({ useTranslation: () => ({ i18n: { language: 'pt' } }) }));

const rec = (id: string, data: Record<string, unknown>) => ({ id, data }) as never;

const products = [rec('p1', { name: 'Tinta' }), rec('p2', { name: 'Álcool' }), rec('p3', { name: 'Cera' })];
const units = [rec('u1', { name: 'Matriz' }), rec('u2', {})];
const inventoryLookup = {
  p1: { u1: rec('pu1', { stock: 20, reserved: 2, salePrice: 10 }) },
  p2: { u1: rec('pu2', { stock: 8, reserved: 3, salePrice: 4 }) },
  p3: { u1: rec('pu3', { stock: 6, salePrice: 1 }) },
};
const movements = [
  rec('m1', { type: 'Out', date: '2026-01-02', reason: 'Venda' }),
  rec('m2', { date: '2026-03-01', reason: 'Ajuste' }),
  rec('m3', { type: 'In', date: '2026-02-01', reason: 'Compra' }),
];

function setup(over: Partial<Parameters<typeof useInventoryLogic>[0]> = {}) {
  const onSaveInlinePrice = vi.fn().mockResolvedValue(undefined);
  const props = { products, units, inventoryLookup, movements, onSaveInlinePrice, ...over };
  return { onSaveInlinePrice, ...renderHook(() => useInventoryLogic(props)) };
}
const ids = (rows: { id: string }[]) => rows.map(r => r.id);

beforeEach(() => vi.clearAllMocks());

describe('useInventoryLogic', () => {
  it('lista produtos em ordem de nome, filtra pela busca e pelo estoque baixo (disponível até 5)', () => {
    const { result } = setup();
    expect(ids(result.current.filteredProducts)).toEqual(['p2', 'p3', 'p1']);
    act(() => result.current.setQuery('cer'));
    expect(ids(result.current.filteredProducts)).toEqual(['p3']);
    act(() => result.current.setQuery(''));
    act(() => result.current.setLowStockOnly(true));
    // p2: 8 - 3 = 5 entra; p3: 6 disponíveis não entra.
    expect(ids(result.current.filteredProducts)).toEqual(['p2']);
  });

  it('inativo sem saldo some; com saldo continua, fora do estoque baixo e dos críticos', () => {
    const { result } = setup({
      products: [...products, rec('i0', { name: 'Zerado', isActive: false }), rec('i3', { name: 'Resto', isActive: false })],
      inventoryLookup: { ...inventoryLookup, i0: { u1: rec('pu4', { stock: 0 }) }, i3: { u1: rec('pu5', { stock: 3, salePrice: 2 }) } },
    });
    expect(ids(result.current.filteredProducts)).toEqual(['p2', 'p3', 'i3', 'p1']);
    expect(result.current.stats).toEqual({ totalSkus: 4, totalItems: 37, criticalItems: 1, expiringItems: 0, expiredItems: 0, totalValue: 244 });
    act(() => result.current.setLowStockOnly(true));
    expect(ids(result.current.filteredProducts)).toEqual(['p2']);
  });

  it('soma itens, valor e críticos, e o filtro de unidade restringe as colunas', () => {
    const { result } = setup();
    expect(result.current.stats).toEqual({ totalSkus: 3, totalItems: 34, criticalItems: 1, expiringItems: 0, expiredItems: 0, totalValue: 238 });
    expect(result.current.unitOptions).toEqual([{ id: 'u1', name: 'Matriz' }, { id: 'u2', name: 'Unidade' }]);
    act(() => result.current.setUnitFilter('u2'));
    expect(ids(result.current.activeUnits)).toEqual(['u2']);
  });

  it('com mínimos diferentes, o estoque baixo mostra só a linha da unidade em falta', () => {
    const product = products[0];
    const lines = { u1: rec('a', { stock: 6, reorderPoint: 10 }), u2: rec('b', { stock: 6, reorderPoint: 2 }) };
    const { result } = setup({ products: [product], inventoryLookup: { p1: lines } });
    const shown = () => result.current.activeUnits.filter(u => result.current.matchesRowFilter(product, u.id, lines[u.id as 'u1']));
    expect(result.current.hasRowFilter).toBe(false);
    expect(ids(shown())).toEqual(['u1', 'u2']);
    act(() => result.current.setLowStockOnly(true));
    expect(result.current.hasRowFilter).toBe(true);
    expect(ids(result.current.filteredProducts)).toEqual(['p1']);
    expect(ids(shown())).toEqual(['u1']);
    expect(result.current.stats.criticalItems).toBe(1);
    // A unidade escolhida não está em falta: o produto sai da lista.
    act(() => result.current.setUnitFilter('u2'));
    expect(ids(result.current.filteredProducts)).toEqual([]);
  });

  it('filtros e contadores de validade; limpar a data tira das duas listas', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2027-01-31T15:00:00Z'));
    try {
      const lookup = (p1: unknown) => ({
        p1: { u1: rec('a', { stock: 9, nextExpiryDate: p1 }) },
        p2: { u1: rec('b', { stock: 9, nextExpiryDate: '2027-02-10T00:00:00.000Z' }) },
        p3: { u1: rec('c', { stock: 9 }) },
      });
      const { result } = setup({ inventoryLookup: lookup('2027-01-30T00:00:00.000Z') });
      expect(result.current.stats).toMatchObject({ expiredItems: 1, expiringItems: 1 });
      act(() => result.current.setExpiryFilter('expired'));
      expect(ids(result.current.filteredProducts)).toEqual(['p1']);
      act(() => result.current.setExpiryFilter('expiring'));
      expect(ids(result.current.filteredProducts)).toEqual(['p2']);

      const cleared = setup({ inventoryLookup: lookup(null) }).result;
      expect(cleared.current.stats).toMatchObject({ expiredItems: 0, expiringItems: 1 });
      act(() => cleared.current.setExpiryFilter('expired'));
      expect(cleared.current.filteredProducts).toEqual([]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('aba aberta na virada do dia: cada unidade vira no seu fuso, sem recarregar nem clicar', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2027-02-01T02:58:30Z')); // 23:58 de 31/01 em São Paulo, 22:58 em Manaus
    try {
      const { result } = setup({
        units: [rec('u1', { timeZone: 'America/Sao_Paulo' }), rec('u2', { timeZone: 'America/Manaus' })],
        inventoryLookup: {
          p1: { u1: rec('a', { stock: 9, nextExpiryDate: '2027-01-31' }) },
          p2: { u2: rec('b', { stock: 9, nextExpiryDate: '2027-01-31' }) },
        },
      });
      const { filteredProducts } = result.current;
      expect(result.current.stats).toMatchObject({ expiredItems: 0, expiringItems: 2 });
      act(() => void vi.advanceTimersByTime(60_000));
      expect(result.current.filteredProducts).toBe(filteredProducts); // o dia não mudou: nada é refeito
      act(() => void vi.advanceTimersByTime(60_000));
      expect(result.current.stats).toMatchObject({ expiredItems: 1, expiringItems: 1 });
      act(() => void vi.advanceTimersByTime(60 * 60_000));
      expect(result.current.stats).toMatchObject({ expiredItems: 2, expiringItems: 0 });
    } finally {
      vi.useRealTimers();
    }
  });

  it('pagina o estoque em 25 e volta à página 1 quando a busca muda', () => {
    const many = Array.from({ length: 30 }, (_, i) => rec(`x${i}`, { name: `Item ${String(i).padStart(2, '0')}` }));
    const { result } = setup({ products: many, inventoryLookup: {} });
    expect(result.current.totalStockPages).toBe(2);
    act(() => result.current.setStockPage(2));
    expect(result.current.paginatedProducts).toHaveLength(5);
    act(() => result.current.setQuery('Item'));
    expect(result.current.stockPage).toBe(1);
  });

  it('histórico vem do mais novo ao mais velho e o filtro de fluxo trata sem tipo como Entrada', () => {
    const { result } = setup();
    expect(ids(result.current.filteredMovements)).toEqual(['m2', 'm3', 'm1']);
    act(() => result.current.setMovementsPage(2));
    act(() => result.current.setMovementsTypeFilter('In'));
    expect(result.current.movementsPage).toBe(1);
    expect(ids(result.current.filteredMovements)).toEqual(['m2', 'm3']);
    act(() => result.current.setMovementsQuery('compra'));
    expect(ids(result.current.filteredMovements)).toEqual(['m3']);
  });

  it('salvar preço fecha a edição; falha avisa e mantém o valor digitado', async () => {
    const { result, onSaveInlinePrice } = setup();
    act(() => { result.current.setEditingPriceId('pu1'); result.current.setEditingPriceValue('12'); });
    await act(() => result.current.handleSaveInlinePrice('pu1', 12));
    expect(onSaveInlinePrice).toHaveBeenCalledWith('pu1', 12);
    expect(result.current.editingPriceId).toBeNull();
    expect(result.current.editingPriceValue).toBe('');

    onSaveInlinePrice.mockRejectedValueOnce(new Error('sem permissão'));
    act(() => { result.current.setEditingPriceId('pu2'); result.current.setEditingPriceValue('9'); });
    await act(() => result.current.handleSaveInlinePrice('pu2', 9));
    expect(mocks.notify).toHaveBeenCalledWith('sem permissão', 'error');
    expect(result.current.editingPriceId).toBe('pu2');
    expect(result.current.editingPriceValue).toBe('9');
    expect(result.current.isSavingPrice).toBe(false);
  });
});
