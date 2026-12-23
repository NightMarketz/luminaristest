import React from 'react';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { ProviderFeeAccountSection } from '../ProviderFeeAccountSection';

(globalThis as unknown as { React: typeof React }).React = React;

const getSettings = vi.fn();
vi.mock('../../../../lib/services/accounting.service', () => ({
  accountingService: { getSettings: (...a: unknown[]) => getSettings(...a), updateProviderFeeAccount: vi.fn() },
}));
vi.mock('../../../../lib/services/policyVersions.service', () => ({ policyVersionsService: { propose: vi.fn() } }));
vi.mock('../../lib/useAccountingT', () => {
  const t = (_k: string, fallback: string) => fallback;
  const value = { t, tRef: { current: t } };
  return { useAccountingT: () => value };
});
vi.mock('../../governance/useGovernedSave', () => ({
  useGovernedSave: () => ({ active: null, pending: null, busy: false, error: null, offer: null, proposed: null, savedDirect: false, submit: vi.fn(), acceptOffer: vi.fn(), reset: vi.fn() }),
}));
vi.mock('../../governance/GovernedSaveBars', () => ({
  ActiveAccountantNotice: () => null,
  GovernedOfferButton: () => null,
  PendingProposalBanner: () => null,
}));
vi.mock('../FixedAssetAccountSelect', () => ({
  FixedAssetAccountSelect: (p: { value: string }) => <output data-testid="fee-account">{p.value}</output>,
}));

afterEach(cleanup);
beforeEach(() => { getSettings.mockReset(); });

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}
const saveButton = () => screen.getAllByRole('button').at(-1) as HTMLButtonElement;

describe('ProviderFeeAccountSection — carga', () => {
  it('só libera o Salvar depois de ler a conta', async () => {
    const d = deferred<unknown>();
    getSettings.mockReturnValue(d.promise);
    render(<ProviderFeeAccountSection unitId="u1" accounts={[]} />);
    expect(saveButton().disabled).toBe(true);
    await act(async () => d.resolve({ providerFeeExpenseAccountId: 'acc-1' }));
    expect(screen.getByTestId('fee-account').textContent).toBe('acc-1');
    expect(saveButton().disabled).toBe(false);
  });

  it('GET falho mostra o erro e mantém o Salvar bloqueado', async () => {
    getSettings.mockImplementation(() => Promise.reject(new Error('falhou a leitura')));
    render(<ProviderFeeAccountSection unitId="u1" accounts={[]} />);
    await screen.findByText('falhou a leitura');
    expect(saveButton().disabled).toBe(true);
  });

  it('troca de unidade volta a carregar e descarta a resposta da unidade anterior', async () => {
    const a = deferred<unknown>();
    const b = deferred<unknown>();
    getSettings.mockImplementation((unit: string) => (unit === 'u1' ? a.promise : b.promise));
    const view = render(<ProviderFeeAccountSection unitId="u1" accounts={[]} />);
    view.rerender(<ProviderFeeAccountSection unitId="u2" accounts={[]} />);
    await act(async () => a.resolve({ providerFeeExpenseAccountId: 'velha' }));
    expect(screen.getByTestId('fee-account').textContent).toBe('');
    expect(saveButton().disabled).toBe(true);
    await act(async () => b.resolve({ providerFeeExpenseAccountId: 'nova' }));
    expect(screen.getByTestId('fee-account').textContent).toBe('nova');
  });
});
