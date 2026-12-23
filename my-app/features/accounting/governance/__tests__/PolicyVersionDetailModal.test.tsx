import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, waitFor, act } from '@testing-library/react';

(globalThis as unknown as { React: typeof React }).React = React;

const { get } = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('../../../../lib/services/policyVersions.service', () => ({
  policyVersionsService: { get, approve: vi.fn(), reject: vi.fn() },
}));
vi.mock('next-i18next', () => {
  const t = (key: string, fallback?: unknown, vars?: Record<string, string>) =>
    typeof fallback === 'string' ? fallback.replace(/\{\{(\w+)\}\}/g, (_m, n: string) => vars?.[n] ?? '') : key;
  return { useTranslation: () => ({ t }) };
});

import { PolicyVersionDetailModal } from '../PolicyVersionDetailModal';

const view = (id: string, version: number) => ({
  id, unitId: 'u1', target: 'FISCAL_PROFILE', version, status: 'PROPOSED',
  payload: {}, current: {}, appliedSnapshot: null, accountLabels: {},
});

describe('PolicyVersionDetailModal — carga do detalhe', () => {
  beforeEach(() => get.mockReset());
  afterEach(() => cleanup());

  it('mostra "Carregando…" e depois a versão', async () => {
    get.mockResolvedValue(view('a', 1));
    render(<PolicyVersionDetailModal versionId="a" unitId="u1" onClose={vi.fn()} />);
    expect(screen.getByText('Carregando…')).toBeTruthy();
    await waitFor(() => expect(screen.getByText('Proposta v1')).toBeTruthy());
  });

  it('erro aparece e é limpo ao trocar de versão', async () => {
    get.mockRejectedValueOnce(new Error('x'));
    const { rerender } = render(<PolicyVersionDetailModal versionId="a" unitId="u1" onClose={vi.fn()} />);
    await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy());
    get.mockResolvedValue(view('b', 2));
    rerender(<PolicyVersionDetailModal versionId="b" unitId="u1" onClose={vi.fn()} />);
    expect(screen.queryByRole('alert')).toBeNull();
    await waitFor(() => expect(screen.getByText('Proposta v2')).toBeTruthy());
  });

  it('descarta a resposta atrasada da versão anterior', async () => {
    let late: (v: unknown) => void = () => {};
    get.mockImplementationOnce(() => new Promise((r) => { late = r; })).mockResolvedValue(view('b', 2));
    const { rerender } = render(<PolicyVersionDetailModal versionId="a" unitId="u1" onClose={vi.fn()} />);
    rerender(<PolicyVersionDetailModal versionId="b" unitId="u1" onClose={vi.fn()} />);
    await waitFor(() => expect(screen.getByText('Proposta v2')).toBeTruthy());
    await act(async () => { late(view('a', 1)); });
    expect(screen.getByText('Proposta v2')).toBeTruthy();
  });
});
