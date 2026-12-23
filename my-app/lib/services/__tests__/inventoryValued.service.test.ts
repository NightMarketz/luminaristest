import { describe, it, expect, vi, beforeEach } from 'vitest';
import { inventoryValuedService } from '../inventoryValued.service';
import { apiClient } from '../../api/api-client';

vi.mock('../../api/api-client', () => ({ apiClient: { get: vi.fn(), post: vi.fn() } }));
const get = vi.mocked(apiClient.get);

describe('inventoryValuedService.listAll', () => {
  beforeEach(() => vi.resetAllMocks());

  it('lê todas as páginas (201 itens) e mantém o saldo da unidade', async () => {
    const all = Array.from({ length: 201 }, (_, i) => ({ id: String(i), productRef: `p${i}` }));
    get.mockImplementation(async (path: string) => {
      const page = Number(new URL(path, 'http://x').searchParams.get('page'));
      return { success: true, data: { items: all.slice((page - 1) * 200, page * 200), total: 201, openingToClassifyCents: 7 } };
    });
    const view = await inventoryValuedService.listAll('u 1');
    expect(view.items).toHaveLength(201);
    expect(view.openingToClassifyCents).toBe(7);
    expect(get.mock.calls.map(([path]) => path)).toEqual([
      '/accounting/inventory?unitId=u%201&status=ACTIVE&page=1&limit=200',
      '/accounting/inventory?unitId=u%201&status=ACTIVE&page=2&limit=200',
    ]);
  });
});
