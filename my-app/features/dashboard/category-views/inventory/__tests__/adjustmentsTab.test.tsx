import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor, within, act } from '@testing-library/react';
import pt from '../../../../../public/locales/pt/inventory_view.json';
import { AdjustmentsTab } from '../components/AdjustmentsTab';

(globalThis as unknown as { React: typeof React }).React = React;

const h = vi.hoisted(() => ({
  api: { listAdjustments: vi.fn(), capabilities: vi.fn(), retryAdjustment: vi.fn(), abortAdjustment: vi.fn(), reverseAdjustment: vi.fn() },
  notify: vi.fn(),
  t: ((key: string) => key) as (key: string, o?: unknown) => string,
}));

vi.mock('next-i18next', () => ({ useTranslation: () => ({ t: h.t, i18n: { language: 'pt-BR' } }) }));
vi.mock('../../../../../lib/services/inventoryValued.service', () => ({ inventoryValuedService: h.api }));
vi.mock('../../../../../lib/notifications/notify', () => ({ notify: h.notify }));

h.t = (key, o) => {
  let node: unknown = pt;
  for (const part of key.replace(/^[a-z_]+:/, '').split('.')) node = (node as Record<string, unknown> | undefined)?.[part];
  const fallback = typeof o === 'string' ? o : (o as { defaultValue?: string } | undefined)?.defaultValue;
  const text = typeof node === 'string' ? node : fallback ?? key;
  return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String((o as Record<string, unknown>)?.[name]));
};

const adjustment = (extra: Record<string, unknown> = {}) => ({
  id: 'a1', kind: 'OPENING', status: 'APPLIED', occurredOn: '2026-12-01', valueCents: 12000, coveredCents: 0, postCents: 12000,
  entryId: 'e1', reversalEntryId: null, blockedReason: null, lineCount: 2, ...extra,
});
const list = (items: unknown[], total = items.length) => ({ items, total });
const onChanged = vi.fn();

beforeEach(() => {
  cleanup();
  vi.resetAllMocks();
  h.api.listAdjustments.mockResolvedValue(list([adjustment()]));
  h.api.capabilities.mockResolvedValue(['accounting.read', 'accounting.post']);
});

const show = () => render(<AdjustmentsTab unitId="u1" onChanged={onChanged} />);
const buttonsShown = () => screen.queryAllByRole('button').map((b) => b.textContent).filter(Boolean);
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const confirm = (name: string) => fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name }));

describe('lista de ajustes (EV-20, EV-21)', () => {
  it('estado, valor e data; as ações dependem do estado', async () => {
    const cases: [Record<string, unknown>, string[]][] = [
      [{}, ['Estornar']],
      [{ blockedReason: 'ACCOUNTING_PERIOD_NOT_OPEN' }, ['Tentar de novo', 'Trocar a data', 'Estornar']],
      [{ status: 'APPLYING', entryId: null, blockedReason: 'LEDGER_BLOCKED' }, ['Tentar de novo', 'Trocar a data', 'Desistir']],
      [{ status: 'APPLYING' }, ['Tentar de novo', 'Desistir']],
      [{ status: 'REVERSING' }, ['Tentar de novo', 'Trocar a data']],
      [{ status: 'REVERSED' }, []],
    ];
    for (const [extra, expected] of cases) {
      cleanup();
      h.api.listAdjustments.mockResolvedValue(list([adjustment(extra)]));
      show();
      await screen.findByText(/R\$\s120,00/);
      expect([extra, buttonsShown()]).toEqual([extra, expected]);
      expect(document.body.textContent).not.toMatch(/ACCOUNTING_PERIOD_NOT_OPEN|LEDGER_BLOCKED|APPLYING|REVERSING|APPLIED/);
    }
    expect(screen.getByText('Estoque inicial · 01/12/2026')).toBeTruthy();
    expect(screen.getByText('Produtos: 2')).toBeTruthy();
  });
  it('quem não grava vê a lista sem botões', async () => {
    h.api.capabilities.mockResolvedValue(['accounting.read']);
    show();
    await screen.findByText(/R\$\s120,00/);
    expect(buttonsShown()).toEqual([]);
  });
  it('carregando, erro com "tentar de novo", sem permissão e vazio', async () => {
    h.api.listAdjustments.mockRejectedValueOnce({ status: 500 });
    show();
    expect(screen.getByRole('status').textContent).toBe('Carregando os ajustes...');
    await screen.findByText('Não deu para carregar os ajustes.');
    h.api.listAdjustments.mockResolvedValue(list([]));
    click('Tentar de novo');
    expect(await screen.findByText('Nenhum ajuste de estoque nesta unidade.')).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole('region', { name: 'Ajustes' }));
    cleanup();
    h.api.listAdjustments.mockRejectedValue({ status: 403 });
    show();
    expect(await screen.findByText('Sem permissão para ver os ajustes de estoque.')).toBeTruthy();
  });
  it('estornado, o botão sai e o foco vai para a lista, não para o body', async () => {
    h.api.listAdjustments.mockResolvedValueOnce(list([adjustment()])).mockResolvedValue(list([adjustment({ status: 'REVERSED' })]));
    h.api.reverseAdjustment.mockResolvedValue({ status: 'REVERSED', blockedReason: null });
    show();
    await screen.findByText(/R\$\s120,00/);
    screen.getByRole('button', { name: 'Estornar' }).focus();
    click('Estornar');
    await act(async () => { confirm('Estornar'); });
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Estornar' })).toBeNull());
    expect(document.activeElement).toBe(screen.getByRole('region', { name: 'Ajustes' }));
  });
  it('mais de uma página não corta calada: 21 ajustes pedem a página 2', async () => {
    h.api.listAdjustments.mockResolvedValue(list([adjustment()], 21));
    show();
    await screen.findByText(/R\$\s120,00/);
    fireEvent.click(screen.getByTitle('Next'));
    await waitFor(() => expect(h.api.listAdjustments).toHaveBeenLastCalledWith('u1', 2, 20));
  });
  it('estornar manda data e motivo; dois envios estornam uma vez e a lista é relida', async () => {
    let release: (v: unknown) => void = () => {};
    h.api.reverseAdjustment.mockImplementation(() => new Promise((resolve) => { release = resolve; }));
    show();
    await screen.findByText(/R\$\s120,00/);
    click('Estornar');
    const dialog = within(screen.getByRole('dialog'));
    fireEvent.change(dialog.getByLabelText('Data'), { target: { value: '2026-12-15' } });
    fireEvent.change(dialog.getByLabelText('Motivo (opcional)'), { target: { value: ' contagem errada ' } });
    const form = dialog.getByRole('button', { name: 'Estornar' }).closest('form')!;
    act(() => { fireEvent.submit(form); fireEvent.submit(form); });
    expect(h.api.reverseAdjustment.mock.calls).toEqual([['a1', { unitId: 'u1', reversalDate: '2026-12-15', reason: 'contagem errada' }]]);
    await act(async () => release({ status: 'REVERSED', blockedReason: null }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onChanged).toHaveBeenCalledTimes(1);
    expect(h.api.listAdjustments).toHaveBeenCalledTimes(2);
    expect(h.notify).toHaveBeenCalledWith('Feito.', 'success');
  });
  it('a recusa 409 mostra os produtos e quanto falta, e o ajuste segue na lista', async () => {
    h.api.reverseAdjustment.mockRejectedValue({
      status: 409, code: 'REVERSAL_NEEDS_STOCK', message: 'x',
      details: { products: [{ productRef: 'p1', name: 'Shampoo', missingQty: 3, missingValueCents: 0 }] },
    });
    show();
    await screen.findByText(/R\$\s120,00/);
    click('Estornar');
    confirm('Estornar');
    const alert = await within(screen.getByRole('dialog')).findByRole('alert');
    expect(alert.textContent).toContain('Parte das unidades já saiu');
    expect(alert.textContent).toContain('Shampoo — faltam 3 un.');
    expect(alert.textContent).not.toContain('REVERSAL_NEEDS_STOCK');
    expect(onChanged).not.toHaveBeenCalled();
  });
  it('tentar de novo que continua parado avisa o motivo, sem sucesso; trocar a data e desistir mandam a data', async () => {
    const stopped = { status: 'APPLYING', blockedReason: 'ACCOUNTING_PERIOD_NOT_OPEN' };
    h.api.listAdjustments.mockResolvedValue(list([adjustment({ ...stopped, entryId: null })]));
    h.api.retryAdjustment.mockResolvedValue(stopped);
    h.api.abortAdjustment.mockResolvedValue({ status: 'REVERSED', blockedReason: null });
    show();
    await screen.findByText(/R\$\s120,00/);
    click('Tentar de novo');
    await waitFor(() => expect(h.notify).toHaveBeenCalledWith(expect.stringContaining('mês do lançamento está fechado'), 'warning'));
    click('Trocar a data');
    fireEvent.change(within(screen.getByRole('dialog')).getByLabelText('Data'), { target: { value: '2027-01-02' } });
    confirm('Trocar a data');
    await waitFor(() => expect(h.api.retryAdjustment).toHaveBeenLastCalledWith('a1', { unitId: 'u1', date: '2027-01-02' }));
    await act(async () => {});
    click('Desistir');
    fireEvent.change(within(screen.getByRole('dialog')).getByLabelText('Data'), { target: { value: '2027-01-03' } });
    confirm('Desistir');
    await waitFor(() => expect(h.api.abortAdjustment).toHaveBeenCalledWith('a1', { unitId: 'u1', reversalDate: '2027-01-03' }));
  });
});
