import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AccountingView } from '../AccountingView';
import { accountantAssignmentsService } from '../../../lib/services/accountantAssignments.service';
import { accountingService } from '../../../lib/services/accounting.service';
import { accountingReviewService } from '../../../lib/services/accountingReview.service';
import { counterpartiesService } from '../../../lib/services/counterparties.service';
import { dimensionsService } from '../../../lib/services/dimensions.service';

(globalThis as unknown as { React: typeof React }).React = React;

/**
 * L-20261201-145007-4597 / L-20261201-150904-39f3 — trocar de unidade na contabilidade não deixa nada da unidade
 * anterior na tela. Os painéis sob prova são os reais; a unidade escolhida vem de um dublê com estado do
 * `useAccountingData`, para o `<select>` da View trocar de verdade.
 */

const firstUnit = vi.hoisted(() => ({ id: 'u1' })); // '' = as unidades ainda não chegaram
vi.mock('../hooks/useAccountingData', () => ({
  useAccountingData: () => {
    const [unitId, setUnitId] = React.useState(firstUnit.id);
    React.useEffect(() => { if (!unitId) setUnitId('u1'); }, [unitId]);
    return {
      units: [{ id: 'u1', label: 'Unidade 1' }, { id: 'u2', label: 'Unidade 2' }],
      unitId, setUnitId, report: null, loadingUnits: false, loadingReport: false, error: null, unitsFailed: false,
      reload: vi.fn(), retryUnits: vi.fn(),
    };
  },
}));
vi.mock('../../../lib/services/accountingBinding.service', async () => (await import('./accountingViewServiceMocks')).accountingBindingServiceMock());
vi.mock('../../../lib/services/accountingKit.service', async () => (await import('./accountingViewServiceMocks')).accountingKitServiceMock());

// Vizinhos da Compliance e telas que não são o objeto da prova: nulos, para nada ir à rede.
vi.mock('../components/CompliancePanel', async (orig) => ({ ...(await orig<object>()), CompliancePanel: () => null }));
vi.mock('../components/LalurPanel', async (orig) => ({ ...(await orig<object>()), LalurPanel: () => null }));
vi.mock('../components/SpedGenerationPanel', async (orig) => ({ ...(await orig<object>()), SpedGenerationPanel: () => null }));
vi.mock('../components/DeliveryPanel', async (orig) => ({ ...(await orig<object>()), DeliveryPanel: () => null }));
vi.mock('../governance/AccountantAssignmentSection', () => ({ AccountantAssignmentSection: () => null }));
// A faixa de ativação é remontada por unidade pela própria View e não é o objeto da prova.
vi.mock('../components/AccountingActivationBanner', () => ({ AccountingActivationBanner: () => null }));
vi.mock('../components/PeriodsPanel', () => ({ PeriodsPanel: () => null }));
vi.mock('../components/JournalEntryModal', () => ({
  JournalEntryModal: (p: { isOpen: boolean; accounts: { id: string }[]; dimensionCatalog: { id: string }[] }) =>
    (p.isOpen ? <div data-testid="entry-modal">{JSON.stringify([p.accounts.map((a) => a.id), p.dimensionCatalog.map((d) => d.id)])}</div> : null),
}));
vi.mock('../components/PaymentProviderPanel', () => ({
  PaymentProviderPanel: (p: {
    unitId: string; onOpenReconciliation: (gl: string) => void; onOpenReceivable: (id: string, doc: string) => void;
  }) => (
    <>
      <button type="button" onClick={() => p.onOpenReconciliation(`gl-${p.unitId}`)}>abrir-conciliacao</button>
      <button type="button" onClick={() => p.onOpenReceivable(`t-${p.unitId}`, `doc-${p.unitId}`)}>abrir-titulo</button>
    </>
  ),
}));
// Dublês que só mostram o que receberam como seed.
vi.mock('../components/AccountsPayablePanel', () => ({
  AccountsPayablePanel: (p: { initialFilters?: unknown; initialInventoryPurchase?: unknown }) => (
    <div data-testid="seed">{JSON.stringify([p.initialInventoryPurchase ?? null, p.initialFilters ?? null])}</div>
  ),
}));
vi.mock('../components/AccountsReceivablePanel', () => ({
  AccountsReceivablePanel: (p: { initialFilters?: unknown; initialChargesReceivableId?: string }) => (
    <div data-testid="seed">{JSON.stringify([p.initialChargesReceivableId ?? null, p.initialFilters ?? null])}</div>
  ),
}));
vi.mock('../components/AgingPanel', () => ({
  AgingPanel: (p: { onNavigateToPayable: (id: string) => void; onNavigateToReceivable: (id: string) => void }) => (
    <>
      <button type="button" onClick={() => p.onNavigateToPayable('forn-u1')}>aging-pagar</button>
      <button type="button" onClick={() => p.onNavigateToReceivable('cli-u1')}>aging-receber</button>
    </>
  ),
}));
vi.mock('../components/ReconciliationPanel', () => ({
  ReconciliationPanel: (p: { initialGlAccountId?: string }) => <div data-testid="recon">{p.initialGlAccountId ?? 'primeira'}</div>,
}));

type Deferred = { promise: Promise<unknown>; resolve: (v: unknown) => void };
function deferred(): Deferred {
  let resolve!: (v: unknown) => void;
  const promise = new Promise<unknown>((res) => { resolve = res; });
  return { promise, resolve };
}

type AnyAsync = (...args: unknown[]) => Promise<unknown>;
const spy = (service: object, method: string, impl: AnyAsync) =>
  vi.spyOn(service as unknown as Record<string, AnyAsync>, method).mockImplementation(impl);

const tab = (name: string) => fireEvent.click(screen.getByRole('tab', { name }));
const unitSelect = () => screen.getByDisplayValue(/^Unidade [12]$/);
const switchUnit = (id: 'u1' | 'u2') => fireEvent.change(unitSelect(), { target: { value: id } });

const line = (name: string) => ({ accountId: name, code: '1', name, amountCents: '100000' });
const section = (name: string) => ({ accounts: [line(name)], totalCents: '100000' });
const empty = { accounts: [], totalCents: '0' };
const diagnostics = {
  mappingVersion: 'v1', unmappedAccounts: [], removedAccountsReferenced: [],
  hasUnclosedPriorYearResult: false, priorYearResultCents: 0, warnings: [],
};
const computed = { amountCents: '0', isComputed: true, computation: 'sum' };
const head = (unitId: string) => ({
  unitId, mappingVersion: 'v1', fromDate: '2026-01-01', toDate: '2026-06-30', reportStatus: 'OK', diagnostics,
});

const statements = [
  {
    aba: 'BP', botao: /Gerar BP/, metodo: 'getBalanceSheet',
    relatorio: (u: string) => ({
      ...head(u), periodSemantics: 'as_of', asOf: '2026-06-30', assets: section(`zz-${u}`), liabilities: empty,
      equity: empty, netResultLine: { ...computed, fromDate: '2026-01-01', toDate: '2026-06-30' }, balanced: true,
    }),
  },
  {
    aba: 'DRE', botao: /Gerar DRE/, metodo: 'getIncomeStatement',
    relatorio: (u: string) => ({
      ...head(u), periodSemantics: 'year_to_date', grossRevenue: section(`zz-${u}`), revenueDeductions: empty,
      costOfGoodsSold: empty, financialResult: empty, expenses: empty, netResult: computed,
    }),
  },
  {
    aba: 'DFC', botao: /Gerar DFC/, metodo: 'getCashFlow',
    relatorio: (u: string) => ({
      ...head(u), method: 'indirect', periodSemantics: 'year_to_date',
      operating: { accounts: [], netResultCents: '0', adjustmentsCents: '0', totalCents: '0' },
      investing: section(`zz-${u}`), financing: empty, openingCashCents: '0', closingCashCents: '100000',
      reconciliation: { sectionsTotalCents: '100000', computedClosingCents: '100000', reconciles: true }, warnings: [],
    }),
  },
];

beforeEach(() => {
  window.history.replaceState(null, '', '/');
  spy(accountantAssignmentsService, 'listByScope', async () => []);
  spy(accountantAssignmentsService, 'listMine', async () => []);
});
afterEach(() => {
  firstUnit.id = 'u1';
  cleanup();
  vi.restoreAllMocks();
});

describe('AccountingView — troca de unidade', () => {
  it.each(statements)('relatório por clique ($aba) da unidade anterior some', async ({ aba, botao, metodo, relatorio }) => {
    spy(accountingService, metodo, async (unitId) => relatorio(String(unitId)));
    render(<AccountingView />);
    tab(aba);
    fireEvent.click(screen.getByRole('button', { name: botao }));
    expect(await screen.findByText(/zz-u1/)).toBeInTheDocument();

    switchUnit('u2');

    expect(screen.queryByText(/zz-u1/)).toBeNull();
  });

  it('a conta escolhida no razão volta ao inicial', async () => {
    spy(accountingService, 'getAccounts', async () => ({
      accounts: [
        { id: 'a1', code: '1.1.1', name: 'Caixa', nature: 'Asset', acceptsEntries: true },
        { id: 'a2', code: '1.1.2', name: 'Banco', nature: 'Asset', acceptsEntries: true },
      ],
    }));
    spy(accountingService, 'getAccountLedger', async () => ({
      unitId: 'u1', account: { accountId: 'a1', code: '1.1.1', name: 'Caixa', nature: 'Asset' }, rows: [], closingBalanceCents: 0,
    }));
    render(<AccountingView />);
    tab('Razão');
    await screen.findByRole('option', { name: /Caixa/ });
    const conta = () => screen.getAllByRole('combobox').find((el) => el !== unitSelect()) as HTMLSelectElement;
    fireEvent.change(conta(), { target: { value: '1.1.2' } });
    expect(conta().value).toBe('1.1.2');

    switchUnit('u2');

    // O inicial do painel é a primeira conta do plano.
    await waitFor(() => expect(conta().value).toBe('1.1.1'));
  });

  it('o "sem permissão" de uma unidade não fica no painel da outra', async () => {
    spy(accountingReviewService, 'list', async (unitId) => {
      if (unitId === 'u1') throw Object.assign(new Error('forbidden'), { status: 403 });
      return [];
    });
    render(<AccountingView />);
    tab('Compliance');
    await screen.findByRole('alert');
    expect(screen.queryByRole('button', { name: 'Abrir revisão' })).toBeNull();

    switchUnit('u2');

    expect(await screen.findByRole('button', { name: 'Abrir revisão' })).toBeInTheDocument();
  });

  it('a conta da conciliação apontada na unidade anterior não vai junto', () => {
    render(<AccountingView />);
    tab('Cobrança');
    fireEvent.click(screen.getByRole('button', { name: 'abrir-conciliacao' }));
    expect(screen.getByTestId('recon')).toHaveTextContent('gl-u1');

    switchUnit('u2');

    expect(screen.getByTestId('recon')).toHaveTextContent('primeira');
  });

  it('o "Novo Lançamento" pedido na unidade anterior não abre o modal na atual', async () => {
    const contas = deferred();
    spy(accountingService, 'getAccounts', () => contas.promise);
    spy(dimensionsService, 'listCatalog', async () => []);
    render(<AccountingView />);
    tab('Balancete');
    fireEvent.click(screen.getByRole('button', { name: /Novo Lançamento/ }));

    switchUnit('u2');
    await act(async () => { contas.resolve({ accounts: [] }); });

    expect(screen.queryByTestId('entry-modal')).toBeNull();
  });

  const counterparty = (unitId: string) => ({
    id: `c-${unitId}`, userId: 'o', unitId, type: 'SUPPLIER', name: `zz-${unitId}`, ref: null, deletedAt: null,
    createdAt: '', updatedAt: '',
  });

  it.each(['recarga antes de B', 'B antes da recarga'])(
    'gravação iniciada em A que termina depois da troca não põe A na tela (%s)',
    async (ordem) => {
      const gravacao = deferred();
      const cargas: Array<{ unitId: string; resposta: Deferred }> = [];
      spy(counterpartiesService, 'listCounterparties', (q) => {
        const resposta = deferred();
        cargas.push({ unitId: (q as { unitId: string }).unitId, resposta });
        return resposta.promise;
      });
      spy(counterpartiesService, 'archiveCounterparty', () => gravacao.promise);
      const solta = (unitId: string) =>
        act(async () => { cargas.filter((c) => c.unitId === unitId).forEach((c) => c.resposta.resolve([counterparty(unitId)])); });

      render(<AccountingView />);
      tab('Contrapartes');
      await solta('u1');
      fireEvent.click(screen.getByRole('button', { name: 'Arquivar' }));
      fireEvent.click(screen.getByRole('button', { name: 'Confirmar arquivamento' }));

      switchUnit('u2');
      await act(async () => { gravacao.resolve(undefined); });
      if (ordem === 'recarga antes de B') { await solta('u1'); await solta('u2'); }
      else { await solta('u2'); await solta('u1'); }

      expect(screen.getByText('zz-u2')).toBeInTheDocument();
      expect(screen.queryByText('zz-u1')).toBeNull();
    },
  );

  it('controle: a gravação na mesma unidade continua recarregando a lista, e o relatório resiste a um re-render', async () => {
    let cargas = 0;
    spy(counterpartiesService, 'listCounterparties', async () => (cargas++ === 0 ? [counterparty('u1')] : []));
    spy(counterpartiesService, 'archiveCounterparty', async () => undefined);
    spy(accountingService, 'getBalanceSheet', async (u) => statements[0].relatorio(String(u)));
    const view = render(<AccountingView />);
    tab('Contrapartes');
    fireEvent.click(await screen.findByRole('button', { name: 'Arquivar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar arquivamento' }));
    await waitFor(() => expect(screen.queryAllByText('zz-u1')).toHaveLength(0));
    expect(cargas).toBe(2);

    tab('BP');
    fireEvent.click(screen.getByRole('button', { name: /Gerar BP/ }));
    await screen.findByText(/zz-u1/);
    view.rerender(<AccountingView />);
    expect(screen.getByText(/zz-u1/)).toBeInTheDocument();
  });
});

describe('AccountingView — o modal de lançamento não leva nada de uma unidade a outra (L-20261223-062057-e016)', () => {
  const conta = (id: string) => ({ accounts: [{ id, code: '1', name: id, acceptsEntries: true }] });
  const novo = () => fireEvent.click(screen.getByRole('button', { name: /Novo lançamento/i }));
  const modal = () => screen.queryByTestId('entry-modal')?.textContent ?? null;

  it('trocar de unidade com o modal aberto fecha o modal; reaberto, não mostra as dimensões da anterior', async () => {
    spy(accountingService, 'getAccounts', async (u) => conta(`conta-${String(u)}`));
    spy(dimensionsService, 'listCatalog', async (q) =>
      ((q as { unitId: string }).unitId === 'u1' ? [{ id: 'dim-u1' }] : new Promise<never>(() => undefined)));
    render(<AccountingView />);
    tab('Balancete');
    novo();
    await waitFor(() => expect(modal()).toBe('[["conta-u1"],["dim-u1"]]'));

    switchUnit('u2');
    expect(modal()).toBeNull();

    novo();
    await waitFor(() => expect(modal()).toBe('[["conta-u2"],[]]'));
  });

  it('falha atrasada da unidade anterior não esvazia o modal já aberto na nova', async () => {
    const recusar: Array<(e: unknown) => void> = [];
    const presa = () => new Promise<never>((_ok, rej) => { recusar.push(rej); });
    spy(accountingService, 'getAccounts', (u) => (u === 'u1' ? presa() : Promise.resolve(conta('conta-u2'))));
    spy(dimensionsService, 'listCatalog', (q) => ((q as { unitId: string }).unitId === 'u1' ? presa() : Promise.resolve([{ id: 'dim-u2' }])));
    render(<AccountingView />);
    tab('Balancete');
    novo();
    switchUnit('u2');
    novo();
    await waitFor(() => expect(modal()).toBe('[["conta-u2"],["dim-u2"]]'));

    await act(async () => { recusar.forEach((r) => r(new Error('rede'))); });

    expect(recusar.length).toBeGreaterThanOrEqual(2);
    expect(modal()).toBe('[["conta-u2"],["dim-u2"]]');
  });
});

describe('AccountingView — seed de uso único não vai para outra unidade', () => {
  const seed = () => screen.getByTestId('seed').textContent;
  const link = '/?newInventoryPayable=prod-A&qty=3';

  it('compra de estoque do link direto', () => {
    window.history.replaceState(null, '', link);
    render(<AccountingView />);
    expect(seed()).toContain('prod-A');

    switchUnit('u2');

    expect(seed()).toBe('[null,null]');
  });

  it('o link direto sobrevive à chegada da primeira unidade', async () => {
    firstUnit.id = '';
    window.history.replaceState(null, '', link);
    render(<AccountingView />);

    expect(await screen.findByTestId('seed')).toHaveTextContent('prod-A');
  });

  it.each([
    ['Aging', 'aging-pagar', 'forn-u1'],
    ['Aging', 'aging-receber', 'cli-u1'],
    ['Cobrança', 'abrir-titulo', 't-u1'],
  ])('navegação a partir de %s (%s)', (aba, botao, valor) => {
    render(<AccountingView />);
    tab(aba);
    fireEvent.click(screen.getByRole('button', { name: botao }));
    expect(seed()).toContain(valor);

    switchUnit('u2');

    expect(seed()).toBe('[null,null]');
  });
});
