import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { InventoryHistoryTable } from '../InventoryHistoryTable';

(globalThis as unknown as { React: typeof React }).React = React;

vi.mock('next-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, fallback?: string) => fallback ?? key,
    i18n: { language: 'pt' },
  }),
}));
vi.mock('@/lib/context/CurrencyContext', () => ({
  useFormatCurrency: () => (v: number) => `R$ ${v.toFixed(2)}`,
  useCurrency: () => ({ currency: 'BRL' }),
}));

const base = {
  isLoading: false,
  productNameMap: { p1: 'Shampoo' },
  unitNameMap: { u1: 'Matriz' },
  movementsRelationLookups: {},
  movementsTable: null,
};
const rows = [
  { id: 'm1', data: { productId: { id: 'p1' }, unitId: 'u1', type: 'In', quantity: 4, cost: 30, reason: 'Purchase', paymentStatus: 'Pending' } },
  { id: 'm2', data: { productId: 'sumido', type: 'Out', quantity: 2 } },
] as never[];

describe('InventoryHistoryTable', () => {
  it('mostra carregando e, sem movimentos, o estado vazio', () => {
    const view = render(<InventoryHistoryTable {...base} movements={[]} isLoading />);
    expect(screen.getByText('Sincronizando auditoria...')).toBeInTheDocument();
    view.rerender(<InventoryHistoryTable {...base} movements={[]} />);
    expect(screen.getByText('Sem movimentações')).toBeInTheDocument();
  });

  it('mostra entrada e saída com sinal, nomes, valor e os textos de quem não foi achado', () => {
    render(<InventoryHistoryTable {...base} movements={rows} />);
    const [, entrada, saida] = screen.getAllByRole('row');
    const e = within(entrada);
    expect(e.getByText('Shampoo')).toBeInTheDocument();
    expect(e.getByText('Matriz')).toBeInTheDocument();
    expect(e.getByText('Entrada')).toBeInTheDocument();
    expect(e.getByText('+4')).toBeInTheDocument();
    expect(e.getByText('R$ 30.00')).toBeInTheDocument();
    expect(e.getByText('Pending')).toBeInTheDocument();
    const s = within(saida);
    expect(s.getByText('Desconhecido')).toBeInTheDocument();
    expect(s.getByText('Unidade Geral')).toBeInTheDocument();
    expect(s.getByText('Saída')).toBeInTheDocument();
    expect(s.getByText('-2')).toBeInTheDocument();
    expect(s.queryByText(/R\$/)).toBeNull();
  });
});
