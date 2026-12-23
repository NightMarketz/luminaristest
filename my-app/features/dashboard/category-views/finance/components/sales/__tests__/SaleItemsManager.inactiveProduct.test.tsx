import React from 'react';
import { describe, it, expect, vi } from 'vitest';

(globalThis as unknown as { React: typeof React }).React = React;
import { render } from '@testing-library/react';
import { SaleItemsManager } from '../create/SaleItemsManager';
import type { NewSaleItem } from '../../../types/sales.types';

type Filter = ((r: { data: Record<string, unknown> }) => boolean) | undefined;
const seen = vi.hoisted(() => ({ filters: {} as Record<string, unknown[]> }));

vi.mock('@/lib/context/CurrencyContext', () => ({ useFormatCurrency: () => (v: number) => String(v) }));
vi.mock('@/features/dashboard/components/forms/RelationSelector', () => ({
  default: ({ name, filterRecord }: { name: string; filterRecord?: unknown }) => {
    (seen.filters[name] ??= []).push(filterRecord);
    return null;
  },
}));

const element = (variant: 'products' | 'services', fieldName: string) => (
  <SaleItemsManager
    items={[{ id: 'tmp-1', quantity: 1, unitPrice: 0 } as NewSaleItem]}
    variant={variant}
    unitId="u1"
    saleItemsFields={[{ name: fieldName, label: fieldName, type: 'relation', relation: { targetTable: 't' } }] as never}
    stockIndex={{}}
    onAddItem={vi.fn()}
    onRemoveItem={vi.fn()}
    onUpdateItem={vi.fn()}
    discountAmount={0}
    onDiscountChange={vi.fn()}
    subtotal={0}
    totalAmount={0}
    formatCurrency={String}
  />
);

describe('SaleItemsManager — produto inativo', () => {
  it('o seletor de produto esconde o inativo e o filtro não muda entre renders', () => {
    const { rerender } = render(element('products', 'productId'));
    rerender(element('products', 'productId'));
    const filters = seen.filters.productId as Filter[];
    expect(new Set(filters).size).toBe(1);
    expect(filters[0]?.({ data: { isActive: false } })).toBe(false);
    expect(filters[0]?.({ data: {} })).toBe(true);
  });

  it('o seletor de serviço segue sem filtro', () => {
    render(element('services', 'serviceId'));
    expect(seen.filters.serviceId.every(f => f === undefined)).toBe(true);
  });
});
