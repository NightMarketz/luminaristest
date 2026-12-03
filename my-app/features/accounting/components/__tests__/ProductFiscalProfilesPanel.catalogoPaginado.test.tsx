import React from 'react';
import { describe, it, expect, vi } from 'vitest';

(globalThis as unknown as { React: typeof React }).React = React;
import { render, screen } from '@testing-library/react';
import { ProductFiscalProfilesPanel } from '../ProductFiscalProfilesPanel';

/**
 * Catálogo maior que uma página (Contrato §3: lista de DynamicTable busca todas as páginas). O `loadProductOptions`
 * é o real; o dublê da API pagina e prende `limit` em 200, como `DynamicTableService.getTableData` no servidor.
 */
vi.mock('../../../../lib/services/productFiscalProfile.service', () => ({
  productFiscalProfileService: { list: vi.fn(async () => []), put: vi.fn() },
}));
vi.mock('../../../../lib/services/dynamic-table.service', () => {
  const rows = Array.from({ length: 501 }, (_, i) => ({ id: `p${i + 1}`, data: { name: `Produto ${i + 1}` } }));
  return {
    DynamicTableService: {
      getTables: vi.fn(async () => ({ data: [{ id: 'tbl-products', internalName: 'products' }] })),
      getTableData: vi.fn(async (_id: string, query: string) => {
        const params = new URLSearchParams(query);
        const page = Number(params.get('page') ?? 1);
        const limit = Math.min(Number(params.get('limit') ?? 50), 200);
        return { data: rows.slice((page - 1) * limit, page * limit), total: rows.length, totalPages: Math.ceil(rows.length / limit) };
      }),
    },
  };
});

describe('ProductFiscalProfilesPanel — catálogo maior que uma página', () => {
  it('lista e conta todos os produtos, inclusive o 501º', async () => {
    render(<ProductFiscalProfilesPanel unitId="u1" />);
    expect(await screen.findByTestId('product-profile-count')).toHaveAttribute('data-total', '501');
    expect(screen.getByText('Produto 501')).toBeInTheDocument();
  });
});
