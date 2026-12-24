import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { InventoryTable } from '../InventoryTable';
import { InventoryFilterBar } from '../InventoryFilterBar';
import { useInventoryLogic } from '../../hooks/useInventoryLogic';

(globalThis as unknown as { React: typeof React }).React = React;

const i18n = vi.hoisted(() => ({ language: 'pt' }));
const t = vi.hoisted(() => (key: string, fallback?: unknown) => (typeof fallback === 'string' ? fallback : key));
vi.mock('next-i18next', () => ({ useTranslation: () => ({ t, i18n }) }));
vi.mock('@/lib/notifications/notify', () => ({ notify: vi.fn() }));
vi.mock('@/lib/context/CurrencyContext', () => ({
  useCurrency: () => ({ currency: 'BRL' }),
  SUPPORTED_CURRENCIES: [{ code: 'BRL', symbol: 'R$', locale: 'pt-BR' }],
}));

const rec = (id: string, data: Record<string, unknown>) => ({ id, data }) as never;
const products = [rec('p1', { name: 'Tinta' }), rec('p2', { name: 'Cera' })];
const units = [rec('u1', { name: 'Matriz', timeZone: 'America/Sao_Paulo' }), rec('u2', { name: 'Filial', timeZone: 'America/Sao_Paulo' })];
const inventoryLookup = {
  p1: {
    u1: rec('a', { stock: 6, reorderPoint: 10 }),
    u2: rec('b', { stock: 6, reorderPoint: 2, nextExpiryDate: '2027-01-30T00:00:00.000Z' }),
  },
  p2: { u1: rec('c', { stock: 50 }) },
};
const noop = () => {};

function Screen() {
  const logic = useInventoryLogic({ products, units, inventoryLookup, movements: [], onSaveInlinePrice: async () => {} });
  return (
    <>
      <InventoryFilterBar activeTab="stock" {...logic} />
      <InventoryTable
        {...logic}
        onSavePrice={noop}
        onOpenMovementModal={noop}
        inventoryLookup={inventoryLookup}
        inventoryTable={null}
        inventoryRelationLookups={{}}
      />
    </>
  );
}
const rowOf = (text: string) => screen.queryAllByText(text).map(el => el.closest('tr')).find(Boolean) ?? null;

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2027-01-31T15:00:00Z')); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('Aba de estoque — alertas por unidade (CP-8, CP-10)', () => {
  it('estoque baixo mostra só a unidade em falta e volta ao normal ao desligar', () => {
    render(<Screen />);
    fireEvent.click(rowOf('Tinta')!);
    expect(rowOf('Matriz')).not.toBeNull();
    expect(rowOf('Filial')).not.toBeNull();

    fireEvent.click(screen.getByText('Estoque baixo'));
    expect(rowOf('Cera')).toBeNull();
    expect(rowOf('Matriz')).not.toBeNull();
    expect(rowOf('Filial')).toBeNull();

    fireEvent.click(screen.getByText('Estoque baixo'));
    expect(rowOf('Filial')).not.toBeNull();
  });

  it('vencidos: contador, filtro e selo na linha da unidade', () => {
    render(<Screen />);
    // Recolhido, o produto já avisa.
    expect(rowOf('Tinta')).toHaveTextContent('Vencido');
    expect(rowOf('Cera')).not.toHaveTextContent('Vencido');

    fireEvent.change(screen.getByLabelText('Validade'), { target: { value: 'expired' } });
    fireEvent.click(rowOf('Tinta')!);
    expect(rowOf('Cera')).toBeNull();
    expect(rowOf('Matriz')).toBeNull();
    expect(rowOf('Filial')).toHaveTextContent('Vencido');

    fireEvent.change(screen.getByLabelText('Validade'), { target: { value: 'expiring' } });
    expect(rowOf('Tinta')).toBeNull();
  });
});
