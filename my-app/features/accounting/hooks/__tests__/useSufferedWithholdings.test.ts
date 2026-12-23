import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, waitFor, cleanup, act } from '@testing-library/react';

const { summary } = vi.hoisted(() => ({ summary: vi.fn() }));
vi.mock('../../../../lib/services/withholdings.service', () => ({ withholdingsService: { summary } }));

import { useSufferedWithholdings } from '../useSufferedWithholdings';

const mount = (unitId = 'u1', month = '2026-01') =>
  renderHook((p: { unitId: string; month: string }) => useSufferedWithholdings(p.unitId, p.month, 'falhou'), {
    initialProps: { unitId, month },
  });

describe('useSufferedWithholdings', () => {
  beforeEach(() => summary.mockReset());
  afterEach(() => cleanup());

  it('carrega; na troca de unidade volta a null até a nova resposta', async () => {
    summary.mockResolvedValueOnce({ sofridas: [{ tag: 'a' }] });
    const { result, rerender } = mount();
    expect(result.current.totals).toBeNull();
    await waitFor(() => expect(result.current.totals).toEqual([{ tag: 'a' }]));
    let done: (v: unknown) => void = () => {};
    summary.mockImplementationOnce(() => new Promise((r) => { done = r; }));
    rerender({ unitId: 'u2', month: '2026-01' });
    expect(result.current.totals).toBeNull();
    await act(async () => { done({ sofridas: [] }); });
    expect(result.current.totals).toEqual([]);
  });

  it('erro aparece e é limpo na troca de mês; mês vazio não busca', async () => {
    summary.mockRejectedValueOnce(new Error(''));
    const { result, rerender } = mount();
    await waitFor(() => expect(result.current.error).not.toBeNull());
    rerender({ unitId: 'u1', month: '' });
    expect(result.current.error).toBeNull();
    expect(result.current.totals).toBeNull();
    expect(summary).toHaveBeenCalledTimes(1);
  });
});
