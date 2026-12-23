import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DynamicTableService } from '../../../../lib/services/dynamic-table.service';
import { loadFinalizedSales } from '../../components/NfePanel';
import { loadServiceOptions } from '../loadServiceOptions';
import { loadProductOptions } from '../loadProductOptions';

vi.mock('../../../../lib/services/dynamic-table.service', () => ({
  DynamicTableService: { getTables: vi.fn(), getTableData: vi.fn() },
}));

type Row = { id: string; data: Record<string, unknown> };

/** Dublê do servidor: `page`/`limit` paginam com teto 200; sem os dois, devolve tudo (formato legado). */
function serveRows(internalName: string, rows: Row[], failOnPage?: number) {
  vi.mocked(DynamicTableService.getTables).mockResolvedValue({ data: [{ id: 'tbl', internalName }] } as never);
  vi.mocked(DynamicTableService.getTableData).mockImplementation((async (_id: string, query = '') => {
    const q = new URLSearchParams(query);
    if (!q.has('page') && !q.has('limit')) return { data: rows };
    const page = Number(q.get('page') ?? 1);
    const limit = Math.min(Number(q.get('limit') ?? 50), 200);
    if (page === failOnPage) throw new Error(`falha na página ${page}`);
    return { data: rows.slice((page - 1) * limit, page * limit), totalPages: Math.ceil(rows.length / limit) };
  }) as never);
}

const many = (n: number, data: Record<string, unknown>): Row[] =>
  Array.from({ length: n }, (_, i) => ({ id: `row-${i + 1}`, data }));

beforeEach(() => vi.clearAllMocks());

describe('loadFinalizedSales — L-20261203-131901-0561', () => {
  const sale = { unitId: 'u1', status: 'Finalized' };

  it('devolve as 201 vendas finalizadas da unidade', async () => {
    serveRows('sales', many(201, sale));
    expect(await loadFinalizedSales('u1')).toHaveLength(201);
  });

  it('erro na 2ª página rejeita, sem lista parcial', async () => {
    serveRows('sales', many(201, sale), 2);
    await expect(loadFinalizedSales('u1')).rejects.toThrow('página 2');
  });

  it('com 3 vendas mantém a ordem e os filtros de unidade e situação', async () => {
    serveRows('sales', [
      { id: 'b', data: sale },
      { id: 'outra', data: { unitId: 'u2', status: 'Finalized' } },
      { id: 'rascunho', data: { unitId: 'u1', status: 'Draft' } },
      { id: 'a', data: sale },
    ]);
    expect((await loadFinalizedSales('u1')).map((s) => s.id)).toEqual(['b', 'a']);
  });
});

describe('loadServiceOptions — L-20261203-131901-acad', () => {
  it('devolve os 201 serviços', async () => {
    serveRows('services', many(201, { name: 'Corte' }));
    expect(await loadServiceOptions()).toHaveLength(201);
  });

  it('erro na 2ª página rejeita, sem lista parcial', async () => {
    serveRows('services', many(201, { name: 'Corte' }), 2);
    await expect(loadServiceOptions()).rejects.toThrow('página 2');
  });

  it('com 3 serviços mantém a ordem e o rótulo (cai no id sem nome)', async () => {
    serveRows('services', [{ id: 'b', data: { name: 'Barba' } }, { id: 'sem-nome', data: {} }, { id: 'a', data: { name: 'Corte' } }]);
    expect(await loadServiceOptions()).toEqual([
      { id: 'b', name: 'Barba' },
      { id: 'sem-nome', name: 'sem-nome' },
      { id: 'a', name: 'Corte' },
    ]);
  });
});

describe('loadProductOptions — L-20261222-123505-bec8', () => {
  it('devolve os 201 produtos', async () => {
    serveRows('products', many(201, { name: 'Shampoo' }));
    expect(await loadProductOptions()).toHaveLength(201);
  });

  it('erro na 2ª página rejeita, sem lista parcial', async () => {
    serveRows('products', many(201, { name: 'Shampoo' }), 2);
    await expect(loadProductOptions()).rejects.toThrow('página 2');
  });

  it('com 3 produtos mantém a ordem e o rótulo (cai no id sem nome)', async () => {
    serveRows('products', [{ id: 'b', data: { name: 'Pente' } }, { id: 'sem-nome', data: {} }, { id: 'a', data: { name: 'Shampoo' } }]);
    expect(await loadProductOptions()).toEqual([
      { id: 'b', name: 'Pente' },
      { id: 'sem-nome', name: 'sem-nome' },
      { id: 'a', name: 'Shampoo' },
    ]);
  });
});
