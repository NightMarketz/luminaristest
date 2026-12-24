import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { UnitStockRow } from '../UnitStockRow';

(globalThis as unknown as { React: typeof React }).React = React;

const mocks = vi.hoisted(() => ({ actions: null as unknown }));

vi.mock('next-i18next', () => ({
  useTranslation: () => ({ t: (key: string, fallback?: string) => fallback ?? key }),
}));
vi.mock('@/features/dashboard/shared/hooks/useRenderTypedValue', () => ({
  useRenderTypedValue: () => (v: number, _type: string, opts: { numberFormat?: string }) => `${opts.numberFormat}:${v}`,
}));
vi.mock('../../../shared/components/RowActionsCell', () => ({
  RowActionsCell: (props: unknown) => { mocks.actions = props; return <td />; },
}));

const unit = { id: 'u1', data: { name: 'Matriz' } };
const schema = { fields: [{ name: 'salePrice', numberFormat: 'currency' }] };
const stock = (qty: number) => ({ id: 'i1', data: { stock: qty, salePrice: 9 } });

function row(stockData?: ReturnType<typeof stock>, extra: Partial<React.ComponentProps<typeof UnitStockRow>> = {}) {
  cleanup();
  render(
    <table><tbody>
      <UnitStockRow unit={unit} stockData={stockData} unitOfMeasure="CX" inventoryTableId="t-pu" inventorySchema={schema}
        onEditSuccess={() => {}} orderedCols={['unit', 'price', 'quantity', 'actions']} {...extra} />
    </tbody></table>,
  );
}
const actions = () => mocks.actions as { isWidgetMode: boolean; record: { id: string }; tableId: string };

beforeEach(() => { mocks.actions = null; });

describe('UnitStockRow', () => {
  it('mostra unidade, preço no formato do campo e a quantidade', () => {
    row(stock(20));
    expect(screen.getByText('Matriz')).toBeInTheDocument();
    expect(screen.getByText('currency:9')).toBeInTheDocument();
    expect(screen.getByText('20')).toHaveClass('text-emerald-500');
    expect(screen.queryByText('BAIXO')).toBeNull();
  });

  it('marca BAIXO de 1 a 5 e não marca zerado', () => {
    row(stock(5));
    expect(screen.getByText('BAIXO')).toBeInTheDocument();
    row(stock(6));
    expect(screen.queryByText('BAIXO')).toBeNull();
    row(stock(0));
    expect(screen.queryByText('BAIXO')).toBeNull();
    expect(screen.getByText('0')).toHaveClass('text-gray-300');
  });

  it('BAIXO segue o mínimo da unidade e desconta a reserva', () => {
    const line = (data: Record<string, unknown>) => ({ id: 'i1', data: { salePrice: 9, ...data } }) as never;
    row(line({ stock: 9, reorderPoint: 10 }));
    expect(screen.getByText('BAIXO')).toBeInTheDocument();
    row(line({ stock: 3, reorderPoint: 2 }));
    expect(screen.queryByText('BAIXO')).toBeNull();
    row(line({ stock: 8, reserved: 3 }));
    expect(screen.getByText('BAIXO')).toBeInTheDocument();
  });

  it('mostra o selo de vencido da unidade', () => {
    row({ id: 'i1', data: { stock: 9, salePrice: 9, nextExpiryDate: '2020-01-31T00:00:00.000Z' } } as never);
    expect(screen.getByText('Vencido')).toBeInTheDocument();
  });

  it('editar só existe com registro de estoque e schema', () => {
    row(stock(1));
    expect(actions()).toMatchObject({ isWidgetMode: false, tableId: 't-pu', record: { id: 'i1' } });
    row(undefined);
    expect(actions().isWidgetMode).toBe(true);
    row(stock(1), { inventorySchema: null });
    expect(actions().isWidgetMode).toBe(true);
  });
});
