import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

(globalThis as unknown as { React: typeof React }).React = React;
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react';
import { ReceivableChargesDrawer } from '../ReceivableChargesDrawer';
import { collectionChargesService, type CollectionChargeView } from '../../../../lib/services/collectionCharges.service';

/** L-20261223-034054-3a69: resposta do título/unidade anterior chegando depois da atual é descartada. */
vi.mock('next-i18next', () => {
  const t = (key: string, fallback?: unknown) => (typeof fallback === 'string' ? fallback : key);
  return { useTranslation: () => ({ t }) };
});
vi.mock('../../../../lib/services/collectionCharges.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../../lib/services/collectionCharges.service')>();
  return { ...actual, collectionChargesService: { listByReceivable: vi.fn(), get: vi.fn(), cancel: vi.fn() } };
});

function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => { resolve = r; });
  return { promise, resolve };
}
const charge = (id: string, amountCents: string): CollectionChargeView => ({
  id, unitId: 'u1', receivableId: 'r1', paymentAccountId: 'pa1', kind: 'BOLETO', amountCents,
  expiresAt: '2099-01-01T00:00:00Z', status: 'PENDING', providerRef: 'o1', providerPaymentRef: null,
  providerStatus: 'action_required', providerStatusDetail: 'waiting_payment', paidAt: null, failReason: null,
  instrument: { digitableLine: '2379' }, createdAt: '2026-10-23T00:00:00Z', updatedAt: '2026-10-23T10:00:00Z',
});
const drawer = (receivableId: string) => (
  <table><tbody><ReceivableChargesDrawer unitId="u1" receivableId={receivableId} receivableOpen colSpan={7} /></tbody></table>
);

describe('ReceivableChargesDrawer: resposta velha', () => {
  beforeEach(() => { cleanup(); vi.resetAllMocks(); });

  it('a lista do título anterior que chega depois não sobrescreve a do atual', async () => {
    const velha = deferred<CollectionChargeView[]>();
    const nova = deferred<CollectionChargeView[]>();
    vi.mocked(collectionChargesService.listByReceivable).mockImplementation((id) => (id === 'r1' ? velha.promise : nova.promise));
    const view = render(drawer('r1'));
    view.rerender(drawer('r2'));
    await act(async () => { nova.resolve([charge('c-novo', '222200')]); });
    await act(async () => { velha.resolve([charge('c-velho', '111100')]); });
    expect(screen.getByText(/2\.222,00/)).toBeTruthy();
    expect(screen.queryByText(/1\.111,00/)).toBeNull();
  });

  it('o detalhe pedido no título anterior não abre no atual', async () => {
    const detalhe = deferred<CollectionChargeView>();
    vi.mocked(collectionChargesService.listByReceivable).mockResolvedValue([charge('c1', '111100')]);
    vi.mocked(collectionChargesService.get).mockReturnValue(detalhe.promise);
    const view = render(drawer('r1'));
    await act(async () => {});
    fireEvent.click(screen.getByRole('button', { name: 'Detalhe' }));
    view.rerender(drawer('r2'));
    await act(async () => {});
    await act(async () => { detalhe.resolve(charge('c1', '111100')); });
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

/** L-20261225-170216-c713: o aviso ou erro do cancelamento do título anterior não aparece no atual. */
describe('ReceivableChargesDrawer: cancelamento respondendo depois da troca de título', () => {
  beforeEach(() => { cleanup(); vi.resetAllMocks(); });

  async function cancelarETrocar() {
    let resolve!: (v: CollectionChargeView) => void;
    let reject!: (e: unknown) => void;
    vi.mocked(collectionChargesService.listByReceivable).mockResolvedValue([charge('c1', '111100')]);
    vi.mocked(collectionChargesService.cancel).mockReturnValue(new Promise((ok, no) => { resolve = ok; reject = no; }));
    const view = render(drawer('r1'));
    await act(async () => {});
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar cobrança' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sim, cancelar' }));
    view.rerender(drawer('r2'));
    await act(async () => {});
    return { resolve, reject };
  }

  it.each([
    ['sucesso', (p: Awaited<ReturnType<typeof cancelarETrocar>>) => p.resolve({ ...charge('c1', '111100'), status: 'CANCELLED' })],
    ['já não pendente', (p: Awaited<ReturnType<typeof cancelarETrocar>>) => p.reject({ status: 409, code: 'CHARGE_NOT_PENDING', error: 'x' })],
  ] as const)('%s: não avisa no título atual', async (_nome, responder) => {
    const pedido = await cancelarETrocar();
    await act(async () => { responder(pedido); });
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('erro: não aparece no cancelamento aberto no título atual, que segue habilitado', async () => {
    const pedido = await cancelarETrocar();
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar cobrança' }));
    expect(screen.getByRole('button', { name: 'Sim, cancelar' })).toBeEnabled();
    await act(async () => { pedido.reject(new Error('falha do anterior')); });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});
