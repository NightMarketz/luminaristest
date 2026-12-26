import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';

(globalThis as unknown as { React: typeof React }).React = React;
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { ProductsTable } from '../ProductsTable';
import { groupVariants } from '../../utils/variantGroups';

vi.mock('../../../../shared/hooks/useRenderTypedValue', () => ({
  useRenderTypedValue: () => (_f: unknown, v: unknown) => String(v ?? ''),
}));
vi.mock('../../../../shared/components/EditRecordAction', () => ({ default: () => null }));

const rec = (id: string, data: Record<string, unknown>) => ({ id, data }) as never;
const all = [
  rec('p1', { name: 'Esmalte', variantGroup: 'p1' }),
  rec('p3', { name: 'Cera' }),
  rec('p2', { name: 'Esmalte Nude', variantGroup: 'p1', color: 'Nude' }),
];

function table(over: Partial<React.ComponentProps<typeof ProductsTable>> = {}) {
  const onCreateVariants = vi.fn();
  const { rows, groups } = groupVariants(all, all);
  render(
    <ProductsTable
      products={rows}
      variantGroups={groups}
      units={[]}
      inventoryLookup={{} as never}
      productTableId="t-p"
      productSchema={{ schema: { fields: [{ name: 'name', type: 'string' }, { name: 'variantGroup', type: 'string', label: 'Grupo interno', hidden: true }, { name: 'color', type: 'string', label: 'Cor' }] } }}
      inventoryTableId="t-pu"
      inventorySchema={{ schema: { fields: [] } }}
      onProductEdit={() => {}}
      onInventoryEdit={() => {}}
      onDeleteConfirm={async () => {}}
      onCreateVariants={onCreateVariants}
      {...over}
    />,
  );
  return { onCreateVariants };
}
const groupButton = () => screen.getByRole('button', { expanded: true, name: /^Esmalte/ });

afterEach(cleanup);

describe('ProductsTable — variações', () => {
  it('um cabeçalho por grupo, antes da origem; recolher esconde só o grupo', () => {
    table();
    const headers = screen.getAllByRole('row').filter((r) => r.querySelector('th[scope="colgroup"]'));
    expect(headers).toHaveLength(1);
    expect(headers[0].nextElementSibling).toHaveTextContent('Esmalte');
    fireEvent.click(groupButton());
    expect(screen.queryByText('Esmalte Nude')).toBeNull();
    expect(screen.getAllByText('Cera').length).toBeGreaterThan(0);
  });

  it('o id do grupo não entra nas colunas que se pode ligar', async () => {
    const portal = document.createElement('div');
    portal.id = 'products-table-actions-portal';
    document.body.appendChild(portal);
    table();
    await waitFor(() => expect(portal.querySelector('button')).not.toBeNull());
    fireEvent.click(portal.querySelector('button')!);
    expect(await screen.findByText(/^(Cor|database:fields\.color|fields\.color)$/)).toBeInTheDocument();
    expect(screen.queryByText(/Grupo interno|variantGroup/)).toBeNull();
    portal.remove();
  });

  it('a ação é da origem e do produto solto, nunca de uma variação', () => {
    const { onCreateVariants } = table();
    const names = screen.getAllByRole('button', { name: /Criar variações: |products_view\.variants\.action: / }).map((b) => b.getAttribute('aria-label')!.split(': ')[1]);
    expect(names).toEqual(['Esmalte', 'Cera']);
    fireEvent.click(screen.getByRole('button', { name: /action: Cera|variações: Cera/ }));
    expect(onCreateVariants).toHaveBeenCalledWith(all[1]);
  });

  it('conta sem os campos não mostra a ação', () => {
    table({ onCreateVariants: undefined });
    expect(screen.queryByRole('button', { name: /variações: |variants\.action: / })).toBeNull();
  });
});
