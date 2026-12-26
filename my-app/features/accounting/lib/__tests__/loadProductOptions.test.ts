import { describe, it, expect, vi } from 'vitest';
import { DynamicTableService } from '../../../../lib/services/dynamic-table.service';
import { loadProductOptions } from '../loadProductOptions';

vi.mock('../../../../lib/services/dynamic-table.service', () => ({ DynamicTableService: { getTables: vi.fn(), getTableData: vi.fn() } }));

describe('loadProductOptions', () => {
  it('traz código de barras e unidade só de quem tem (CP-21)', async () => {
    vi.mocked(DynamicTableService.getTables).mockResolvedValue({ data: [{ id: 't1', internalName: 'products' }] } as never);
    vi.mocked(DynamicTableService.getTableData).mockResolvedValue({
      data: [
        { id: 'p1', data: { name: 'Shampoo', barcode: '7891000315507', unitOfMeasure: 'CX' } },
        { id: 'p2', data: { name: 'Pente', barcode: '', unitOfMeasure: null } },
        { id: 'p3', data: {} },
      ],
    } as never);
    expect(await loadProductOptions()).toEqual([
      { id: 'p1', name: 'Shampoo', barcode: '7891000315507', unitOfMeasure: 'CX' },
      { id: 'p2', name: 'Pente' },
      { id: 'p3', name: 'p3' },
    ]);
  });
});
