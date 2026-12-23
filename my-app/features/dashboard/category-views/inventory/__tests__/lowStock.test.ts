import { describe, it, expect } from 'vitest';
import { isLowStock, isLowStockRow } from '../lowStock';

describe('isLowStock (CP-8)', () => {
  it('mínimos diferentes por unidade: 6 disponíveis é baixo com mínimo 10 e não é com mínimo 2', () => {
    expect(isLowStock(6, 0, 10)).toBe(true);
    expect(isLowStock(6, 0, 2)).toBe(false);
  });

  it.each([undefined, null, ''])('sem mínimo gravado (%s) vale 5', (minimum) => {
    expect(isLowStock(5, 0, minimum)).toBe(true);
    expect(isLowStock(6, 0, minimum)).toBe(false);
  });

  it('mínimo 0 só acusa sem disponível, e a reserva conta', () => {
    expect(isLowStock(1, 0, 0)).toBe(false);
    expect(isLowStock(3, 3, 0)).toBe(true);
    expect(isLowStock(8, 3, undefined)).toBe(true);
  });

  it('linha ausente é estoque zero', () => {
    expect(isLowStockRow(undefined)).toBe(true);
    expect(isLowStockRow({ stock: 20, reserved: 2, reorderPoint: 18 })).toBe(true);
    expect(isLowStockRow({ stock: 20, reserved: 2, reorderPoint: 17 })).toBe(false);
  });
});
