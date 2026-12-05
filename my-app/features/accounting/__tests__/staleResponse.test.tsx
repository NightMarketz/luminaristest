import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { accountantAssignmentsService } from '../../../lib/services/accountantAssignments.service';
import { accountingService } from '../../../lib/services/accounting.service';
import { accountingContactsService } from '../../../lib/services/accountingContacts.service';
import { accountingDeliveryService } from '../../../lib/services/accountingDelivery.service';
import { accountingReviewService } from '../../../lib/services/accountingReview.service';
import { accountsPayableService } from '../../../lib/services/accountsPayable.service';
import { accountsReceivableService } from '../../../lib/services/accountsReceivable.service';
import { bankSettlementService } from '../../../lib/services/bankSettlement.service';
import { collectionChargesService } from '../../../lib/services/collectionCharges.service';
import { counterpartiesService } from '../../../lib/services/counterparties.service';
import { dataExchangeService } from '../../../lib/services/dataExchange.service';
import { dimensionsService } from '../../../lib/services/dimensions.service';
import { entryApprovalsService } from '../../../lib/services/entryApprovals.service';
import { fiscalProfileService } from '../../../lib/services/fiscalProfile.service';
import { fixedAssetsService } from '../../../lib/services/fixedAssets.service';
import { lalurService } from '../../../lib/services/lalur.service';
import { partnersService } from '../../../lib/services/partners.service';
import { paymentAccountsService } from '../../../lib/services/paymentAccounts.service';
import { policyVersionsService } from '../../../lib/services/policyVersions.service';
import { AccountsPayablePanel } from '../components/AccountsPayablePanel';
import { AccountsReceivablePanel } from '../components/AccountsReceivablePanel';
import { BankSettlementPanel } from '../components/BankSettlementPanel';
import { ChartOfAccountsPanel } from '../components/ChartOfAccountsPanel';
import { CollectionChargesList } from '../components/CollectionChargesList';
import { CounterpartiesPanel } from '../components/CounterpartiesPanel';
import { DeliveryPanel } from '../components/DeliveryPanel';
import { DimensionsPanel } from '../components/DimensionsPanel';
import { EntryApprovalsPanel } from '../components/EntryApprovalsPanel';
import { FixedAssetsPanel } from '../components/FixedAssetsPanel';
import { FixedAssetsSection } from '../components/FixedAssetsSection';
import { JournalEntriesPanel } from '../components/JournalEntriesPanel';
import { LalurPanel } from '../components/LalurPanel';
import { LalurParteBMovementsSection } from '../components/LalurParteBMovementsSection';
import { LedgerPanel } from '../components/LedgerPanel';
import { PartnersSection } from '../components/PartnersSection';
import { PeriodsPanel } from '../components/PeriodsPanel';
import { ReconciliationMatchModal } from '../components/ReconciliationMatchModal';
import { ReconciliationPanel } from '../components/ReconciliationPanel';
import { ReviewPanel } from '../components/ReviewPanel';
import { AccountantAssignmentSection } from '../governance/AccountantAssignmentSection';
import { PolicyVersionsPanel } from '../governance/PolicyVersionsPanel';

(globalThis as unknown as { React: typeof React }).React = React;

/**
 * L-20261113-222330-7cb0 — os painéis da contabilidade buscam em `useEffect` sem descartar resposta velha:
 * a resposta de um recorte anterior (outra unidade, outro filtro, outra conta), chegando depois da atual,
 * sobrescreve a tela. Um caso por carregamento: o recorte atual responde primeiro, o anterior depois.
 */

type AnyAsync = (...args: unknown[]) => Promise<unknown>;
type Deferred = { promise: Promise<unknown>; resolve: (v: unknown) => void; reject: (e: unknown) => void };

function deferred(): Deferred {
  let resolve!: (v: unknown) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<unknown>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

const bag = (service: object) => service as unknown as Record<string, AnyAsync>;
const ALL_SERVICES: object[] = [
  accountantAssignmentsService, accountingService, accountingContactsService, accountingDeliveryService,
  accountingReviewService, accountsPayableService, accountsReceivableService, bankSettlementService,
  collectionChargesService, counterpartiesService, dataExchangeService, dimensionsService, entryApprovalsService,
  fiscalProfileService, fixedAssetsService, lalurService, partnersService, paymentAccountsService, policyVersionsService,
];

/** Toda chamada de serviço fica em voo até o caso dizer o contrário — nada vai à rede. */
function silenceAll() {
  for (const service of ALL_SERVICES) {
    const methods = bag(service);
    for (const key of Object.keys(methods)) {
      if (typeof methods[key] === 'function') vi.spyOn(methods, key).mockImplementation(() => new Promise<never>(() => {}));
    }
  }
}

/** Resposta imediata, para o que o painel precisa antes do carregamento sob prova. */
function now(service: object, method: string, value: (args: unknown[]) => unknown) {
  vi.spyOn(bag(service), method).mockImplementation(async (...args) => value(args));
}

/** Carregamento sob prova: cada chamada fica presa no recorte (`keyOf`) até o caso soltar. */
function hold(service: object, method: string, keyOf: (args: unknown[]) => string) {
  const calls = new Map<string, Deferred[]>();
  vi.spyOn(bag(service), method).mockImplementation((...args) => {
    const call = deferred();
    const key = keyOf(args);
    calls.set(key, [...(calls.get(key) ?? []), call]);
    return call.promise;
  });
  const of = (key: string) => calls.get(key) ?? [];
  return {
    asked: (key: string) => waitFor(() => expect(of(key).length, `nenhuma chamada para ${key}`).toBeGreaterThan(0)),
    answer: (key: string, value: unknown) => act(async () => { of(key).forEach((c) => c.resolve(value)); }),
    fail: (key: string, error: Error) => act(async () => { of(key).forEach((c) => c.reject(error)); }),
  };
}

const unitArg = (args: unknown[]) => (typeof args[0] === 'string' ? args[0] : (args[0] as { unitId: string }).unitId);
const argAt = (index: number) => (args: unknown[]) => String(args[index]);
const fieldAt = (index: number, field: string) => (args: unknown[]) =>
  String((args[index] as Record<string, unknown>)[field] ?? '');

const marker = (key: string) => () => screen.queryAllByText(new RegExp(`zz-${key}(?![\\w.])`));

/** Dispara a corrida: o recorte `current` responde primeiro; o `previous`, velho, responde depois. */
async function expectStaleDiscarded(o: {
  held: ReturnType<typeof hold>;
  previous: string;
  current: string;
  payload: (key: string) => unknown;
  change: () => void | Promise<void>;
  shows?: (key: string) => () => HTMLElement[];
}) {
  const shows = o.shows ?? marker;
  await o.held.asked(o.previous);
  await o.change();
  await o.held.asked(o.current);
  await o.held.answer(o.current, o.payload(o.current));
  // controle: se isto falhar, o problema é o cenário, não a lacuna
  await waitFor(() => expect(shows(o.current)().length, 'a resposta atual não apareceu').toBeGreaterThan(0));
  await o.held.answer(o.previous, o.payload(o.previous));
  expect(shows(o.previous)(), 'a resposta velha apareceu na tela').toHaveLength(0);
  expect(shows(o.current)().length, 'a resposta velha apagou a atual').toBeGreaterThan(0);
}

/** Troca de unidade com o painel montado — o select de unidade da `AccountingView` não remonta o painel. */
function mountByUnit(element: (unitId: string) => React.ReactElement) {
  const view = render(element('A'));
  return () => { view.rerender(element('B')); };
}

const byUnit = async (
  element: (unitId: string) => React.ReactElement,
  held: ReturnType<typeof hold>,
  payload: (unitId: string) => unknown,
) => expectStaleDiscarded({ held, previous: 'A', current: 'B', payload, change: mountByUnit(element) });

const noop = () => {};

// ── fixtures ────────────────────────────────────────────────────────────────
const entry = (key: string, status = 'Posted') => ({
  id: `e-${key}`, userId: 'o', unitId: key, date: '2026-06-10T00:00:00.000Z', description: `zz-${key}`, status,
  sourceType: 'manual', sourceId: null, reversedById: null, fiscalYear: null, entryNumber: null, version: 1,
  contentHash: null, createdById: 'o', submittedById: null, approvedById: null,
  createdAt: '2026-06-10T00:00:00.000Z', updatedAt: '2026-06-10T00:00:00.000Z', postings: [],
});
const account = (name: string, over: Record<string, unknown> = {}) => ({
  id: 'a1', code: '1.1.1', name, nature: 'Asset', acceptsEntries: true, ...over,
});
const counterparty = (key: string) => ({
  id: 'cp1', userId: 'o', unitId: key, type: 'SUPPLIER', name: `zz-${key}`, ref: null, createdById: null,
  createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', deletedAt: null,
});
const title = (key: string) => ({
  id: 't1', userId: 'o', unitId: key, documentNumber: 'NF-1', description: 'd', issueDate: '2026-06-01',
  dueDate: '2026-06-10', amountCents: 150000, status: 'OPEN', createdById: 'o', cancelledById: null,
  cancelReason: null, createdAt: '2026-06-01T00:00:00Z', updatedAt: '2026-06-01T00:00:00Z', deletedAt: null,
  counterpartyId: null, remainingCents: 150000,
});
const statement = (key: string) => ({
  id: `s-${key}`, userId: 'o', unitId: key, glAccountId: 'g1', statementRef: `zz-${key}`, periodStart: '2025-03-01',
  periodEnd: '2025-03-31', openingBalanceCents: null, closingBalanceCents: null, sha256: 'x', attachmentId: null,
  importedById: null, paymentAccountId: null, createdAt: '', updatedAt: '', deletedAt: null,
});
const contact = (name: string) => ({
  id: 'c1', unitId: 'u', name, email: 'a@x.com', cpf: '52998224725', phone: null, crcNumber: 'SP-1/O-1',
  crcUf: 'SP', deletedAt: null,
});
const parteB = (over: Record<string, unknown> = {}) => ({
  id: 'b1', userId: 'o', unitId: 'u', codCtaB: 'PF-2024', descricao: 'Prejuízo', dtCriacao: '2024-12-31T00:00:00.000Z',
  codPbRfb: '1000', dtLimite: null, codTributo: 'I', saldoIniCents: 0, indSaldoIni: 'D', cnpjSitEsp: null,
  createdById: null, createdAt: '', updatedAt: '', deletedAt: null, ...over,
});
const lalurEntry = (over: Record<string, unknown> = {}) => ({
  id: 'le1', userId: 'o', unitId: 'u', year: 2025, quarter: 'T01', livro: 'lalur', codigo: '7', valorCents: 100,
  indRelacao: '1', histLancamento: 'h', parteBId: null, accountId: null, createdById: null, createdAt: '',
  updatedAt: '', deletedAt: null, ...over,
});
const klass = (name: string) => ({
  id: 'c1', code: 'MAQ', name, depreciable: true, costAccountId: 'a1', accumulatedDepreciationAccountId: null,
});
const asset = (key: string) => ({
  id: `fa-${key}`, unitId: key, classId: 'c1', code: 'PC-01', description: `zz-${key}`, ncmPrefix: null, quantity: 1,
  costCents: 500000, residualValueCents: 0, rateId: null, annualRateBp: 2000, bookAnnualRateBp: null,
  bookRateJustification: null, openingAccumulatedCents: 0, accumulatedDepreciationCents: 0, status: 'ACTIVE',
  acquiredAt: '2026-03-01T00:00:00.000Z', activatedAt: '2026-03-01T00:00:00.000Z', disposedAt: null,
  disposalEntryId: null, sourceDocumentId: null, payableId: null, sourceItemRef: null, version: 1,
});
const assignment = (over: Record<string, unknown> = {}) => ({
  id: 'as1', unitId: 'u', status: 'ACTIVE', accountingContactId: 'c1', accountantUserId: 'acc-1', crcNumber: 'SP-1/O-3',
  crcUf: 'SP', activeFrom: '2026-10-01T12:00:00Z', activeUntil: null, endReason: null, createdAt: '2026-10-01T12:00:00Z',
  ...over,
});

afterEach(() => { vi.restoreAllMocks(); });

describe('contabilidade — resposta velha não sobrescreve a atual (L-20261113-222330-7cb0)', () => {
  const journal = (unitId: string) => <JournalEntriesPanel unitId={unitId} onReversalComplete={noop} onNavigateToPeriods={noop} />;

  it('JournalEntriesPanel: lançamentos', async () => {
    silenceAll();
    const held = hold(accountingService, 'listEntries', unitArg);
    await byUnit(journal, held, (u) => ({ entries: [entry(u)], total: 1 }));
  });

  it('JournalEntriesPanel: erro velho não aparece sobre a lista atual', async () => {
    silenceAll();
    const held = hold(accountingService, 'listEntries', unitArg);
    const change = mountByUnit(journal);
    await held.asked('A');
    change();
    await held.asked('B');
    await held.answer('B', { entries: [entry('B')], total: 1 });
    await held.fail('A', new Error('falha-da-unidade-anterior'));
    expect(screen.queryByText('falha-da-unidade-anterior'), 'o erro velho apareceu na tela').toBeNull();
  });

  it('JournalEntriesPanel: resposta velha não encerra o carregamento da atual', async () => {
    silenceAll();
    const held = hold(accountingService, 'listEntries', unitArg);
    const change = mountByUnit(journal);
    await held.asked('A');
    change();
    await held.asked('B');
    await held.answer('A', { entries: [entry('A')], total: 1 });
    expect(screen.queryByText('Carregando lançamentos…'), 'a resposta velha encerrou o carregamento').not.toBeNull();
    expect(marker('A')(), 'a resposta velha apareceu na tela').toHaveLength(0);
  });

  it('AccountsPayablePanel: títulos', async () => {
    silenceAll();
    const held = hold(accountsPayableService, 'listPayables', unitArg);
    await byUnit((u) => <AccountsPayablePanel unitId={u} />, held,
      (u) => ({ payables: [{ ...title(u), supplierName: `zz-${u}`, payments: [] }], total: 1 }));
  });

  it('AccountsPayablePanel: contrapartes do filtro', async () => {
    silenceAll();
    const held = hold(counterpartiesService, 'listCounterparties', unitArg);
    await byUnit((u) => <AccountsPayablePanel unitId={u} />, held, (u) => [counterparty(u)]);
  });

  it('AccountsReceivablePanel: títulos', async () => {
    silenceAll();
    const held = hold(accountsReceivableService, 'listReceivables', unitArg);
    await byUnit((u) => <AccountsReceivablePanel unitId={u} />, held,
      (u) => ({ receivables: [{ ...title(u), customerName: `zz-${u}`, receipts: [] }], total: 1 }));
  });

  it('AccountsReceivablePanel: contrapartes do filtro', async () => {
    silenceAll();
    const held = hold(counterpartiesService, 'listCounterparties', unitArg);
    await byUnit((u) => <AccountsReceivablePanel unitId={u} />, held, (u) => [counterparty(u)]);
  });

  it('BankSettlementPanel: baixas por retorno', async () => {
    silenceAll();
    now(accountingService, 'listBankStatements', ([u]) => ({ statements: [statement(String(u))], total: 1 }));
    const held = hold(bankSettlementService, 'list', fieldAt(1, 'statementId'));
    await expectStaleDiscarded({
      held, previous: 's-A', current: 's-B',
      change: mountByUnit((u) => <BankSettlementPanel unitId={u} glAccountId="g1" onLedgerChange={noop} />),
      payload: (key) => ({
        total: 1,
        items: [{
          id: `b-${key}`, origin: 'STATEMENT_LINE', status: 'PENDING', titleType: 'PAYABLE', titleId: 't1',
          proposedCents: 100, chargeCents: 0, feeCents: 0,
          line: { id: 'l1', date: '2025-03-10', amountCents: -100, description: 'PIX', externalRef: null },
          title: { openCents: 100, dueDate: '2025-03-10', counterpartyName: `zz-${key}`, status: 'OPEN' },
          settlementId: null, chargeEntryId: null, feeEntryId: null, reason: null, failedStep: null, confirmedAt: null,
        }],
      }),
    });
  });

  it('ChartOfAccountsPanel: plano de contas', async () => {
    silenceAll();
    const held = hold(accountingService, 'getAccounts', unitArg);
    await byUnit((u) => <ChartOfAccountsPanel unitId={u} canManage={false} />, held,
      (u) => ({ accounts: [account(`zz-${u}`)] }));
  });

  it('CollectionChargesList: cobranças', async () => {
    silenceAll();
    const held = hold(collectionChargesService, 'listByUnit', unitArg);
    await byUnit((u) => <CollectionChargesList unitId={u} onOpenReceivable={noop} />, held, (u) => ({
      total: 1, page: 1, limit: 20,
      items: [{
        id: `c-${u}`, unitId: u, receivableId: 'r1', paymentAccountId: 'pa1', kind: 'BOLETO', amountCents: '150000',
        expiresAt: '2099-01-01T00:00:00Z', status: 'PENDING', providerRef: 'o1', providerPaymentRef: null,
        providerStatus: 'action_required', providerStatusDetail: null, paidAt: null, failReason: null,
        instrument: { digitableLine: '2379' }, createdAt: '2026-10-23T00:00:00Z', updatedAt: '2026-10-23T10:00:00Z',
        receivableDocumentNumber: `zz-${u}`, receivableCancelled: false,
      }],
    }));
  });

  it('CounterpartiesPanel: cadastro', async () => {
    silenceAll();
    const held = hold(counterpartiesService, 'listCounterparties', unitArg);
    await byUnit((u) => <CounterpartiesPanel unitId={u} />, held, (u) => [counterparty(u)]);
  });

  it('DeliveryPanel: contadores', async () => {
    silenceAll();
    const held = hold(accountingContactsService, 'listContacts', unitArg);
    await byUnit((u) => <DeliveryPanel unitId={u} onNavigateTab={noop} />, held, (u) => [contact(`zz-${u}`)]);
  });

  it('DeliveryPanel: histórico de entregas', async () => {
    silenceAll();
    const held = hold(accountingDeliveryService, 'list', unitArg);
    await byUnit((u) => <DeliveryPanel unitId={u} onNavigateTab={noop} />, held, (u) => ({
      items: [{
        id: `d-${u}`, unitId: u, contactId: 'c1', periodStart: '2025-01-01', periodEnd: '2025-12-31', status: 'FAILED',
        attemptCount: 1, failedAt: '2026-01-01T10:00:00.000Z', sentAt: null, failureReason: `zz-${u}`, items: [],
      }],
    }));
  });

  it('DimensionsPanel: catálogo', async () => {
    silenceAll();
    const held = hold(dimensionsService, 'listCatalog', unitArg);
    await byUnit((u) => <DimensionsPanel unitId={u} />, held, (u) => [{
      definition: {
        id: `d-${u}`, userId: 'o', unitId: u, code: 'CC', name: `zz-${u}`, status: 'ACTIVE', createdById: 'o',
        createdAt: '2026-06-01T00:00:00Z', updatedAt: '2026-06-01T00:00:00Z', deletedAt: null,
      },
      values: [],
    }]);
  });

  it('EntryApprovalsPanel: fila de aprovação', async () => {
    silenceAll();
    now(accountingService, 'listEntries', () => ({ entries: [], total: 0 }));
    const held = hold(entryApprovalsService, 'listPending', unitArg);
    await byUnit((u) => <EntryApprovalsPanel unitId={u} />, held,
      (u) => ({ entries: [entry(u, 'PendingApproval')], total: 1 }));
  });

  it('FixedAssetsPanel: classes', async () => {
    silenceAll();
    const held = hold(fixedAssetsService, 'listClasses', unitArg);
    const change = mountByUnit((u) => <FixedAssetsPanel unitId={u} onLedgerChange={noop} onNavigateToPeriods={noop} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Classes' }));
    await expectStaleDiscarded({ held, previous: 'A', current: 'B', change, payload: (u) => [klass(`zz-${u}`)] });
  });

  it('FixedAssetsPanel: plano de contas', async () => {
    silenceAll();
    now(fixedAssetsService, 'listClasses', () => [klass('Máquinas')]);
    const held = hold(accountingService, 'getAccounts', unitArg);
    const change = mountByUnit((u) => <FixedAssetsPanel unitId={u} onLedgerChange={noop} onNavigateToPeriods={noop} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Classes' }));
    await expectStaleDiscarded({
      held, previous: 'A', current: 'B', change, payload: (u) => ({ accounts: [account(`zz-${u}`)] }),
    });
  });

  it('FixedAssetsSection: bens', async () => {
    silenceAll();
    const held = hold(fixedAssetsService, 'listAssets', unitArg);
    await byUnit((u) => (
      <FixedAssetsSection unitId={u} classes={[]} accounts={[]} onLedgerChange={noop} onNavigateToPeriods={noop} onNavigateToContas={noop} />
    ), held, (u) => [asset(u)]);
  });

  it('LalurPanel: ajustes do exercício', async () => {
    silenceAll();
    const held = hold(lalurService, 'listEntries', unitArg);
    await byUnit((u) => <LalurPanel unitId={u} />, held, (u) => [lalurEntry({ histLancamento: `zz-${u}` })]);
  });

  it('LalurPanel: contas da Parte B', async () => {
    silenceAll();
    const held = hold(lalurService, 'listParteB', unitArg);
    await byUnit((u) => <LalurPanel unitId={u} />, held, (u) => [parteB({ descricao: `zz-${u}` })]);
  });

  it('LalurPanel: plano de contas', async () => {
    silenceAll();
    now(lalurService, 'listEntries', () => [lalurEntry({ accountId: 'a1' })]);
    const held = hold(accountingService, 'getAccounts', unitArg);
    await byUnit((u) => <LalurPanel unitId={u} />, held, (u) => ({ accounts: [account(`zz-${u}`)] }));
  });

  it('LalurPanel: contas padrão da Parte B', async () => {
    silenceAll();
    now(lalurService, 'listParteB', () => [parteB()]);
    const held = hold(lalurService, 'getParteBPadrao', unitArg);
    await byUnit((u) => <LalurPanel unitId={u} />, held,
      (u) => [{ codigo: '1000', descricao: `zz-${u}`, tributo: 'I' }]);
  });

  const movements = (u: string) => (
    <LalurParteBMovementsSection unitId={u} initialYear={2025} parteBAccounts={[]} readOnly={false} onForbidden={noop} onShowEntry={noop} />
  );

  it('LalurParteBMovementsSection: movimentos', async () => {
    silenceAll();
    const held = hold(lalurService, 'listMovements', unitArg);
    await byUnit(movements, held, (u) => [{
      id: `m-${u}`, unitId: u, parteBId: 'b1', year: 2025, quarter: 'T01', codTributo: 'I', valorCents: 1000,
      indicador: 'CR', contrapartidaId: null, historico: `zz-${u}`, indLanAnt: 'N', origem: 'user', createdAt: '',
      updatedAt: '', deletedAt: null,
    }]);
  });

  it('LalurParteBMovementsSection: saldos e divergências', async () => {
    silenceAll();
    const held = hold(lalurService, 'getParteBBalances', unitArg);
    await byUnit(movements, held, (u) => ({
      year: 2025,
      periods: ['T01', 'T02', 'T03', 'T04'].map((quarter) => ({ quarter, closed: false, accounts: [] })),
      divergences: [{ quarter: 'T02', codCtaB: `zz-${u}`, codTributo: 'I', field: 'sdFim', materialized: '200', recomputed: '250' }],
      warnings: [],
    }));
  });

  it('LedgerPanel: plano de contas', async () => {
    silenceAll();
    const held = hold(accountingService, 'getAccounts', unitArg);
    await byUnit((u) => <LedgerPanel unitId={u} />, held, (u) => ({ accounts: [account(`zz-${u}`)] }));
  });

  it('LedgerPanel: razão da conta escolhida', async () => {
    silenceAll();
    now(accountingService, 'getAccounts', () => ({
      accounts: [account('Caixa', { id: 'a1', code: '1.1.1' }), account('Banco', { id: 'a2', code: '1.1.2' })],
    }));
    const held = hold(accountingService, 'getAccountLedger', fieldAt(0, 'accountCode'));
    render(<LedgerPanel unitId="u1" />);
    await expectStaleDiscarded({
      held, previous: '1.1.1', current: '1.1.2',
      change: () => { fireEvent.change(screen.getByRole('combobox'), { target: { value: '1.1.2' } }); },
      payload: (code) => ({
        unitId: 'u1', account: { accountId: 'a1', code, name: 'n', nature: 'Asset' }, closingBalanceCents: 100,
        rows: [{
          postingId: `p-${code}`, entryId: 'e1', date: '2026-06-01', description: `zz-${code}`, status: 'Posted',
          debitCents: 100, creditCents: 0, runningBalanceCents: 100,
        }],
      }),
    });
  });

  it('PartnersSection: sócios', async () => {
    silenceAll();
    const held = hold(partnersService, 'list', unitArg);
    await byUnit((u) => <PartnersSection unitId={u} />, held, (u) => ({
      data: '2026-11-03', somaParticipacaoBp: 6000, aviso: null,
      socios: [{
        id: 'p1', nome: `zz-${u}`, taxId: '52998224725', tipoPessoa: 'PF', residenteBrasil: true, participacaoBp: 6000,
        entradaEm: '2020-01-01', saidaEm: null, outrasParticipacoes: [], updatedAt: '2026-01-01T00:00:00.000Z',
      }],
    }));
  });

  it('PeriodsPanel: períodos do exercício', async () => {
    silenceAll();
    const held = hold(accountingService, 'listPeriods', argAt(1));
    render(<PeriodsPanel unitId="u1" />);
    const thisYear = Number((screen.getByRole('combobox') as HTMLSelectElement).value);
    const previous = String(thisYear);
    const current = String(thisYear - 1);
    // o exercício anterior responde "aberto"; o escolhido, "fechado parcial" (botão Reabrir)
    await expectStaleDiscarded({
      held, previous, current,
      change: () => { fireEvent.change(screen.getByRole('combobox'), { target: { value: current } }); },
      payload: (year) => [{
        id: `p-${year}`, userId: 'o', unitId: 'u1', year: Number(year), month: 1,
        status: year === current ? 'SOFT_CLOSED' : 'OPEN', openedAt: null, closedAt: null,
        createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
      }],
      shows: (year) => () => screen.queryAllByRole('button', { name: year === current ? 'Reabrir' : 'Fechar parcial' }),
    });
  });

  it('ReconciliationPanel: extratos importados', async () => {
    silenceAll();
    now(accountingService, 'getAccounts', () => ({ accounts: [account('Banco')] }));
    const held = hold(accountingService, 'listBankStatements', unitArg);
    await byUnit((u) => <ReconciliationPanel unitId={u} onLedgerChange={noop} />, held,
      (u) => ({ statements: [statement(u)], total: 1 }));
  });

  it('ReconciliationPanel: fila pendente da conta escolhida', async () => {
    silenceAll();
    now(accountingService, 'getAccounts', () => ({
      accounts: [account('Banco um', { id: 'g1', code: '1.1.2' }), account('Banco dois', { id: 'g2', code: '1.1.3' })],
    }));
    const held = hold(accountingService, 'getPendingReport', fieldAt(0, 'glAccountId'));
    render(<ReconciliationPanel unitId="u1" onLedgerChange={noop} />);
    fireEvent.click(screen.getByText('Fila pendente'));
    const select = () => screen.getByLabelText('Conta bancária') as HTMLSelectElement;
    await waitFor(() => expect(select().value).toBe('g1'));
    await expectStaleDiscarded({
      held, previous: 'g1', current: 'g2',
      change: () => { fireEvent.change(select(), { target: { value: 'g2' } }); },
      payload: (gl) => ({
        account: { id: gl, code: '1.1.2', name: 'Banco' },
        unmatchedLines: [{ id: `l-${gl}`, date: '2025-03-10', amountCents: -100, description: `zz-${gl}`, externalRef: null, status: 'UNMATCHED' }],
        unmatchedPostings: [],
        totals: { lineCount: 1, lineTotalCents: -100, postingCount: 0 },
      }),
    });
  });

  it('ReconciliationMatchModal: sugestões da linha escolhida', async () => {
    silenceAll();
    const held = hold(accountingService, 'getLineSuggestions', argAt(0));
    const modal = (lineId: string) => (
      <ReconciliationMatchModal
        isOpen
        onClose={noop}
        onMatched={noop}
        unitId="u1"
        line={{ id: lineId, date: '2025-03-10', amountCents: -100, description: 'PIX', externalRef: null } as unknown as React.ComponentProps<typeof ReconciliationMatchModal>['line']}
      />
    );
    const lines = new Map([['l1', modal('l1')], ['l2', modal('l2')]]);
    const view = render(lines.get('l1')!);
    await expectStaleDiscarded({
      held, previous: 'l1', current: 'l2',
      change: () => { view.rerender(lines.get('l2')!); },
      payload: (lineId) => [{
        deltaDays: 0,
        posting: {
          id: `p-${lineId}`, entryId: 'e1', accountId: 'a1', debitCents: 0, creditCents: 100,
          entry: { id: 'e1', date: '2025-03-10', description: `zz-${lineId}` },
        },
      }],
    });
  });

  it('ReviewPanel: revisões do recorte', async () => {
    silenceAll();
    const held = hold(accountingReviewService, 'list', fieldAt(1, 'status'));
    render(<ReviewPanel unitId="u1" onNavigateTab={noop} />);
    await expectStaleDiscarded({
      held, previous: '', current: 'SIGNED_OFF',
      change: () => { fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'SIGNED_OFF' } }); },
      payload: (status) => [{
        id: `r-${status}`, unitId: 'u1', year: 2025, ecdJobId: 'jobecd000001', ecfJobId: null, status: 'SIGNED_OFF',
        reviewerUserId: 'o', reviewerName: `zz-${status || 'todos'}`, reviewerCrc: 'SP', statement: null, closeReason: null,
        openedAt: '2025-06-01T12:00:00.000Z', updatedAt: '', closedAt: null,
      }],
      shows: (status) => marker(status || 'todos'),
    });
  });

  it('AccountantAssignmentSection: atribuições', async () => {
    silenceAll();
    now(accountingContactsService, 'listContacts', () => []);
    const held = hold(accountantAssignmentsService, 'listByScope', unitArg);
    await byUnit((u) => <AccountantAssignmentSection unitId={u} />, held,
      (u) => [assignment({ status: 'ENDED', crcNumber: `zz-${u}` })]);
  });

  it('AccountantAssignmentSection: contatos', async () => {
    silenceAll();
    now(accountantAssignmentsService, 'listByScope', () => [assignment()]);
    const held = hold(accountingContactsService, 'listContacts', unitArg);
    await byUnit((u) => <AccountantAssignmentSection unitId={u} />, held, (u) => [contact(`zz-${u}`)]);
  });

  it('AccountantAssignmentSection: contatos da unidade anterior chegando enquanto a nova ainda carrega', async () => {
    silenceAll();
    const rows = hold(accountantAssignmentsService, 'listByScope', unitArg);
    const contacts = hold(accountingContactsService, 'listContacts', unitArg);
    const change = mountByUnit((u) => <AccountantAssignmentSection unitId={u} />);
    await rows.asked('A');
    await rows.answer('A', [assignment()]);
    await contacts.asked('A');
    change();
    await rows.asked('B');
    await contacts.answer('A', [contact('zz-A')]);
    expect(marker('A')(), 'a resposta velha apareceu na tela').toHaveLength(0);
  });

  it('PolicyVersionsPanel: versões do recorte', async () => {
    silenceAll();
    const held = hold(policyVersionsService, 'list', fieldAt(0, 'status'));
    render(<PolicyVersionsPanel unitId="u1" />);
    const statusSelect = () => screen.getAllByRole('combobox')[1] as HTMLSelectElement;
    const version = (status: string) => (status === 'PROPOSED' ? 7 : 3);
    await expectStaleDiscarded({
      held, previous: '', current: 'PROPOSED',
      change: () => { fireEvent.change(statusSelect(), { target: { value: 'PROPOSED' } }); },
      payload: (status) => [{
        id: `pv-${version(status)}`, unitId: 'u1', target: 'FISCAL_PROFILE', version: version(status), status: 'PROPOSED',
        payload: {}, appliedSnapshot: null, proposedById: 'o', decidedById: null, assignmentId: 'as', decisionReason: null,
        decidedAt: null, createdAt: '2026-10-08T12:00:00.000Z',
      }],
      shows: (status) => () => screen.queryAllByText(`v${version(status)}`),
    });
  });
});
