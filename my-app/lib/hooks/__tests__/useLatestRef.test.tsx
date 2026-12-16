import React, { useEffect, useLayoutEffect } from 'react';
import { describe, it, expect } from 'vitest';
import { render, renderHook } from '@testing-library/react';
import { useLatestRef } from '../useLatestRef';
import { useLatestCallback } from '../useLatestRequest';

(globalThis as unknown as { React: typeof React }).React = React;

describe('useLatestRef', () => {
  it('guarda o valor do último render commitado', () => {
    const { result, rerender } = renderHook(({ v }) => useLatestRef(v), { initialProps: { v: 'a' } });
    expect(result.current.current).toBe('a');
    rerender({ v: 'b' });
    expect(result.current.current).toBe('b');
  });

  it('mantém a identidade do ref entre renders', () => {
    const { result, rerender } = renderHook(({ v }) => useLatestRef(v), { initialProps: { v: 1 } });
    const first = result.current;
    rerender({ v: 2 });
    expect(result.current).toBe(first);
  });

  it('callback antigo, guardado antes da troca, lê o valor novo', () => {
    const { result, rerender } = renderHook(({ v }) => {
      const ref = useLatestRef(v);
      return () => ref.current;
    }, { initialProps: { v: 'velho' } });
    const stale = result.current;
    rerender({ v: 'novo' });
    expect(stale()).toBe('novo');
  });

  it('useLatestCallback chama a versão do último render pelo callback antigo', () => {
    const { result, rerender } = renderHook(({ s }) => useLatestCallback((x: string) => s + x), { initialProps: { s: 'a-' } });
    const stale = result.current;
    rerender({ s: 'b-' });
    expect(stale('x')).toBe('b-x');
    expect(result.current).toBe(stale);
  });

  it('ordem: effect passivo (do pai ou do filho) vê o valor novo; layout effect de filho ainda vê o antigo', () => {
    const seen: Record<string, string> = {};
    function Child({ read }: { read: () => string }) {
      useLayoutEffect(() => { seen.childLayout = read(); });
      useEffect(() => { seen.childPassive = read(); });
      return null;
    }
    function Parent({ v }: { v: string }) {
      const ref = useLatestRef(v);
      useLayoutEffect(() => { seen.parentLayout = ref.current; });
      useEffect(() => { seen.parentPassive = ref.current; });
      return <Child read={() => ref.current} />;
    }
    const { rerender } = render(<Parent v="um" />);
    rerender(<Parent v="dois" />);
    expect(seen.parentPassive).toBe('dois');
    expect(seen.childPassive).toBe('dois');
    // Limite documentado do contrato: o filho roda antes de o pai gravar.
    expect(seen.childLayout).toBe('um');
  });
});
