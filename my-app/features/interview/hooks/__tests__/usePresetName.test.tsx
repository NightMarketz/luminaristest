import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';

const lang = { current: 'pt' };
vi.mock('next-i18next', () => ({ useTranslation: () => ({ i18n: { language: lang.current } }) }));
const getPresets = vi.fn();
vi.mock('../../../../lib/services/setup.service', () => ({ SetupService: { getPresets: (l: string) => getPresets(l) } }));

import { usePresetName } from '../usePresetName';

describe('usePresetName', () => {
  beforeEach(() => {
    lang.current = 'pt';
    getPresets.mockReset();
    getPresets.mockImplementation(async (l: string) => [{ key: 'clinica', name: l === 'en' ? 'Clinic' : 'Clínica' }, { key: 'loja', name: l === 'en' ? 'Shop' : 'Loja' }]);
  });

  it('cai na chave até a lista chegar e depois mostra o nome', async () => {
    const { result } = renderHook(() => usePresetName('clinica'));
    expect(result.current).toBe('clinica');
    await waitFor(() => expect(result.current).toBe('Clínica'));
  });

  it('chave nula devolve nula', () => {
    const { result } = renderHook(() => usePresetName(null));
    expect(result.current).toBeNull();
  });

  it('trocar a chave volta à chave nova (sem nome velho) e depois resolve', async () => {
    const { result, rerender } = renderHook(({ k }) => usePresetName(k), { initialProps: { k: 'clinica' as string | null } });
    await waitFor(() => expect(result.current).toBe('Clínica'));
    rerender({ k: 'loja' });
    expect(result.current).toBe('loja');
    await waitFor(() => expect(result.current).toBe('Loja'));
  });

  it('trocar o idioma não deixa o nome do idioma antigo', async () => {
    const { result, rerender } = renderHook(() => usePresetName('clinica'));
    await waitFor(() => expect(result.current).toBe('Clínica'));
    lang.current = 'en';
    await act(async () => { rerender(); });
    await waitFor(() => expect(result.current).toBe('Clinic'));
  });
});
