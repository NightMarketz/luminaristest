import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

(globalThis as unknown as { React: typeof React }).React = React;
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react';
import { ProductsTable } from '../ProductsTable';

vi.mock('../../../../shared/hooks/useRenderTypedValue', () => ({
  useRenderTypedValue: () => (_f: unknown, v: unknown) => String(v ?? ''),
}));
vi.mock('../../../../shared/components/EditRecordAction', () => ({ default: () => null }));

const rec = (id: string, data: Record<string, unknown>) => ({ id, data }) as never;
const active = rec('p1', { name: 'Tinta' });
const inactive = rec('p2', { name: 'Cera', isActive: false });

function table(over: Partial<React.ComponentProps<typeof ProductsTable>> = {}) {
  const onSetActive = vi.fn().mockResolvedValue(undefined);
  const onDeleteConfirm = vi.fn().mockResolvedValue(undefined);
  render(
    <ProductsTable
      products={[active, inactive]}
      units={[rec('u1', { name: 'Matriz' }), rec('u2', { name: 'Filial' })]}
      inventoryLookup={{ p1: { u1: rec('i1', { stock: 7 }), u2: rec('i2', { stock: 0 }) } } as never}
      productTableId="t-p"
      productSchema={{ schema: { fields: [{ name: 'name', type: 'string' }, { name: 'isActive', type: 'boolean' }] } }}
      inventoryTableId="t-pu"
      inventorySchema={{ schema: { fields: [] } }}
      onProductEdit={() => {}}
      onInventoryEdit={() => {}}
      onDeleteConfirm={onDeleteConfirm}
      onSetActive={onSetActive}
      {...over}
    />,
  );
  return { onSetActive, onDeleteConfirm };
}
const rowOf = (name: string) => screen.getAllByText(name)[0].closest('tr') as HTMLElement;
const refused = () => Object.assign(new Error('Cannot deactivate this product because it is linked to active sales transactions.'), { status: 400 });

beforeEach(() => cleanup());

describe('ProductsTable — inativar, reativar e apagar', () => {
  it('inativar mostra o saldo por unidade e só grava depois de confirmar', async () => {
    const { onSetActive } = table();
    fireEvent.click(screen.getByRole('button', { name: 'Inativar: Tinta' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Matriz: 7 UN')).toBeInTheDocument();
    expect(within(dialog).queryByText(/Filial/)).toBeNull();
    expect(onSetActive).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole('button', { name: /inativar/i }));
    await waitFor(() => expect(onSetActive).toHaveBeenCalledWith(active, false));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('o inativo leva selo e reativa sem diálogo', () => {
    const { onSetActive } = table();
    expect(within(rowOf('Cera')).getByText('Inativo')).toBeInTheDocument();
    expect(within(rowOf('Tinta')).queryByText('Inativo')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Reativar: Cera' }));
    expect(onSetActive).toHaveBeenCalledWith(inactive, true);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('apagar recusado pelo servidor explica e oferece inativar', async () => {
    const { onSetActive } = table({ onDeleteConfirm: vi.fn().mockRejectedValue(refused()) });
    fireEvent.click(within(rowOf('Tinta')).getByTitle('Apagar'));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Sim, apagar' }));
    expect(await screen.findByText(/não pode ser apagado/)).toBeInTheDocument();
    expect(screen.queryByText(/Cannot deactivate/)).toBeNull();
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /inativar/i }));
    await waitFor(() => expect(onSetActive).toHaveBeenCalledWith(active, false));
  });

  it('erro que não é recusa fica no diálogo de apagar', async () => {
    table({ onDeleteConfirm: vi.fn().mockRejectedValue(new Error('Sem conexão')) });
    fireEvent.click(within(rowOf('Tinta')).getByTitle('Apagar'));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Sim, apagar' }));
    expect(await screen.findByText('Sem conexão')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sim, apagar' })).toBeInTheDocument();
  });

  it('conta sem o campo isActive não mostra o botão', () => {
    table({ onSetActive: undefined });
    expect(screen.queryByRole('button', { name: /Inativar|Reativar/ })).toBeNull();
  });
});

describe('ProductsTable — unidade de medida (CP-15)', () => {
  it('a quantidade sai na unidade do produto; sem o campo, em UN', () => {
    table({
      products: [rec('p1', { name: 'Tinta', unitOfMeasure: 'CX' }), rec('p3', { name: 'Cera' })],
      inventoryLookup: { p1: { u1: rec('i1', { stock: 10 }) }, p3: { u1: rec('i3', { stock: 4 }) } } as never,
    });
    expect(within(rowOf('Tinta')).getByText('10 CX')).toBeInTheDocument();
    expect(within(rowOf('Cera')).getByText('4 UN')).toBeInTheDocument();
  });
});
