import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

// AccountingView doesn't `import React` — same shim as the other accounting panel tests
// (jsx:"preserve" + esbuild's classic runtime expects React in scope).
(globalThis as unknown as { React: typeof React }).React = React;
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { AccountingView } from '../AccountingView';

/**
 * F-AGING-5(b) — proves the seed-once contract between AgingPanel and the AP/AR panels,
 * orchestrated by AccountingView (`pendingCounterpartyFilter`): a navigation click from Aging
 * arrives at the target panel WITH the counterparty filter seeded; a later MANUAL revisit to
 * the same tab (which unmounts/remounts the panel, since `AccountingView` renders each tab
 * conditionally) arrives WITHOUT any filter. Every sibling panel is mocked to a trivial stub —
 * this test is about AccountingView's orchestration, not about any one panel's own behavior
 * (those have their own test suites).
 */

// L-20261113-152222-e69d: o erro da carga é configurável por teste (padrão: sem erro)
const hookState = vi.hoisted(() => ({ error: null as string | null, unitsFailed: false, reload: vi.fn(), retryUnits: vi.fn() }));

vi.mock('../hooks/useAccountingData', () => ({
  useAccountingData: () => ({
    units: [{ id: 'u1', label: 'Unidade 1' }],
    unitId: 'u1',
    setUnitId: vi.fn(),
    report: null,
    loadingUnits: false,
    loadingReport: false,
    error: hookState.error,
    unitsFailed: hookState.unitsFailed,
    reload: hookState.reload,
    retryUnits: hookState.retryUnits,
  }),
}));

vi.mock('../../../lib/services/accounting.service', () => ({
  accountingService: { getAccounts: vi.fn() },
}));
// Os painéis leem a atribuição do escopo (modo dono) — sem rede nos testes antigos.
vi.mock('../../../lib/services/accountantAssignments.service', () => ({
  accountantAssignmentsService: { listByScope: vi.fn(async () => []), listMine: vi.fn(async () => []) },
}));

// A AccountingView lê o kit e o binding da unidade no mount: sem mock, rede real cuja rejeição pode chegar depois do
// teardown (L-20261121-153450-3829). Mock compartilhado em ./accountingViewServiceMocks.
vi.mock('../../../lib/services/accountingBinding.service', async () => (await import('./accountingViewServiceMocks')).accountingBindingServiceMock());
vi.mock('../../../lib/services/accountingKit.service', async () => (await import('./accountingViewServiceMocks')).accountingKitServiceMock());
vi.mock('../../../lib/services/dimensions.service', () => ({
  dimensionsService: { listCatalog: vi.fn() },
}));

// Every other tab's panel is irrelevant to this test — trivial stubs avoid pulling in their
// own network calls / nested services.
vi.mock('../components/TrialBalanceTable', () => ({ TrialBalanceTable: () => null }));
vi.mock('../components/JournalEntriesPanel', () => ({ JournalEntriesPanel: () => null }));
vi.mock('../components/EntryApprovalsPanel', () => ({ EntryApprovalsPanel: () => null }));
vi.mock('../components/ChartOfAccountsPanel', () => ({ ChartOfAccountsPanel: () => null }));
vi.mock('../components/PeriodsPanel', () => ({ PeriodsPanel: () => null }));
vi.mock('../components/LedgerPanel', () => ({ LedgerPanel: () => null }));
vi.mock('../components/BalanceSheetPanel', () => ({ BalanceSheetPanel: () => null }));
vi.mock('../components/IncomeStatementPanel', () => ({ IncomeStatementPanel: () => null }));
vi.mock('../components/ImportExportPanel', () => ({ ImportExportPanel: () => null }));
vi.mock('../components/ReconciliationPanel', () => ({ ReconciliationPanel: () => null }));
vi.mock('../components/CompliancePanel', () => ({ CompliancePanel: () => null }));
vi.mock('../components/SpedGenerationPanel', () => ({ SpedGenerationPanel: () => null }));
vi.mock('../components/LalurPanel', () => ({ LalurPanel: () => null }));
vi.mock('../components/DFCPanel', () => ({ DFCPanel: () => null }));
vi.mock('../components/PeriodComparisonPanel', () => ({ PeriodComparisonPanel: () => null }));
vi.mock('../components/DailyJournalPanel', () => ({ DailyJournalPanel: () => null }));
vi.mock('../components/CounterpartiesPanel', () => ({ CounterpartiesPanel: () => null }));
vi.mock('../components/DimensionsPanel', () => ({ DimensionsPanel: () => null }));
vi.mock('../components/TaxAssessmentPanel', () => ({ TaxAssessmentPanel: () => <div data-testid="tax-assessment-panel-mock" /> }));
vi.mock('../components/NfePanel', () => ({
  NfePanel: (p: { onNavigateTab?: (tab: 'imobilizado', section: 'classes') => void }) =>
    React.createElement('button', { 'data-testid': 'nfe-panel-mock', onClick: () => p.onNavigateTab?.('imobilizado', 'classes') }, 'nfe'),
}));
vi.mock('../components/FixedAssetsPanel', () => ({
  FixedAssetsPanel: (p: { onNavigateToPeriods?: () => void; initialSection?: string }) =>
    React.createElement('button', { 'data-testid': 'fixed-assets-panel-mock', 'data-section': p.initialSection, onClick: p.onNavigateToPeriods }, 'fa'),
}));
vi.mock('../components/JournalEntryModal', () => ({
  JournalEntryModal: ({ isOpen }: { isOpen: boolean }) => (isOpen ? <div data-testid="entry-modal" /> : null),
}));

// AgingPanel stub: exposes two buttons that call the navigation callbacks with a fixed
// counterpartyId, exactly like a real click on a group row would.
vi.mock('../components/AgingPanel', () => ({
  AgingPanel: (props: { onNavigateToPayable?: (id: string) => void; onNavigateToReceivable?: (id: string) => void }) => (
    <div>
      <button type="button" onClick={() => props.onNavigateToPayable?.('cp-42')}>
        ir-para-pagar
      </button>
      <button type="button" onClick={() => props.onNavigateToReceivable?.('cp-42')}>
        ir-para-receber
      </button>
    </div>
  ),
}));

// AP/AR stubs: capture `initialFilters` into their OWN state on mount — same seed-once
// contract as the real panels (`useState(() => initialFilters ?? {})`, never re-synced from a
// later prop change). A naive "render the live prop" stub would be wrong here: it would flip
// back to null the moment AccountingView's cleanup effect clears `pendingCounterpartyFilter`,
// which is exactly the behavior this test must NOT observe (the real panels don't do that).
vi.mock('../components/AccountsPayablePanel', () => ({
  AccountsPayablePanel: (props: {
    initialFilters?: { counterpartyId?: string };
    initialInventoryPurchase?: { productRef: string; qty?: number };
  }) => {
    const [seed] = React.useState(() => props.initialFilters ?? null);
    const [inventory] = React.useState(() => props.initialInventoryPurchase ?? null);
    return <div data-testid="ap-panel" data-inventory={JSON.stringify(inventory)}>seed:{JSON.stringify(seed)}</div>;
  },
}));
vi.mock('../components/AccountsReceivablePanel', () => ({
  AccountsReceivablePanel: (props: { initialFilters?: { counterpartyId?: string } }) => {
    const [seed] = React.useState(() => props.initialFilters ?? null);
    return <div data-testid="ar-panel">seed:{JSON.stringify(seed)}</div>;
  },
}));

describe('AccountingView — F-AGING-5(b) cross-navigation seed', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/'); // a aba vive em ?tab=: não vaza entre testes
    vi.clearAllMocks();
    cleanup();
  });

  it('arrives at Contas a Pagar WITH the counterparty filter seeded when navigated from Aging', () => {
    render(<AccountingView />);

    fireEvent.click(screen.getByRole('tab', { name: /Aging/ }));
    fireEvent.click(screen.getByText('ir-para-pagar'));

    expect(screen.getByTestId('ap-panel').textContent).toBe('seed:{"counterpartyId":"cp-42"}');
  });

  it('arrives at Contas a Receber WITH the counterparty filter seeded when navigated from Aging', () => {
    render(<AccountingView />);

    fireEvent.click(screen.getByRole('tab', { name: /Aging/ }));
    fireEvent.click(screen.getByText('ir-para-receber'));

    expect(screen.getByTestId('ar-panel').textContent).toBe('seed:{"counterpartyId":"cp-42"}');
  });

  it('a later MANUAL revisit (via the tab bar) to the same tab arrives WITHOUT any filter', () => {
    render(<AccountingView />);

    // Navigate from Aging first — arrives filtered.
    fireEvent.click(screen.getByRole('tab', { name: /Aging/ }));
    fireEvent.click(screen.getByText('ir-para-pagar'));
    expect(screen.getByTestId('ap-panel').textContent).toBe('seed:{"counterpartyId":"cp-42"}');

    // Leave the tab (unmounts AccountsPayablePanel — AccountingView renders each tab
    // conditionally) and manually click back on it via the tab bar.
    fireEvent.click(screen.getByRole('tab', { name: /Contas a Receber/ }));
    fireEvent.click(screen.getByRole('tab', { name: /^Contas a Pagar$/ }));

    // The pending seed was consumed (cleared) right after the first mount — this remount
    // gets no filter, exactly like any manual visit.
    expect(screen.getByTestId('ap-panel').textContent).toBe('seed:null');
  });
});

describe('AccountingView — deep link do MovementModal (Entrada+Compra → Payable de estoque)', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/'); // a aba vive em ?tab=: não vaza entre testes
    vi.clearAllMocks();
    cleanup();
  });

  it('abre direto em Contas a Pagar com produto/quantidade como SEED, limpa a URL e não reaplica na revisita', () => {
    window.history.pushState({}, '', '/accounting?newInventoryPayable=prod-1&qty=3');
    render(<AccountingView />);

    expect(screen.getByTestId('ap-panel').getAttribute('data-inventory')).toBe('{"productRef":"prod-1","qty":3}');
    expect(window.location.search).toBe('?tab=contas-a-pagar'); // params do seed somem; a aba fica na URL

    fireEvent.click(screen.getByRole('tab', { name: /Contas a Receber/ }));
    fireEvent.click(screen.getByRole('tab', { name: /^Contas a Pagar$/ }));
    expect(screen.getByTestId('ap-panel').getAttribute('data-inventory')).toBe('null');
  });
});

describe('AccountingView — aba Apuração (FE-INCR-TAX-ASSESSMENT PR-1, F-1 a)', () => {
  it('a barra de abas tem "Apuração" e clicar nela renderiza o TaxAssessmentPanel', async () => {
    render(<AccountingView />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Apuração' }));
    expect(await screen.findByTestId('tax-assessment-panel-mock')).toBeInTheDocument();
  });
});

describe('AccountingView — aba NF-e (FE-INCR-NFE V4/V18)', () => {
  it('a barra de abas tem o botão "NF-e" e clicar nele renderiza o NfePanel', async () => {
    render(<AccountingView />);
    const tab = await screen.findByRole('tab', { name: /NF-e/ });
    fireEvent.click(tab);
    expect(await screen.findByTestId('nfe-panel-mock')).toBeInTheDocument();
  });
});

describe('AccountingView — aba Imobilizado (FE-INCR-FIXED-ASSETS item 1)', () => {
  it('a barra de abas tem "Imobilizado" (22ª, depois de Dimensões; a 23ª é Perfil fiscal — FE-INCR-DFE PR-0) e clicar nela renderiza o FixedAssetsPanel', async () => {
    render(<AccountingView />);
    const tabs = await screen.findAllByRole('tab');
    expect(tabs).toHaveLength(29); // 26ª virou Calendário fiscal (AGENDA-FISCAL PR-2); 24ª = Parâmetros legais (FE-INCR-LEGAL-PARAMS); 25ª = Política contábil (F-FE-POL-2 a); 26ª = Apuração (FE-INCR-TAX-ASSESSMENT PR-1); 27ª = Pendências (I5 PR-3); 28ª = Cobrança (FE-INCR-PAYMENT-PROVIDER)
    expect(tabs[24]).toHaveTextContent('Política contábil');
    expect(tabs[26]).toHaveTextContent('Apuração');
    expect(tabs[21]).toHaveTextContent('Imobilizado');
    expect(tabs[22]).toHaveTextContent('Perfil fiscal');
    fireEvent.click(tabs[21]);
    expect(await screen.findByTestId('fixed-assets-panel-mock')).toBeInTheDocument();
  });

  it('onNavigateToPeriods do painel troca para a aba Períodos', async () => {
    render(<AccountingView />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Imobilizado' }));
    fireEvent.click(await screen.findByTestId('fixed-assets-panel-mock'));
    await waitFor(() => expect(screen.getByRole('tab', { name: /Períodos/ })).toHaveAttribute('aria-selected', 'true'));
  });

  it('"cadastrar classe" da NF-e abre Imobilizado já em Classes; revisita manual pela barra volta a Bens (item 29)', async () => {
    render(<AccountingView />);
    fireEvent.click(await screen.findByRole('tab', { name: /NF-e/ }));
    fireEvent.click(await screen.findByTestId('nfe-panel-mock'));
    const panel = await screen.findByTestId('fixed-assets-panel-mock');
    expect(screen.getByRole('tab', { name: 'Imobilizado' })).toHaveAttribute('aria-selected', 'true');
    expect(panel).toHaveAttribute('data-section', 'classes');
    fireEvent.click(screen.getByRole('tab', { name: /NF-e/ }));
    await screen.findByTestId('nfe-panel-mock');
    fireEvent.click(screen.getByRole('tab', { name: 'Imobilizado' }));
    expect(await screen.findByTestId('fixed-assets-panel-mock')).toHaveAttribute('data-section', 'bens');
  });
});

describe('AccountingView — erro de carga e lançamento (e69d)', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/'); // a aba vive em ?tab=: não vaza entre testes
    vi.clearAllMocks();
    cleanup();
    hookState.error = null;
    hookState.unitsFailed = false;
  });

  it('erro da carga: role=alert com "Tentar novamente" que chama reload', () => {
    hookState.error = 'Falha ao carregar o balancete';
    render(<AccountingView />);
    expect(screen.getByRole('alert')).toHaveTextContent('Falha ao carregar o balancete');
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(hookState.reload).toHaveBeenCalledTimes(1);
  });

  it('erro ao carregar as unidades: "Tentar novamente" chama retryUnits, não reload', () => {
    hookState.error = 'Falha ao carregar as unidades.';
    hookState.unitsFailed = true;
    render(<AccountingView />);
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(hookState.retryUnits).toHaveBeenCalledTimes(1);
    expect(hookState.reload).not.toHaveBeenCalled();
  });

  it('Novo Lançamento: se o plano de contas não carrega, o modal NÃO abre com o select vazio', async () => {
    const { accountingService } = await import('../../../lib/services/accounting.service');
    const { dimensionsService } = await import('../../../lib/services/dimensions.service');
    vi.mocked(accountingService.getAccounts).mockRejectedValue(new Error('500'));
    vi.mocked(dimensionsService.listCatalog).mockResolvedValue({ entries: [] } as never);
    render(<AccountingView />);
    fireEvent.click(await screen.findByRole('button', { name: /Novo Lançamento/ }));
    await waitFor(() => expect(accountingService.getAccounts).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByTestId('entry-modal')).toBeNull();
  });
});
