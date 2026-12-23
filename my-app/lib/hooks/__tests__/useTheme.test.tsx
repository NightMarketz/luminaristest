import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useTheme } from '../useTheme';

const prefersDark = (matches: boolean) => vi.stubGlobal('matchMedia', () => ({ matches }));

describe('useTheme', () => {
  beforeEach(() => { localStorage.clear(); document.documentElement.classList.remove('dark'); });
  afterEach(() => vi.unstubAllGlobals());

  it('usa o tema salvo, mesmo contra a preferência do sistema', () => {
    localStorage.setItem('theme', 'light');
    document.documentElement.classList.add('dark');
    prefersDark(true);
    const { result } = renderHook(() => useTheme());
    expect(result.current.theme).toBe('light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });

  it('sem tema salvo (ou com valor inválido) segue o sistema e grava', () => {
    localStorage.setItem('theme', 'roxo');
    prefersDark(true);
    const { result } = renderHook(() => useTheme());
    expect(result.current.theme).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(localStorage.getItem('theme')).toBe('dark');
  });

  it('alterna, aplica a classe e grava', () => {
    prefersDark(false);
    const { result } = renderHook(() => useTheme());
    act(() => result.current.toggleTheme());
    expect(result.current.theme).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(localStorage.getItem('theme')).toBe('dark');
    act(() => result.current.toggleTheme());
    expect(result.current.theme).toBe('light');
    expect(localStorage.getItem('theme')).toBe('light');
  });
});
