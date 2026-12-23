import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { PaymentProviderPanel } from '../PaymentProviderPanel';
import { ReconcilePendingPanel } from '../ReconcilePendingPanel';
import { accountingService } from '../../../../lib/services/accounting.service';
import { paymentAccountsService } from '../../../../lib/services/paymentAccounts.service';
import { reconcilePendingService } from '../../../../lib/services/reconcilePending.service';

(globalThis as unknown as { React: typeof React }).React = React;

vi.mock('next-i18next', () => {
  const t = (key: string, fallback?: unknown) => (typeof fallback === 'string' ? fallback : key);
  const value = { t };
  return { useTranslation: () => value };
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((res) => { resolve = res; });
  return { promise, resolve };
}

describe('contabilidade — resposta velha não sobrescreve o recorte atual', () => {
  it('Cobrança: a lista atrasada da unidade anterior é descartada', async () => {
    const a = deferred<never>();
    const b = deferred<never>();
    vi.spyOn(accountingService, 'getAccounts').mockResolvedValue({ accounts: [] } as never);
    vi.spyOn(paymentAccountsService, 'list').mockImplementation((unit: string) => (unit === 'u1' ? a.promise : b.promise));
    const account = (id: string, label: string) =>
      ({ id, label, glAccountId: 'g1', provider: 'MERCADO_PAGO', status: 'ACTIVE', hasCredential: false, hasWebhookSecret: false, createdAt: '2026-01-01T00:00:00.000Z' });
    const view = render(<PaymentProviderPanel unitId="u1" onOpenReconciliation={vi.fn()} onOpenReceivable={vi.fn()} />);
    view.rerender(<PaymentProviderPanel unitId="u2" onOpenReconciliation={vi.fn()} onOpenReceivable={vi.fn()} />);
    await act(async () => b.resolve([account('b', 'Conta da unidade dois')] as never));
    await act(async () => a.resolve([account('a', 'Conta da unidade um')] as never));
    expect(screen.queryByText('Conta da unidade dois')).not.toBeNull();
    expect(screen.queryByText('Conta da unidade um')).toBeNull();
  });

  it('Pendências: a recarga depois de re-varrer usa o filtro atual, não o do clique', async () => {
    const list = vi.spyOn(reconcilePendingService, 'list').mockResolvedValue({ items: [], nextCursor: null } as never);
    const rescan = deferred<never>();
    vi.spyOn(reconcilePendingService, 'rescan').mockReturnValue(rescan.promise);
    render(<ReconcilePendingPanel unitId="u1" />);
    await act(async () => {});
    fireEvent.click(screen.getByRole('button', { name: /re-varrer/i }));
    const select = screen.getAllByRole('combobox')[0] as HTMLSelectElement;
    const reason = select.options[1].value;
    await act(async () => { fireEvent.change(select, { target: { value: reason } }); });
    await act(async () => rescan.resolve({ attempted: 0, resolved: 0, stillPending: 0 } as never));
    expect(list.mock.calls.at(-1)?.[0]).toMatchObject({ reasonCode: reason });
  });
});
