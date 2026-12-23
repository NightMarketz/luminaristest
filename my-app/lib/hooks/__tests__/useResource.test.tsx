import { describe, it, expect, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { useResource } from '../useResource';

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((a, b) => { resolve = a; reject = b; });
  return { promise, resolve, reject };
}

describe('useResource', () => {
  it('fica carregando até a resposta chegar', async () => {
    const first = deferred<string>();
    const { result } = renderHook(() => useResource('a', () => first.promise));
    expect(result.current).toMatchObject({ loading: true, data: undefined, error: undefined });
    await act(async () => first.resolve('A'));
    expect(result.current).toMatchObject({ loading: false, data: 'A' });
  });

  it('descarta a resposta de uma chave velha que chega depois', async () => {
    const calls: Record<string, ReturnType<typeof deferred<string>>> = { a: deferred(), b: deferred() };
    const { result, rerender } = renderHook(({ k }) => useResource(k, () => calls[k].promise), {
      initialProps: { k: 'a' },
    });
    rerender({ k: 'b' });
    await act(async () => calls.b.resolve('B'));
    await act(async () => calls.a.resolve('A'));
    expect(result.current).toMatchObject({ loading: false, data: 'B' });
  });

  it('voltar a uma chave antes da outra responder volta a carregar', async () => {
    const load = vi.fn<() => Promise<string>>().mockResolvedValueOnce('A').mockReturnValue(new Promise<string>(() => {}));
    const { result, rerender } = renderHook(({ k }) => useResource(k, load), { initialProps: { k: 'a' } });
    await waitFor(() => expect(result.current.loading).toBe(false));
    rerender({ k: 'b' });
    rerender({ k: 'a' });
    expect(result.current.loading).toBe(true);
  });

  it('não busca de novo quando só o load muda', async () => {
    const load = vi.fn(async () => 'A');
    const { result, rerender } = renderHook(() => useResource('a', () => load()));
    await waitFor(() => expect(result.current.loading).toBe(false));
    rerender();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('erro mantém o dado anterior e some ao recarregar', async () => {
    const load = vi.fn<() => Promise<string>>().mockResolvedValueOnce('A');
    const { result } = renderHook(() => useResource('a', load));
    await waitFor(() => expect(result.current.data).toBe('A'));
    const failed = new Error('x');
    load.mockRejectedValueOnce(failed);
    act(() => result.current.reload());
    await waitFor(() => expect(result.current.error).toBe(failed));
    expect(result.current.data).toBe('A');
    load.mockReturnValueOnce(new Promise<string>(() => {}));
    act(() => result.current.reload());
    expect(result.current).toMatchObject({ loading: true, error: undefined });
  });

  it('erro lançado antes da promise também vira error', async () => {
    const failed = new Error('sync');
    const { result } = renderHook(() => useResource('a', (): Promise<string> => { throw failed; }));
    await waitFor(() => expect(result.current.error).toBe(failed));
  });

  it('chave nula não busca e não mostra dado', async () => {
    const load = vi.fn(async () => 'A');
    const { result, rerender } = renderHook(({ k }) => useResource(k, load), {
      initialProps: { k: 'a' as string | null },
    });
    await waitFor(() => expect(result.current.data).toBe('A'));
    rerender({ k: null });
    expect(result.current).toMatchObject({ loading: false, data: undefined });
    expect(load).toHaveBeenCalledTimes(1);
  });
});
