import { describe, it, expect, vi, beforeEach } from 'vitest';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() }));
const notify = vi.hoisted(() => vi.fn());
vi.mock('@/lib/api/api-client', () => ({ apiClient: api }));
vi.mock('@/lib/notifications/notify', () => ({ notify }));

import { SavedViewService } from '../savedView.service';

describe('SavedViewService', () => {
  beforeEach(() => vi.clearAllMocks());

  it('lista pela tabela, com o id escapado', async () => {
    api.get.mockResolvedValue({ success: true, data: [{ id: 'v1' }] });
    expect(await SavedViewService.listViews('t 1&x')).toEqual({ success: true, data: [{ id: 'v1' }] });
    expect(api.get).toHaveBeenCalledWith('/saved-views?tableId=t%201%26x');
  });

  it('resposta sem lista vira lista vazia', async () => {
    api.get.mockResolvedValue({ success: false });
    expect(await SavedViewService.listViews('t1')).toEqual({ success: false, data: [] });
  });

  it('cria, atualiza e apaga na rota certa e avisa', async () => {
    api.post.mockResolvedValue({ success: true });
    api.patch.mockResolvedValue({ success: true });
    api.delete.mockResolvedValue({ success: true });
    const input = { tableId: 't1', name: 'n', config: {} };

    await SavedViewService.createView(input);
    await SavedViewService.updateView('v1', { name: 'm' });
    await SavedViewService.deleteView('v1');

    expect(api.post).toHaveBeenCalledWith('/saved-views', input);
    expect(api.patch).toHaveBeenCalledWith('/saved-views/v1', { name: 'm' });
    expect(api.delete).toHaveBeenCalledWith('/saved-views/v1');
    expect(notify).toHaveBeenCalledTimes(3);
  });

  it('erro da API sobe e não avisa sucesso; successMessage null cala o aviso', async () => {
    api.delete.mockRejectedValueOnce(new Error('404'));
    await expect(SavedViewService.deleteView('de-outra-conta')).rejects.toThrow('404');
    api.delete.mockResolvedValueOnce({ success: true });
    await SavedViewService.deleteView('v1', { successMessage: null });
    expect(notify).not.toHaveBeenCalled();
  });
});
