import React from 'react';
import { describe, it, expect, vi } from 'vitest';

(globalThis as unknown as { React: typeof React }).React = React;
import { render, screen } from '@testing-library/react';
import { SaleItemsManager } from '../create/SaleItemsManager';
import { expiredProductError } from '../../../utils/expiredProductError';
import type { NewSaleItem } from '../../../types/sales.types';

vi.mock('next-i18next', () => ({ useTranslation: () => ({ t: (key: string, fallback?: string) => fallback ?? key }) }));
vi.mock('@/lib/context/CurrencyContext', () => ({ useFormatCurrency: () => (v: number) => String(v) }));
vi.mock('@/features/dashboard/components/forms/RelationSelector', () => ({ default: () => null }));

const show = (expired: boolean, unitId = 'u1') => render(
  <SaleItemsManager
    items={[{ id: 'tmp-1', quantity: 1, unitPrice: 10, productId: 'p1' } as NewSaleItem]}
    variant="products"
    unitId={unitId}
    saleItemsFields={[{ name: 'productId', label: 'productId', type: 'relation', relation: { targetTable: 't' } }] as never}
    stockIndex={{ 'p1|u1': { stock: 4, reserved: 0, salePrice: 10, expired }, 'p1|u2': { stock: 4, reserved: 0, salePrice: 10 } }}
    onAddItem={vi.fn()}
    onRemoveItem={vi.fn()}
    onUpdateItem={vi.fn()}
    discountAmount={0}
    onDiscountChange={vi.fn()}
    subtotal={10}
    totalAmount={10}
    formatCurrency={String}
  />,
);

describe('Nova venda — produto vencido (CP-11)', () => {
  it('o produto escolhido leva o selo só na unidade em que venceu', () => {
    show(true);
    expect(screen.getByText('Vencido')).toBeInTheDocument();
  });

  it('sem vencimento naquela unidade, não há selo', () => {
    show(true, 'u2');
    expect(screen.queryByText('Vencido')).toBeNull();
  });

  it('a recusa do servidor vira nome e data escritos no dia certo; outro erro segue como veio', () => {
    const err = Object.assign(new Error('x'), { code: 'PRODUCT_EXPIRED', details: { productName: 'Tinta', nextExpiryDate: '2027-01-31' } });
    expect(expiredProductError(err)).toEqual({ product: 'Tinta', date: '31/01/2027' });
    expect(expiredProductError(new Error('sem estoque'))).toBeNull();
    expect(expiredProductError(undefined)).toBeNull();
  });
});
