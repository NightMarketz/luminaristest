import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

(globalThis as unknown as { React: typeof React }).React = React;
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react';
import { SimplesHistoricoModal } from '../SimplesHistoricoModal';
import { simplesService, type SimplesHistorico } from '../../../../lib/services/simples.service';

/** L-20261223-034057-4287: o salvar do mês anterior não grava atual/form no mês em tela. */
vi.mock('next-i18next', () => {
  const t = (key: string, fallback?: unknown, vars?: Record<string, unknown>) =>
    typeof fallback === 'string' ? fallback.replace(/\{\{(\w+)\}\}/g, (_m, n: string) => String(vars?.[n] ?? '')) : key;
  return { useTranslation: () => ({ t }) };
});
vi.mock('../../../../lib/services/simples.service', () => ({
  simplesService: { obterHistorico: vi.fn(), salvarHistorico: vi.fn() },
}));

function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => { resolve = r; });
  return { promise, resolve };
}
const historico = (competencia: string, receitaBrutaCents: number) =>
  ({ id: 'h', unitId: 'u1', competencia, receitaBrutaCents, folhaCents: null, sourceDocumentId: null, updatedAt: '' }) as SimplesHistorico;

describe('SimplesHistoricoModal: salvar em voo', () => {
  beforeEach(() => { cleanup(); vi.resetAllMocks(); });

  it('trocar de mês com o salvar em voo mantém o mês novo, e a grade ainda é avisada', async () => {
    const salvar = deferred<SimplesHistorico>();
    vi.mocked(simplesService.obterHistorico).mockResolvedValue(null);
    vi.mocked(simplesService.salvarHistorico).mockReturnValue(salvar.promise);
    const onSalvo = vi.fn();
    render(<SimplesHistoricoModal unitId="u1" competencia="2025-03" onClose={() => {}} onSalvo={onSalvo} />);
    await act(async () => {});
    fireEvent.change(screen.getByLabelText('Receita bruta do mês'), { target: { value: '1.234,56' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar histórico' }));
    fireEvent.change(screen.getByLabelText('Competência'), { target: { value: '2025-04' } });
    await act(async () => {});
    await act(async () => { salvar.resolve(historico('2025-03', 123456)); });
    expect(screen.getByTestId('historico-situacao').textContent).toBe('Sem histórico declarado neste mês.');
    expect(screen.getByLabelText('Receita bruta do mês')).toHaveValue('');
    expect(screen.queryByRole('status')).toBeNull();
    expect(onSalvo).toHaveBeenCalledTimes(1);
  });
});
