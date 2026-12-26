import { PayableService } from '../PayableService';
import { ForbiddenError, MaxCentsExceededError, NotFoundError, ValidationError } from '../../../../lib/errors';
import { resolveAccountingScopeInternal } from '../../../platform/public/resolveAccountingScopeInternal';
import { ESTOQUES_CODE, FORNECEDORES_A_PAGAR_CODE } from '../../fixtures/ChartOfAccountsFixture';
import { INVENTORY_INBOUND_SOURCE_TYPE } from '../../models/Inventory.model';
import { AP_PAYABLE_SOURCE_TYPE, AP_PAYMENT_SOURCE_TYPE } from '../../models/Payable.model';
import { CreatePayableSchema } from '../../dtos/PayableDto';
import { COUNTERPARTY_NAME_MAX_LENGTH } from '../../models/Counterparty.model';
import { Prisma } from 'generated/prisma';
import type { Account, Payable, PayablePayment } from 'generated/prisma';
import type { PostEntryInput } from '../../dtos/PostingDto';

const scope = resolveAccountingScopeInternal({ userId: 'owner-1' }, 'unit-1');

function expenseAcc(over: Partial<Account> = {}): Account {
  return {
    id: 'exp-1', userId: 'owner-1', unitId: 'unit-1', code: '4.1', name: 'Despesas',
    nature: 'Expense', acceptsEntries: true, createdAt: new Date(), updatedAt: new Date(),
    deletedAt: null, ...over,
  } as Account;
}

function payableRow(over: Partial<Payable> = {}): Payable {
  return {
    id: 'pay-1', userId: 'owner-1', unitId: 'unit-1', supplierName: 'ACME', supplierRef: null,
    counterpartyId: null, documentNumber: 'NF-100', description: 'Serviço', issueDate: new Date('2026-06-10'),
    dueDate: new Date('2026-07-10'), amountCents: 50000, expenseAccountId: 'exp-1',
    paidCents: 0, // BE-INCR-PARTIAL-SETTLEMENT: cache Σ payments ACTIVE
    inventoryProductRef: null, inventoryQty: null,
    status: 'OPEN', createdById: 'owner-1', cancelledById: null, cancelReason: null,
    createdAt: new Date(), updatedAt: new Date(), deletedAt: null, ...over,
  } as Payable;
}

function paymentRow(over: Partial<PayablePayment> = {}): PayablePayment {
  return {
    id: 'paym-1', userId: 'owner-1', unitId: 'unit-1', payableId: 'pay-1', amountCents: 50000,
    method: 'Pix', paidAt: new Date('2026-07-05'), paidByUserId: 'owner-1', status: 'ACTIVE',
    entryId: null, createdAt: new Date(), updatedAt: new Date(), ...over,
  } as PayablePayment;
}

interface Opts {
  canManage?: boolean;
  canRead?: boolean;
  claimResults?: number[]; // successive claimForPayment return values
  markResults?: number[]; // successive finalizeIfPaying (PAYING→PAID|PARTIALLY_PAID CAS) return values
  releaseResults?: number[]; // successive releaseSettlement return values (0 = in flight / breach)
  findEntryBySource?: (type: string, id: string) => unknown;
  expenseAccount?: Account | null;
  counterparty?: { id: string; userId: string; unitId: string; type: string } | null;
  counterpartyByName?: { id: string; userId: string; unitId: string; type: string } | null;
  canManageCounterparty?: boolean;
  ratesByNcm?: { id: string; ncm: string | null; annualRateBp: number; hiddenAt: Date | null; origem?: 'PLATAFORMA' | 'ESCOPO' }[];
}

function build(opts: Opts = {}) {
  let entrySeq = 0;
  const postEntry = jest.fn(async (_s: unknown, input: PostEntryInput) => ({ id: `entry-${++entrySeq}`, ...input }));
  const reverseEntry = jest.fn(async (_s: unknown, input: { lancamentoId: string }) => ({
    reversal: { id: `rev-${input.lancamentoId}` },
    original: { id: input.lancamentoId },
  }));
  // A data do lançamento vale a do título (10/06) quando o caso não diz outra.
  const findEntryBySource = jest.fn(async (_s: unknown, type: string, id: string) => {
    const entry = opts.findEntryBySource?.(type, id);
    return entry ? { date: new Date('2026-06-10'), ...entry } : null;
  });

  const claimResults = [...(opts.claimResults ?? [1])];
  const claimForPayment = jest.fn(async () => (claimResults.length ? claimResults.shift()! : 1));
  const markResults = [...(opts.markResults ?? [])];
  const finalizeIfPaying = jest.fn(async () => (markResults.length ? markResults.shift()! : 1));
  const releaseResults = [...(opts.releaseResults ?? [])];
  const releaseSettlement = jest.fn(async () => (releaseResults.length ? releaseResults.shift()! : 1));

  const createdPayments: PayablePayment[] = [];
  // CANCELLING PR-0: o CAS de intenção grava o estado que a tx de conclusão relê (`findById` passa a devolver CANCELLING com a data/motivo gravados).
  let cancelling: { cancelReversalDate: string; cancelReason: string | null } | null = null;
  const payableRepo = {
    create: jest.fn(async (data: Record<string, unknown>) => payableRow({ id: 'pay-new', ...data } as Partial<Payable>)),
    findById: jest.fn(async () => payableRow(cancelling ? ({ status: 'CANCELLING', ...cancelling } as Partial<Payable>) : {})),
    findActivePayments: jest.fn(async () => [] as PayablePayment[]),
    casStartCancelling: jest.fn(async (_s: unknown, _id: string, data: { cancelReversalDate: string; cancelReason: string | null }) => {
      cancelling = { cancelReversalDate: data.cancelReversalDate, cancelReason: data.cancelReason };
      return 1;
    }),
    casCompleteCancelling: jest.fn(async (_s: unknown, _id: string, _data: { deletedAt: Date; documentNumber: string | null }) => 1),
    findByIdWithPayments: jest.fn(async () => ({ ...payableRow(), payments: [] })),
    findManyByUnit: jest.fn(async () => ({ payables: [], total: 0 })),
    findAllActive: jest.fn(async () => [] as Payable[]),
    claimForPayment,
    finalizeIfPaying,
    releaseSettlement,
    releaseClaim: jest.fn(async () => 1),
    resolveRevertedClaim: jest.fn(async () => 1),
    updatePayable: jest.fn(async (_s, id: string, data: Record<string, unknown>) => payableRow({ id, ...data } as Partial<Payable>)),
    createPayment: jest.fn(async (data: Record<string, unknown>) => {
      const p = paymentRow({ id: `paym-${createdPayments.length + 1}`, ...data } as Partial<PayablePayment>);
      createdPayments.push(p);
      return p;
    }),
    findPaymentById: jest.fn(async () => paymentRow()),
    cancelPaymentIfActive: jest.fn(async () => 1), // review #307 F8: authoritative ACTIVE→CANCELLED flip
    findActivePayment: jest.fn(async () => null),
    findAllActivePayments: jest.fn(async () => [] as PayablePayment[]),
    updatePayment: jest.fn(async (_s, id: string, data: Record<string, unknown>) => paymentRow({ id, ...data } as Partial<PayablePayment>)),
    runTransaction: jest.fn(async (fn: (tx: unknown) => Promise<unknown>) => fn({})),
  };
  const accountRepo = {
    findById: jest.fn(async () => (opts.expenseAccount === undefined ? expenseAcc() : opts.expenseAccount)),
  };
  const auditService = { append: jest.fn(async () => undefined) };
  const policy = {
    canManagePayable: () => opts.canManage ?? true,
    canReadPayable: () => opts.canRead ?? true,
    // A cunhagem implícita ESCREVE no catálogo — logo passa pela policy do catálogo, não pela do AP.
    canManageCounterparty: () => opts.canManageCounterparty ?? true,
  };
  // Default: a SUPPLIER counterparty in THIS scope. `null` simulates a cross-scope/absent id (findById
  // returns null because it carries the scope where-clause — SEC-A1-1).
  const defaultCp = { id: 'cp-sup', userId: 'owner-1', unitId: 'unit-1', type: 'SUPPLIER' };
  const counterpartyRepo = {
    findById: jest.fn(async () => (opts.counterparty === undefined ? defaultCp : opts.counterparty)),
    // SEC-A1-5 find-or-create: `byName` undefined = catalog miss (⇒ mint); a row = hit (⇒ reuse).
    findByName: jest.fn(async () => opts.counterpartyByName ?? null),
    create: jest.fn(async (data: Record<string, unknown>) => ({ id: 'cp-minted', ref: null, ...data })),
  };

  // INCR-INVENTORY D3(b): the AP→estoque bridge (Body 3). Mocked here — the real subledger idempotency
  // lives in InventoryService's own suite; here we assert PayableService DRIVES it with the right args.
  const inventoryService = {
    receiveStock: jest.fn(async () => ({ valueCents: 0 })),
    reverseStockForReceipt: jest.fn(async () => ({ totalReversedCents: 0 })),
    canReverseStockForReceipt: jest.fn(async () => true),
  };

  // LAC-E F-E2: existence gate for inventoryProductRef — defaults to "exists" so the purchase paths
  // exercise the downstream behavior; the gate's own tests override it.
  const productRefLookup = { productExists: jest.fn(async () => true) };

  // F-D2=(b): espelho físico da compra (best-effort, idempotente no port).
  const physicalStockSync = {
    recordPurchaseInbound: jest.fn(async () => 'created' as const),
    reversePurchaseInbound: jest.fn(async () => 'reversed' as const),
  };

  // BE-INCR-FIXED-ASSETS PR-5 (F-FA12 → a): catálogo de classes — `findById` devolve uma classe com
  // `costAccountId`/`code` fixos por padrão; testes que precisam de MAIS de uma classe sobrescrevem.
  const fixedAssetClassRepo = {
    findById: jest.fn(async (_s: unknown, id: string) => ({
      id, userId: 'owner-1', unitId: 'unit-1', code: 'MAQ', name: 'Máquinas', depreciable: true,
      costAccountId: 'acc-maq', accumulatedDepreciationAccountId: 'acc-maq-dep',
      createdAt: new Date(), updatedAt: new Date(), deletedAt: null,
    })),
  };

  // Review #366 (achado 1): catálogo de taxas VIVAS para `resolveRateForNcm` — a validação por
  // NCM roda ANTES do tx1 (`resolveFixedAssetLines`), nunca só no rascunho. Default: 1 linha que
  // casa com o NCM `8452.10` dos fixtures deste arquivo; testes de ambiguidade/ausência sobrescrevem.
  // BE-INCR-LEGAL-PARAMS PR-3: o catálogo é Anexo de PLATAFORMA (default) + CUSTOM do escopo (`origem`).
  const depreciationRateRepo = {
    catalogo: jest.fn(async () =>
      (opts.ratesByNcm ?? [{ id: 'rate-ncm-8452', ncm: '8452', annualRateBp: 1000, hiddenAt: null }]).map((r) => ({ origem: 'PLATAFORMA', ...r })),
    ),
  };

  // BE-INCR-FIXED-ASSETS PR-5 (item 22/28): dep de leitura do rawJson da recognition (redrive) e o
  // criador de rascunho (setter-injected — quebra o ciclo com FixedAssetService, ver
  // IFixedAssetDraftCreator.ts). Default: sem sources (o teste de redrive sobrescreve).
  const sourceProvenanceRepo = { findSourcesByEntry: jest.fn(async () => []) };
  const fixedAssetDraftCreator = { createDraftFromPayable: jest.fn(async () => ({ created: 1 })) };

  const service = new PayableService(
    payableRepo as never,
    accountRepo as never,
    { postEntry, reverseEntry, findEntryBySource, assertPeriodOpenFor: jest.fn(async () => undefined) } as never,
    auditService as never,
    policy as never,
    counterpartyRepo as never,
    inventoryService as never,
    productRefLookup as never,
    physicalStockSync as never,
    fixedAssetClassRepo as never,
    depreciationRateRepo as never,
    sourceProvenanceRepo as never,
  );
  service.setFixedAssetDraftCreator(fixedAssetDraftCreator as never);
  return {
    service, payableRepo, accountRepo, auditService, postEntry, reverseEntry, findEntryBySource, counterpartyRepo,
    inventoryService, productRefLookup, physicalStockSync, fixedAssetClassRepo, depreciationRateRepo, sourceProvenanceRepo, fixedAssetDraftCreator,
  };
}

/** A PayableService constructed WITHOUT the optional inventory dep (pre-Fase-B wiring state). */
function buildWithoutInventory() {
  const postEntry = jest.fn(async () => ({ id: 'entry-1' }));
  const payableRepo = {
    create: jest.fn(async (data: Record<string, unknown>) => payableRow({ id: 'pay-new', ...data } as Partial<Payable>)),
    runTransaction: jest.fn(async (fn: (tx: unknown) => Promise<unknown>) => fn({})),
  };
  const accountRepo = { findById: jest.fn(async () => expenseAcc()) };
  const auditService = { append: jest.fn(async () => undefined) };
  const policy = { canManagePayable: () => true, canReadPayable: () => true, canManageCounterparty: () => true };
  const counterpartyRepo = {
    findById: jest.fn(async () => null),
    findByName: jest.fn(async () => null),
    create: jest.fn(async (data: Record<string, unknown>) => ({ id: 'cp-minted', ref: null, ...data })),
  };
  const service = new PayableService(
    payableRepo as never,
    accountRepo as never,
    { postEntry } as never,
    auditService as never,
    policy as never,
    counterpartyRepo as never,
    // no inventoryService — the pre-wiring state
  );
  return { service, payableRepo, postEntry };
}

const createDto = {
  unitId: 'unit-1', supplierName: 'ACME', documentNumber: 'NF-100', description: 'Serviço',
  issueDate: '2026-06-10', dueDate: '2026-07-10', amountCents: 50000, expenseAccountId: 'exp-1',
};
const payDto = { unitId: 'unit-1', method: 'Pix', paidAt: '2026-07-05', amountCents: 50000 };

describe('PayableService.createPayable — recognition (D2)', () => {
  it('books D expenseAccount / C 2.1.2 keyed sourceType=ap.payable, sourceId=payableId', async () => {
    const { service, postEntry } = build();
    await service.createPayable(scope, createDto as never);

    expect(postEntry).toHaveBeenCalledTimes(1);
    const input = (postEntry.mock.calls[0] as unknown[])[1] as PostEntryInput;
    expect(input.sourceType).toBe(AP_PAYABLE_SOURCE_TYPE);
    expect(input.sourceId).toBe('pay-new'); // payableId, never a fabricated key
    expect(input.date).toBe('2026-06-10'); // competência = issueDate
    expect(input.lines).toContainEqual({ accountCode: '4.1', debitCents: 50000, creditCents: 0 });
    expect(input.lines).toContainEqual({ accountCode: FORNECEDORES_A_PAGAR_CODE, debitCents: 0, creditCents: 50000 });
    // Provenance seam (D6/F4): the nota flows into sourceDocument.
    expect(input.sourceDocument?.externalRef).toBe('NF-100');
    expect(input.sourceDocument?.documentDate).toBe('2026-06-10');
  });

  it('rejects a non-Expense contrapartida (gate D4)', async () => {
    const { service } = build({ expenseAccount: expenseAcc({ nature: 'Asset' }) });
    await expect(service.createPayable(scope, createDto as never)).rejects.toBeInstanceOf(ValidationError);
  });

  it('rejects a synthetic (non-leaf) expense account', async () => {
    const { service } = build({ expenseAccount: expenseAcc({ acceptsEntries: false }) });
    await expect(service.createPayable(scope, createDto as never)).rejects.toBeInstanceOf(ValidationError);
  });

  it('compensates the row (soft-delete + rename) when the recognition posting fails', async () => {
    const { service, postEntry, payableRepo } = build();
    postEntry.mockRejectedValueOnce(new Error('period closed'));
    await expect(service.createPayable(scope, createDto as never)).rejects.toThrow('period closed');
    // Compensation soft-deletes AND frees the business key via rename-on-delete.
    const comp = payableRepo.updatePayable.mock.calls.at(-1)![2] as Record<string, unknown>;
    expect(comp.status).toBe('CANCELLED');
    expect(comp.deletedAt).toBeInstanceOf(Date);
    expect(comp.documentNumber).toBe('deleted:pay-new:NF-100');
  });

  it('forbids without canManagePayable', async () => {
    const { service } = build({ canManage: false });
    await expect(service.createPayable(scope, createDto as never)).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe('PayableService.createPayable — counterparty link (INCR-COUNTERPARTY / SEC-A1-1)', () => {
  const dtoWithCp = { ...createDto, counterpartyId: 'cp-sup' };

  it('resolves counterpartyId RE-SCOPED and persists it on the row', async () => {
    const { service, payableRepo, counterpartyRepo } = build();
    await service.createPayable(scope, dtoWithCp as never);
    // findById is the SCOPED resolver — proves the id was checked against this tenant, not trusted.
    // It now carries the tx too (SEC-A1-5 moved the resolution inside tx1).
    expect(counterpartyRepo.findById).toHaveBeenCalledWith(scope, 'cp-sup', expect.anything());
    const created = payableRepo.create.mock.calls[0]![0] as Record<string, unknown>;
    expect(created.counterpartyId).toBe('cp-sup');
    expect(created.supplierName).toBe('ACME'); // snapshot preserved alongside the FK
  });

  it('rejects a counterpartyId of ANOTHER scope (findById → null ⇒ ValidationError, IDOR #1)', async () => {
    const { service, payableRepo } = build({ counterparty: null });
    await expect(service.createPayable(scope, dtoWithCp as never)).rejects.toBeInstanceOf(ValidationError);
    expect(payableRepo.create).not.toHaveBeenCalled();
  });

  it('rejects linking a payable to a CUSTOMER counterparty', async () => {
    const { service } = build({ counterparty: { id: 'cp-cus', userId: 'owner-1', unitId: 'unit-1', type: 'CUSTOMER' } });
    await expect(service.createPayable(scope, dtoWithCp as never)).rejects.toBeInstanceOf(ValidationError);
  });

  // ── SEC-A1-5 / F-NN1(a): the FK is NOT NULL, so "no counterpartyId" resolves from the name ──────

  it('mints the SUPPLIER identity from supplierName when no counterpartyId is supplied (comp. 1)', async () => {
    const { service, payableRepo, counterpartyRepo } = build();
    await service.createPayable(scope, createDto as never);

    expect(counterpartyRepo.findById).not.toHaveBeenCalled(); // no id in the body ⇒ name path
    expect(counterpartyRepo.findByName).toHaveBeenCalledWith(scope, 'SUPPLIER', 'ACME', expect.anything());
    const minted = counterpartyRepo.create.mock.calls[0]![0] as Record<string, unknown>;
    expect(minted).toMatchObject({ type: 'SUPPLIER', name: 'ACME', ref: null, userId: 'owner-1', unitId: 'unit-1' });
    const created = payableRepo.create.mock.calls[0]![0] as Record<string, unknown>;
    expect(created.counterpartyId).toBe('cp-minted'); // NEVER null — that is the whole increment
    expect(created.supplierName).toBe('ACME'); // snapshot preserved alongside the FK
  });

  it('reuses the existing SUPPLIER of the same name instead of minting a duplicate (comp. 3)', async () => {
    const existing = { id: 'cp-existing', userId: 'owner-1', unitId: 'unit-1', type: 'SUPPLIER' };
    const { service, payableRepo, counterpartyRepo } = build({ counterpartyByName: existing });
    await service.createPayable(scope, createDto as never);

    expect(counterpartyRepo.create).not.toHaveBeenCalled();
    const created = payableRepo.create.mock.calls[0]![0] as Record<string, unknown>;
    expect(created.counterpartyId).toBe('cp-existing');
  });

  it('emits counterparty.created for the implicit mint, in the SAME tx (T8 + comp. 7)', async () => {
    const { service, payableRepo, counterpartyRepo, auditService } = build();
    await service.createPayable(scope, createDto as never);

    // The catalog mint and the payable row share ONE tx handle — a rolled-back payable can never
    // leave an orphan supplier behind (ACC-012).
    const mintTx = (counterpartyRepo.create.mock.calls as unknown as unknown[][])[0]![1];
    const rowTx = (payableRepo.create.mock.calls as unknown as unknown[][])[0]![1];
    expect(mintTx).toBe(rowTx);

    const mintAudit = (auditService.append.mock.calls as unknown as unknown[][]).find(
      (c) => (c[2] as { eventType: string }).eventType === 'counterparty.created',
    );
    expect(mintAudit).toBeDefined();
    expect(mintAudit![0]).toBe(rowTx); // append(tx, scope, event) — same tx as the row (T8)
    expect((mintAudit![2] as { payload: Record<string, unknown> }).payload).toMatchObject({
      counterpartyId: 'cp-minted',
      type: 'SUPPLIER',
    });
  });

  // ── Achado C do review independente: a cunhagem implícita é uma ESCRITA no catálogo, e estava
  // escapando das duas guardas do catálogo — o limite de tamanho do próprio DTO dele
  // (CounterpartyDto: name .max(200)) e a policy canManageCounterparty. `supplierName` não tem `.max`
  // (PayableDto.ts:48), então um nome de 201 caracteres nascia como identidade de catálogo inválida.

  const nomeLongo = 'X'.repeat(COUNTERPARTY_NAME_MAX_LENGTH + 1);

  it('recusa cunhar contraparte com nome acima do limite do catálogo (achado C)', async () => {
    const { service, payableRepo, counterpartyRepo } = build();

    await expect(
      service.createPayable(scope, { ...createDto, supplierName: nomeLongo } as never),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(counterpartyRepo.create).not.toHaveBeenCalled();
    expect(payableRepo.create).not.toHaveBeenCalled(); // nada de linha órfã de identidade inválida
  });

  it('CONTROLE: nome longo com counterpartyId EXPLÍCITO passa — não há cunhagem para barrar', async () => {
    const { service, payableRepo } = build();

    await service.createPayable(scope, {
      ...createDto,
      supplierName: nomeLongo,
      counterpartyId: 'cp-sup',
    } as never);

    const created = payableRepo.create.mock.calls[0]![0] as Record<string, unknown>;
    expect(created.supplierName).toBe(nomeLongo); // o snapshot do subrazão segue sem limite próprio
    expect(created.counterpartyId).toBe('cp-sup');
  });

  it('exige canManageCounterparty para cunhar — não basta canManagePayable (achado C)', async () => {
    const { service, counterpartyRepo, payableRepo } = build({ canManageCounterparty: false });

    await expect(service.createPayable(scope, createDto as never)).rejects.toBeInstanceOf(ForbiddenError);
    expect(counterpartyRepo.create).not.toHaveBeenCalled();
    expect(payableRepo.create).not.toHaveBeenCalled();
  });

  it('CONTROLE: sem canManageCounterparty mas com id explícito, o payable passa (a guarda é da ESCRITA)', async () => {
    const { service, payableRepo } = build({ canManageCounterparty: false });

    await service.createPayable(scope, dtoWithCp as never);

    const created = payableRepo.create.mock.calls[0]![0] as Record<string, unknown>;
    expect(created.counterpartyId).toBe('cp-sup');
  });

  it('adopts the racer counterparty on P2002 instead of failing the payable (comp. 8)', async () => {
    const { service, payableRepo, counterpartyRepo } = build();
    // The catalog was empty at findByName time; a concurrent create won the unique key in between.
    counterpartyRepo.create.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('unique', { code: 'P2002', clientVersion: 'x' }),
    );
    counterpartyRepo.findByName
      .mockResolvedValueOnce(null) // first look: miss ⇒ we try to mint
      .mockResolvedValueOnce({ id: 'cp-racer', userId: 'owner-1', unitId: 'unit-1', type: 'SUPPLIER' });

    await service.createPayable(scope, createDto as never);

    const created = payableRepo.create.mock.calls[0]![0] as Record<string, unknown>;
    expect(created.counterpartyId).toBe('cp-racer'); // the loser adopts the winner, no P2002 surfaced
  });
});

describe('PayableService.registerPayment — settlement (D2/D3/D4)', () => {
  it('books D 2.1.2 / C method-account keyed sourceType=ap.payment, sourceId=paymentId (NOT payableId)', async () => {
    const { service, postEntry } = build();
    await service.registerPayment(scope, 'pay-1', payDto as never);

    const input = (postEntry.mock.calls[0] as unknown[])[1] as PostEntryInput;
    expect(input.sourceType).toBe(AP_PAYMENT_SOURCE_TYPE);
    expect(input.sourceId).toBe('paym-1'); // paymentId — the whole point of D3
    expect(input.sourceId).not.toBe('pay-1');
    expect(input.date).toBe('2026-07-05'); // data efetiva do débito
    expect(input.lines).toContainEqual({ accountCode: FORNECEDORES_A_PAGAR_CODE, debitCents: 50000, creditCents: 0 });
    expect(input.lines).toContainEqual({ accountCode: '1.1.1.01', debitCents: 0, creditCents: 50000 }); // Pix → Banco
  });

  it('Cash credits Caixa 1.1.3; unknown method REJECTS (closed map, D2)', async () => {
    const cash = build();
    await cash.service.registerPayment(scope, 'pay-1', { ...payDto, method: 'Cash' } as never);
    const input = (cash.postEntry.mock.calls[0] as unknown[])[1] as PostEntryInput;
    expect(input.lines).toContainEqual({ accountCode: '1.1.1.02', debitCents: 0, creditCents: 50000 });

    const bad = build();
    await expect(
      bad.service.registerPayment(scope, 'pay-1', { ...payDto, method: 'Crypto' } as never),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(bad.postEntry).not.toHaveBeenCalled(); // rejected before any ledger write
  });

  it('TOCTOU: two parallel payments → exactly one succeeds (claimForPayment CAS)', async () => {
    const { service, postEntry, payableRepo } = build({ claimResults: [1, 0] });
    const results = await Promise.allSettled([
      service.registerPayment(scope, 'pay-1', payDto as never),
      service.registerPayment(scope, 'pay-1', payDto as never),
    ]);
    const ok = results.filter((r) => r.status === 'fulfilled');
    const failed = results.filter((r) => r.status === 'rejected');
    expect(ok).toHaveLength(1);
    expect(failed).toHaveLength(1);
    expect((failed[0] as PromiseRejectedResult).reason).toBeInstanceOf(ValidationError);
    // Exactly one settlement posted, one payment row created.
    expect(postEntry).toHaveBeenCalledTimes(1);
    expect(payableRepo.createPayment).toHaveBeenCalledTimes(1);
  });

  // ── BE-INCR-PARTIAL-SETTLEMENT (ADR-INCR-PARTIAL-SETTLEMENT F-PS1 c / F-PS2 a; BRIEF itens 5, 6, 8) ──

  it('accepts a PARTIAL payment (60%): sum-CAS gets (amountCents, novo) and the audit carries the balance after', async () => {
    const { service, payableRepo, auditService, postEntry } = build();
    payableRepo.findById.mockResolvedValueOnce(payableRow({ status: 'PARTIALLY_PAID', paidCents: BigInt(30000) })); // re-read inside the finalize tx (review #307 F3)
    await service.registerPayment(scope, 'pay-1', { ...payDto, amountCents: 30000 } as never);

    // Item 5: the CAS is the arithmetic one — amountCents read BEFORE the call enters as a literal.
    expect(payableRepo.claimForPayment).toHaveBeenCalledWith(scope, 'pay-1', 50000, 30000);
    // Item 8: the settlement is booked for the partial amount, not the balance.
    const input = (postEntry.mock.calls[0] as unknown[])[1] as PostEntryInput;
    expect(input.lines).toContainEqual({ accountCode: FORNECEDORES_A_PAGAR_CODE, debitCents: 30000, creditCents: 0 });
    // Finalize resolves PAYING → PAID|PARTIALLY_PAID by balance (repo decides), audit carries the balance.
    expect(payableRepo.finalizeIfPaying).toHaveBeenCalledWith(expect.anything(), 'pay-1', 50000, expect.anything());
    const evt = (auditService.append.mock.calls as unknown as Array<[unknown, unknown, { eventType: string; payload: Record<string, string> }]>)
      .find((c) => c[2].eventType === 'payable.settlement_registered')!;
    expect(evt[2].payload).toMatchObject({ amountCents: '30000', paidCentsAfter: '30000', remainingCents: '20000' });
  });

  it('rejects a payment ABOVE the remaining balance (110% of what is left) before any CAS or ledger write', async () => {
    const { service, payableRepo, postEntry } = build();
    payableRepo.findByIdWithPayments.mockResolvedValueOnce({ ...payableRow({ status: 'PARTIALLY_PAID', paidCents: BigInt(30000) }), payments: [] });
    await expect(
      service.registerPayment(scope, 'pay-1', { ...payDto, amountCents: 22000 } as never), // remaining = 20000
    ).rejects.toBeInstanceOf(ValidationError);
    expect(payableRepo.claimForPayment).not.toHaveBeenCalled();
    expect(postEntry).not.toHaveBeenCalled();
  });

  it('accepts a SECOND payment on a PARTIALLY_PAID payable (guard pré-CAS, ADR F-PS2 site 2 — item 6)', async () => {
    const { service, payableRepo, auditService } = build();
    payableRepo.findByIdWithPayments.mockResolvedValueOnce({ ...payableRow({ status: 'PARTIALLY_PAID', paidCents: BigInt(30000) }), payments: [] });
    payableRepo.findById.mockResolvedValueOnce(payableRow({ status: 'PAID', paidCents: BigInt(50000) })); // re-read inside the finalize tx
    await service.registerPayment(scope, 'pay-1', { ...payDto, amountCents: 20000 } as never);
    expect(payableRepo.claimForPayment).toHaveBeenCalledWith(scope, 'pay-1', 50000, 20000);
    const evt = (auditService.append.mock.calls as unknown as Array<[unknown, unknown, { eventType: string; payload: Record<string, string> }]>)
      .find((c) => c[2].eventType === 'payable.settlement_registered')!;
    expect(evt[2].payload).toMatchObject({ paidCentsAfter: '50000', remainingCents: '0' });
  });

  it('the sum-CAS losing (count 0) rejects with ValidationError — "overshoot" and "lost the race" collapse into one', async () => {
    const { service, postEntry } = build({ claimResults: [0] });
    await expect(service.registerPayment(scope, 'pay-1', { ...payDto, amountCents: 10000 } as never)).rejects.toBeInstanceOf(ValidationError);
    expect(postEntry).not.toHaveBeenCalled();
  });

  it('reverting a claimed-but-unposted PARTIAL attempt gives the cents back and recomputes the status from the row RE-READ in the tx (review #307 F2)', async () => {
    const { service, payableRepo, postEntry } = build();
    payableRepo.findByIdWithPayments.mockResolvedValueOnce({ ...payableRow({ status: 'PARTIALLY_PAID', paidCents: BigInt(30000) }), payments: [] });
    payableRepo.findById.mockResolvedValueOnce(payableRow({ status: 'PAYING', paidCents: BigInt(30000) })); // after the decrement
    postEntry.mockRejectedValueOnce(new Error('period closed'));
    await expect(service.registerPayment(scope, 'pay-1', { ...payDto, amountCents: 10000 } as never)).rejects.toThrow('period closed');
    expect(payableRepo.releaseClaim).toHaveBeenCalledWith(scope, 'pay-1', 10000, expect.anything());
    expect(payableRepo.resolveRevertedClaim).toHaveBeenLastCalledWith(scope, 'pay-1', 'PARTIALLY_PAID', expect.anything());
  });

  it('SM F-01.2 / INV F-11.2: o revertClaim não devolve centavos nem grava status por escrita incondicional (só CAS sobre PAYING)', async () => {
    const { service, payableRepo, postEntry } = build();
    payableRepo.findByIdWithPayments.mockResolvedValueOnce({ ...payableRow({ status: 'PARTIALLY_PAID', paidCents: BigInt(30000) }), payments: [] });
    payableRepo.findById.mockResolvedValueOnce(payableRow({ status: 'PAYING', paidCents: BigInt(30000) }));
    postEntry.mockRejectedValueOnce(new Error('period closed'));
    await expect(service.registerPayment(scope, 'pay-1', { ...payDto, amountCents: 10000 } as never)).rejects.toThrow('period closed');
    const unconditional = payableRepo.updatePayable.mock.calls
      .map((c) => c[2] as Record<string, unknown>)
      .filter((w) => 'paidCents' in w || 'status' in w);
    expect(unconditional).toEqual([]);
  });

  it('rejects paying a non-OPEN payable', async () => {
    const { service, payableRepo } = build();
    payableRepo.findByIdWithPayments.mockResolvedValueOnce({ ...payableRow({ status: 'PAID' }), payments: [] });
    await expect(service.registerPayment(scope, 'pay-1', payDto as never)).rejects.toBeInstanceOf(ValidationError);
  });

  it('does NOT revert the claim after a successful post (never revert over a booked ledger)', async () => {
    const { service, payableRepo } = build();
    // finalize tx fails AFTER the post; the money is booked → must not revert to OPEN.
    payableRepo.runTransaction.mockRejectedValueOnce(new Error('finalize crash'));
    await expect(service.registerPayment(scope, 'pay-1', payDto as never)).rejects.toThrow('finalize crash');
    const reverts = payableRepo.updatePayable.mock.calls.filter((c) => (c[2] as { status?: string }).status === 'OPEN');
    expect(reverts).toHaveLength(0);
  });

  it('emits payable.settlement_registered exactly once on the happy path (CAS won)', async () => {
    const { service, auditService } = build(); // finalizeIfPaying defaults to 1 (won)
    await service.registerPayment(scope, 'pay-1', payDto as never);
    const calls = auditService.append.mock.calls as unknown as Array<[unknown, unknown, { eventType: string }]>;
    expect(calls.filter((c) => c[2].eventType === 'payable.settlement_registered')).toHaveLength(1);
  });

  it('does NOT emit when a concurrent reconcile already finalized the payment (CAS lost, Scenario B)', async () => {
    const { service, auditService } = build({ markResults: [0] }); // PAYING→PAID CAS matched 0 rows
    await service.registerPayment(scope, 'pay-1', payDto as never);
    const calls = auditService.append.mock.calls as unknown as Array<[unknown, unknown, { eventType: string }]>;
    expect(calls.filter((c) => c[2].eventType === 'payable.settlement_registered')).toHaveLength(0);
  });
});

// TRIAGEM-AUDIT-2026-08-15 A2, fork (b) — the immutable audit chain (`entry.posted` payload,
// accountingAuditEvents.ts catalog) must NEVER carry the supplier name; the row description (and the
// ECD I250 hist that reads it) keeps the name for legibility. PostingService picks
// `auditDescription ?? description` for the audit payload ONLY — this is the producer side.
describe('PayableService — auditDescription is PII-clean, description keeps the supplier name (A2b)', () => {
  it('createPayable: the recognition input carries an auditDescription without the supplier name', async () => {
    const { service, postEntry } = build();
    await service.createPayable(scope, createDto as never);

    const input = (postEntry.mock.calls[0] as unknown[])[1] as PostEntryInput;
    // The row/ECD-facing description keeps the supplier name — unchanged behavior.
    expect(input.description).toContain('ACME');
    // The audit-facing field must exist and never contain the supplier name.
    expect(input.auditDescription).toBeDefined();
    expect(input.auditDescription).not.toContain('ACME');
  });

  it('registerPayment: the settlement input carries an auditDescription without the supplier name', async () => {
    const { service, postEntry } = build();
    await service.registerPayment(scope, 'pay-1', payDto as never);

    const input = (postEntry.mock.calls[0] as unknown[])[1] as PostEntryInput;
    expect(input.description).toContain('ACME');
    expect(input.auditDescription).toBeDefined();
    expect(input.auditDescription).not.toContain('ACME');
  });
});

describe('PayableService.cancelPayable — reverse recognition (F6/ACC-018/D3)', () => {
  it('reverses the recognition and renames the business key (rename-on-delete)', async () => {
    const { service, reverseEntry, payableRepo } = build({
      findEntryBySource: (type) => (type === AP_PAYABLE_SOURCE_TYPE ? { id: 'rec-1' } : null),
    });
    await service.cancelPayable(scope, 'pay-1', { unitId: 'unit-1', reversalDate: '2026-07-14', reason: 'erro' } as never);

    expect(reverseEntry).toHaveBeenCalledTimes(1);
    expect((reverseEntry.mock.calls[0] as unknown[])[1]).toMatchObject({ lancamentoId: 'rec-1', reversalPostingDate: '2026-07-14' });
    // CANCELLING PR-0: a intenção (CANCELLING) é gravada antes do estorno e a conclusão renomeia a chave de negócio (CAS CANCELLING → CANCELLED).
    expect(payableRepo.casStartCancelling).toHaveBeenCalledTimes(1);
    expect(payableRepo.casStartCancelling.mock.calls[0][2]).toMatchObject({ fromStatuses: ['OPEN'], cancelReversalDate: '2026-07-14', cancelReason: 'erro' });
    const done = payableRepo.casCompleteCancelling.mock.calls.at(-1)![2];
    expect(done.documentNumber).toBe('deleted:pay-1:NF-100'); // frees the @@unique for a re-create
  });

  it('CANCELLING PR-0 (0.4 ii): o CAS de intenção perdido (título mudou entre a leitura e a tx) ⇒ 409 TITULO_MUDOU_DURANTE_O_CANCELAMENTO, sem estorno e sem audit', async () => {
    const { service, payableRepo, reverseEntry, auditService } = build({
      findEntryBySource: (type) => (type === AP_PAYABLE_SOURCE_TYPE ? { id: 'rec-1' } : null),
    });
    payableRepo.casStartCancelling.mockResolvedValueOnce(0);
    await expect(service.cancelPayable(scope, 'pay-1', { unitId: 'unit-1', reversalDate: '2026-07-14' } as never)).rejects.toMatchObject({
      statusCode: 409,
      errorCode: 'TITULO_MUDOU_DURANTE_O_CANCELAMENTO',
    });
    expect(reverseEntry).not.toHaveBeenCalled();
    expect(auditService.append).not.toHaveBeenCalled();
    expect(payableRepo.casCompleteCancelling).not.toHaveBeenCalled();
  });

  it('is idempotent when already cancelled', async () => {
    const { service, reverseEntry, payableRepo } = build();
    payableRepo.findByIdWithPayments.mockResolvedValueOnce({ ...payableRow({ status: 'CANCELLED' }), payments: [] });
    await service.cancelPayable(scope, 'pay-1', { unitId: 'unit-1', reversalDate: '2026-07-14' } as never);
    expect(reverseEntry).not.toHaveBeenCalled();
  });

  it('F8: a concurrent duplicate cancel (flip count 0) returns idempotently — no release, no second audit', async () => {
    const { service, payableRepo, auditService } = build();
    payableRepo.findById.mockResolvedValueOnce(payableRow({ status: 'PAID', paidCents: BigInt(50000) })); // pre-check passes
    payableRepo.cancelPaymentIfActive.mockResolvedValueOnce(0);
    await service.cancelPayment(scope, 'pay-1', 'paym-1', { unitId: 'unit-1', reversalDate: '2026-07-14' } as never);
    expect(payableRepo.releaseSettlement).not.toHaveBeenCalled();
    const calls = auditService.append.mock.calls as unknown as Array<[unknown, unknown, { eventType: string }]>;
    expect(calls.filter((c) => c[2].eventType === 'payable.settlement_cancelled')).toHaveLength(0);
  });

  it('refuses to cancel a PAID payable (must undo the payment first)', async () => {
    const { service, payableRepo } = build();
    payableRepo.findByIdWithPayments.mockResolvedValueOnce({ ...payableRow({ status: 'PAID' }), payments: [] });
    await expect(
      service.cancelPayable(scope, 'pay-1', { unitId: 'unit-1', reversalDate: '2026-07-14' } as never),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it('refuses to cancel a PARTIALLY_PAID payable with the dedicated message (ADR F-PS2 site 3 — BRIEF item 7)', async () => {
    const { service, payableRepo } = build();
    payableRepo.findByIdWithPayments.mockResolvedValueOnce({ ...payableRow({ status: 'PARTIALLY_PAID', paidCents: BigInt(30000) }), payments: [] });
    await expect(
      service.cancelPayable(scope, 'pay-1', { unitId: 'unit-1', reversalDate: '2026-07-14' } as never),
    ).rejects.toThrow('Desfaça as baixas ativas');
  });
});

describe('PayableService.cancelPayment — reverse settlement + reopen (net-zero on 2.1.2)', () => {
  it('reverses the settlement, cancels the payment, reopens the payable', async () => {
    const { service, reverseEntry, payableRepo } = build({
      findEntryBySource: (type) => (type === AP_PAYMENT_SOURCE_TYPE ? { id: 'set-1' } : null),
    });
    payableRepo.findById
      .mockResolvedValueOnce(payableRow({ status: 'PAID', paidCents: BigInt(50000) })) // pre-check (review #307 F1)
      .mockResolvedValueOnce(payableRow({ status: 'PAID', paidCents: BigInt(0) })); // re-read after the release
    await service.cancelPayment(scope, 'pay-1', 'paym-1', { unitId: 'unit-1', reversalDate: '2026-07-14' } as never);

    // reverseEntry swaps the legs → credits 2.1.2 back, netting the settlement to zero on 2.1.2.
    expect((reverseEntry.mock.calls[0] as unknown[])[1]).toMatchObject({ lancamentoId: 'set-1' });
    expect(payableRepo.cancelPaymentIfActive).toHaveBeenCalledWith(scope, 'paym-1', expect.anything()); // F8: flip autoritativo in-tx
    // BE-INCR-PARTIAL-SETTLEMENT (F-PS3 a): the cents go back through the atomic release, then the
    // status is recomputed from the row re-read in the same tx — 0 remaining paid → OPEN.
    expect(payableRepo.releaseSettlement).toHaveBeenCalledWith(scope, 'pay-1', 50000, expect.anything());
    const payableUpd = payableRepo.updatePayable.mock.calls.at(-1)![2] as Record<string, unknown>;
    expect(payableUpd.status).toBe('OPEN'); // reopened
  });

  it('cancelling ONE payment among N (the middle one) leaves the title PARTIALLY_PAID by the remaining balance (BRIEF item 9)', async () => {
    const { service, payableRepo } = build({
      findEntryBySource: (type) => (type === AP_PAYMENT_SOURCE_TYPE ? { id: 'set-2' } : null),
    });
    // 3 payments of 10000/15000/25000 = 50000 (PAID); the middle one is reversed → row re-read shows 35000 paid.
    payableRepo.findPaymentById.mockResolvedValueOnce(paymentRow({ id: 'paym-2', amountCents: BigInt(15000) }));
    payableRepo.findById
      .mockResolvedValueOnce(payableRow({ status: 'PAID', paidCents: BigInt(50000) })) // pre-check
      .mockResolvedValueOnce(payableRow({ status: 'PAID', paidCents: BigInt(35000) })); // re-read after the release
    await service.cancelPayment(scope, 'pay-1', 'paym-2', { unitId: 'unit-1', reversalDate: '2026-07-14' } as never);

    expect(payableRepo.releaseSettlement).toHaveBeenCalledWith(scope, 'pay-1', 15000, expect.anything());
    const payableUpd = payableRepo.updatePayable.mock.calls.at(-1)![2] as Record<string, unknown>;
    expect(payableUpd.status).toBe('PARTIALLY_PAID');
  });

  it('a release CAS that returns 0 (invariant broken under a race) rejects after the pre-check passed — never guesses the balance', async () => {
    const { service, payableRepo } = build({ releaseResults: [0] });
    payableRepo.findById.mockResolvedValueOnce(payableRow({ status: 'PAID', paidCents: BigInt(50000) })); // pre-check passes
    await expect(
      service.cancelPayment(scope, 'pay-1', 'paym-1', { unitId: 'unit-1', reversalDate: '2026-07-14' } as never),
    ).rejects.toBeInstanceOf(ValidationError);
    const statusWrites = payableRepo.updatePayable.mock.calls.filter((c) => 'status' in (c[2] as object));
    expect(statusWrites).toHaveLength(0);
  });

  it('guarda defensiva: a reversal that would leave the title fully PAID again is rejected (invariant breach)', async () => {
    const { service, payableRepo } = build();
    payableRepo.findById.mockResolvedValue(payableRow({ status: 'PAID', paidCents: BigInt(50000) })); // pre-check ok; release "worked" but the row still shows full
    await expect(
      service.cancelPayment(scope, 'pay-1', 'paym-1', { unitId: 'unit-1', reversalDate: '2026-07-14' } as never),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it('SM F-01.2: o recálculo que tiraria um título CANCELLED (terminal) do estado terminal é recusado, sem gravar status', async () => {
    const { service, payableRepo } = build();
    payableRepo.findById
      .mockResolvedValueOnce(payableRow({ status: 'CANCELLED', paidCents: BigInt(50000) })) // pre-check
      .mockResolvedValueOnce(payableRow({ status: 'CANCELLED', paidCents: BigInt(0) })); // re-read: recálculo daria OPEN
    await expect(
      service.cancelPayment(scope, 'pay-1', 'paym-1', { unitId: 'unit-1', reversalDate: '2026-07-14' } as never),
    ).rejects.toThrow(/transição de status inválida \(CANCELLED → OPEN\)/);
    const statusWrites = payableRepo.updatePayable.mock.calls.filter((c) => 'status' in (c[2] as object));
    expect(statusWrites).toHaveLength(0);
  });
});

describe('PayableService.reconcilePayables — re-drive safety net (D4/ADR §6.2)', () => {
  it('re-posts a missing recognition for a live payable', async () => {
    const { service, payableRepo, postEntry } = build();
    payableRepo.findAllActive.mockResolvedValueOnce([payableRow({ id: 'pay-1', status: 'OPEN' })]);
    // findEntryBySource returns null → recognition missing.
    const out = await service.reconcilePayables(scope);
    expect(out.recognitionsPosted).toBe(1);
    const input = (postEntry.mock.calls[0] as unknown[])[1] as PostEntryInput;
    expect(input.sourceType).toBe(AP_PAYABLE_SOURCE_TYPE);
    expect(input.sourceId).toBe('pay-1');
  });

  it('re-posts a missing settlement AND finalizes a PAYING payable', async () => {
    const { service, payableRepo, postEntry } = build();
    payableRepo.findAllActivePayments.mockResolvedValueOnce([paymentRow({ id: 'paym-1', payableId: 'pay-1' })]);
    payableRepo.findById.mockResolvedValue(payableRow({ id: 'pay-1', status: 'PAYING' }));
    const out = await service.reconcilePayables(scope);
    expect(out.settlementsPosted).toBe(1);
    expect(out.finalized).toBe(1);
    const input = (postEntry.mock.calls[0] as unknown[])[1] as PostEntryInput;
    expect(input.sourceType).toBe(AP_PAYMENT_SOURCE_TYPE);
    expect(input.sourceId).toBe('paym-1');
    // Finalized → payable moved PAYING→PAID via the atomic CAS (not an unconditional update).
    expect(payableRepo.finalizeIfPaying).toHaveBeenCalledWith(expect.anything(), 'pay-1', 50000, expect.anything());
  });

  it('does NOT emit (nor count) when the finalize CAS loses to a concurrent finalizer', async () => {
    // Preliminary read still says PAYING, but finalizeIfPaying returns 0 → someone else already
    // flipped PAYING→PAID and emitted. This pass must NOT double-emit (the exactly-once gate).
    const { service, payableRepo, auditService } = build({
      markResults: [0],
      findEntryBySource: (type) => (type === AP_PAYMENT_SOURCE_TYPE ? { id: 'set-1' } : null),
    });
    payableRepo.findAllActivePayments.mockResolvedValueOnce([paymentRow({ id: 'paym-1', payableId: 'pay-1', entryId: null })]);
    payableRepo.findById.mockResolvedValue(payableRow({ id: 'pay-1', status: 'PAYING' }));
    const out = await service.reconcilePayables(scope);

    expect(out.finalized).toBe(0);
    const calls = auditService.append.mock.calls as unknown as Array<[unknown, unknown, { eventType: string }]>;
    expect(calls.find((c) => c[2].eventType === 'payable.settlement_registered')).toBeFalsy();
  });

  it('re-emits payable.settlement_registered when finalizing a crash-stranded PAYING payable', async () => {
    const { service, payableRepo, auditService, postEntry } = build({
      findEntryBySource: (type) => (type === AP_PAYMENT_SOURCE_TYPE ? { id: 'set-1' } : null),
    });
    // Settlement already posted (crash was AFTER the post, before the finalize tx) → no re-post.
    payableRepo.findAllActivePayments.mockResolvedValueOnce([paymentRow({ id: 'paym-1', payableId: 'pay-1', entryId: null })]);
    payableRepo.findById.mockResolvedValue(payableRow({ id: 'pay-1', status: 'PAYING' }));
    const out = await service.reconcilePayables(scope);

    expect(postEntry).not.toHaveBeenCalled(); // settlement existed
    expect(out.finalized).toBe(1);
    const calls = auditService.append.mock.calls as unknown as Array<[unknown, unknown, { eventType: string; payload: Record<string, unknown> }]>;
    const evt = calls.find((c) => c[2].eventType === 'payable.settlement_registered');
    expect(evt).toBeTruthy();
    expect(evt![2].payload).toMatchObject({ payableId: 'pay-1', paymentId: 'paym-1', entryId: 'set-1' });
  });

  it('does NOT re-emit the domain audit for an already-finalized (PAID + linked) payment', async () => {
    const { service, payableRepo, auditService } = build({
      findEntryBySource: (type) => (type === AP_PAYMENT_SOURCE_TYPE ? { id: 'set-1' } : null),
    });
    payableRepo.findAllActivePayments.mockResolvedValueOnce([paymentRow({ id: 'paym-1', payableId: 'pay-1', entryId: 'set-1' })]);
    payableRepo.findById.mockResolvedValue(payableRow({ id: 'pay-1', status: 'PAID' }));
    const out = await service.reconcilePayables(scope);

    expect(out.finalized).toBe(0);
    const calls = auditService.append.mock.calls as unknown as Array<[unknown, unknown, { eventType: string }]>;
    const evt = calls.find((c) => c[2].eventType === 'payable.settlement_registered');
    expect(evt).toBeFalsy(); // no double-emit across repeated passes
  });

  it('does NOT re-post when the recognition already exists (idempotent)', async () => {
    const { service, payableRepo, postEntry } = build({
      findEntryBySource: (type) => (type === AP_PAYABLE_SOURCE_TYPE ? { id: 'rec-1' } : null),
    });
    payableRepo.findAllActive.mockResolvedValueOnce([payableRow({ id: 'pay-1', status: 'OPEN' })]);
    const out = await service.reconcilePayables(scope);
    expect(out.recognitionsPosted).toBe(0);
    expect(postEntry).not.toHaveBeenCalled();
  });

  it('skips cancelled payables', async () => {
    const { service, payableRepo, postEntry } = build();
    payableRepo.findAllActive.mockResolvedValueOnce([payableRow({ id: 'pay-x', status: 'CANCELLED' })]);
    const out = await service.reconcilePayables(scope);
    expect(out.recognitionsPosted).toBe(0);
    expect(postEntry).not.toHaveBeenCalled();
  });
});

// TRIAGEM-AUDIT-2026-08-15 A4 — the base-class catch in reconcilePayables swallowed EVERY error
// (skip-listed deterministic AND genuinely unexpected) into the same silent warn+continue, so
// {recognitionsPosted:0, settlementsPosted:0, finalized:0} was indistinguishable from "a real bug
// blocked every item this pass". `failed`/`blocked` must classify by the SAME discipline the sync
// bridges already use (SYNC_SKIP_ERROR_CODES / erro-especifico-para-skip-em-job): a specific
// deterministic code is `blocked` (non-retriable or transient-by-admin-action), anything else is
// `failed` — and the pass must still complete the batch either way (fault-isolated, unchanged).
describe('PayableService.reconcilePayables — failed vs blocked classification (A4)', () => {
  it('an UNEXPECTED recognition re-drive error is counted in `failed` (not silently 0)', async () => {
    const { service, payableRepo, postEntry } = build();
    payableRepo.findAllActive.mockResolvedValueOnce([payableRow({ id: 'pay-1', status: 'OPEN' })]);
    postEntry.mockRejectedValueOnce(new Error('unexpected db outage'));
    const out = await service.reconcilePayables(scope);
    expect(out.recognitionsPosted).toBe(0);
    expect(out.failed).toBe(1);
    expect(out.blocked ?? 0).toBe(0);
  });

  it('a deterministic MAX_CENTS_EXCEEDED recognition re-drive error is `blocked`, never `failed`', async () => {
    const { service, payableRepo, postEntry } = build();
    payableRepo.findAllActive.mockResolvedValueOnce([payableRow({ id: 'pay-1', status: 'OPEN' })]);
    postEntry.mockRejectedValueOnce(new MaxCentsExceededError('4.1', 999999999, 1000000));
    const out = await service.reconcilePayables(scope);
    expect(out.recognitionsPosted).toBe(0);
    expect(out.blocked).toBe(1);
    expect(out.failed ?? 0).toBe(0);
  });

  it('an UNEXPECTED settlement re-drive error is counted in `failed` (not silently 0)', async () => {
    const { service, payableRepo, postEntry } = build();
    payableRepo.findAllActivePayments.mockResolvedValueOnce([paymentRow({ id: 'paym-1', payableId: 'pay-1' })]);
    postEntry.mockRejectedValueOnce(new Error('unexpected db outage'));
    const out = await service.reconcilePayables(scope);
    expect(out.settlementsPosted).toBe(0);
    expect(out.failed).toBe(1);
    expect(out.blocked ?? 0).toBe(0);
  });

  // DECISÃO DO DONO 2026-08-22 (BE-INCR-NFE-integration-plan.md §2.4): the multi-item skip is a
  // deterministic, by-design limit — it must surface as `blocked` (path (i): counted directly in the
  // skipping branch), never as `failed` (permanent false alarm) nor as a silent 0 (the
  // param-aceito-e-ignorado class: payable exists, nobody re-receives, nobody is told).
  it('a MULTI-ITEM inventory payable whose receiveStock re-drive is skipped counts as `blocked`', async () => {
    const { service, payableRepo, inventoryService } = build({
      findEntryBySource: (type) => (type === AP_PAYABLE_SOURCE_TYPE ? { id: 'rec-1' } : null),
    });
    payableRepo.findAllActive.mockResolvedValueOnce([payableRow({
      id: 'pay-multi', status: 'OPEN', expenseAccountId: null,
      inventoryProductRef: null, inventoryQty: null, inventoryMultiItem: true,
    })]);
    const out = await service.reconcilePayables(scope);
    expect(inventoryService.receiveStock).not.toHaveBeenCalled(); // the skip really happened
    expect(out.blocked).toBe(1); // …and it was REPORTED, not swallowed
    expect(out.failed ?? 0).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// INCR-INVENTORY D3(b) — AP→estoque purchase bridge (A2c-3)
// ---------------------------------------------------------------------------

const inventoryDto = {
  unitId: 'unit-1', supplierName: 'Distribuidora', documentNumber: 'NF-777',
  description: 'Shampoo p/ revenda', issueDate: '2026-06-10', dueDate: '2026-07-10',
  amountCents: 30000, inventoryProductRef: 'prod-shampoo', inventoryQty: 10,
};

describe('CreatePayableSchema — inventory XOR (D3(b) / param-aceito-e-ignorado-e-bug)', () => {
  it('accepts an ordinary expense payable (expenseAccountId only)', () => {
    expect(CreatePayableSchema.safeParse(createDto).success).toBe(true);
  });

  it('accepts an inventory purchase (inventoryProductRef + inventoryQty only)', () => {
    expect(CreatePayableSchema.safeParse(inventoryDto).success).toBe(true);
  });

  it('rejects BOTH sides (expenseAccountId AND inventory pair)', () => {
    const both = { ...inventoryDto, expenseAccountId: 'exp-1' };
    expect(CreatePayableSchema.safeParse(both).success).toBe(false);
  });

  it('rejects NEITHER side (no expense account, no inventory pair)', () => {
    const neither = {
      unitId: 'unit-1', supplierName: 'ACME', description: 'x',
      issueDate: '2026-06-10', dueDate: '2026-07-10', amountCents: 30000,
    };
    expect(CreatePayableSchema.safeParse(neither).success).toBe(false);
  });

  it('rejects a HALF-supplied inventory pair (productRef without qty)', () => {
    const partial = { ...inventoryDto, inventoryQty: undefined };
    expect(CreatePayableSchema.safeParse(partial).success).toBe(false);
  });
});

describe('PayableService.createPayable — inventory purchase (D3(b))', () => {
  it('debits 1.1.6 Estoques (NOT an expense leaf) / credits 2.1.2, keyed sourceId=payableId', async () => {
    const { service, postEntry, accountRepo } = build();
    await service.createPayable(scope, inventoryDto as never);

    expect(postEntry).toHaveBeenCalledTimes(1);
    const input = (postEntry.mock.calls[0] as unknown[])[1] as PostEntryInput;
    expect(input.sourceType).toBe(AP_PAYABLE_SOURCE_TYPE);
    expect(input.sourceId).toBe('pay-new');
    expect(input.lines).toContainEqual({ accountCode: ESTOQUES_CODE, debitCents: 30000, creditCents: 0 });
    expect(input.lines).toContainEqual({ accountCode: FORNECEDORES_A_PAGAR_CODE, debitCents: 0, creditCents: 30000 });
    // No expense-account resolution happens for an inventory purchase.
    expect(accountRepo.findById).not.toHaveBeenCalled();
  });

  it('drives receiveStock with the TOTAL amountCents and sourceId=payableId (idempotency key)', async () => {
    const { service, inventoryService } = build();
    await service.createPayable(scope, inventoryDto as never);

    expect(inventoryService.receiveStock).toHaveBeenCalledTimes(1);
    const params = (inventoryService.receiveStock.mock.calls[0] as unknown[])[1] as Record<string, unknown>;
    expect(params).toMatchObject({
      productRef: 'prod-shampoo',
      qty: 10,
      totalValueCents: 30000, // TOTAL, not per-unit — avoids per-unit rounding (D5/D6)
      sourceType: INVENTORY_INBOUND_SOURCE_TYPE,
      sourceId: 'pay-new', // payableId → the same purchase + a seed of the same lot value the SKU once (Gate 4)
    });
  });

  it('rejects an inventory purchase when the inventory service is not wired (fail loud, no row)', async () => {
    const { service } = buildWithoutInventory();
    await expect(service.createPayable(scope, inventoryDto as never)).rejects.toBeInstanceOf(ValidationError);
  });

  it('LAC-E F-E2: rejects a productRef that does not exist in the tenant catalog — 400 BEFORE any write', async () => {
    const { service, productRefLookup, payableRepo, postEntry, inventoryService } = build();
    productRefLookup.productExists.mockResolvedValueOnce(false);

    await expect(service.createPayable(scope, inventoryDto as never)).rejects.toBeInstanceOf(ValidationError);
    // Nothing persisted, nothing posted, nothing valued — the typo dies at the gate.
    expect(payableRepo.create).not.toHaveBeenCalled();
    expect(postEntry).not.toHaveBeenCalled();
    expect(inventoryService.receiveStock).not.toHaveBeenCalled();
  });

  it('LAC-E F-E2: consults the catalog with the DTO productRef and proceeds when it exists', async () => {
    const { service, productRefLookup } = build();
    await service.createPayable(scope, inventoryDto as never);
    expect(productRefLookup.productExists).toHaveBeenCalledTimes(1);
    expect((productRefLookup.productExists.mock.calls[0] as unknown[])[1]).toBe('prod-shampoo');
  });

  it('LAC-E F-E2: an EXPENSE payable never consults the catalog (gate is inventory-only)', async () => {
    const { service, productRefLookup } = build();
    await service.createPayable(scope, createDto as never);
    expect(productRefLookup.productExists).not.toHaveBeenCalled();
  });

  it('F-D2=(b): drives the PHYSICAL inbound mirror with productRef/unitId/qty and payableId', async () => {
    const { service, physicalStockSync } = build();
    await service.createPayable(scope, inventoryDto as never);

    expect(physicalStockSync.recordPurchaseInbound).toHaveBeenCalledTimes(1);
    const params = (physicalStockSync.recordPurchaseInbound.mock.calls[0] as unknown[])[1] as Record<string, unknown>;
    expect(params).toMatchObject({
      productRef: 'prod-shampoo',
      unitId: 'unit-1',
      qty: 10,
      payableId: 'pay-new',
      totalValueCents: 30000,
    });
  });

  it('F-D2=(b): a physical-mirror failure is best-effort — createPayable still resolves', async () => {
    const { service, physicalStockSync } = build();
    physicalStockSync.recordPurchaseInbound.mockRejectedValueOnce(new Error('physical boom'));
    await expect(service.createPayable(scope, inventoryDto as never)).resolves.toBeTruthy();
  });

  it('F-D2=(b): an EXPENSE payable never touches the physical mirror', async () => {
    const { service, physicalStockSync } = build();
    await service.createPayable(scope, createDto as never);
    expect(physicalStockSync.recordPurchaseInbound).not.toHaveBeenCalled();
  });

  it('does NOT compensate the recognition when the INBOUND fails (reconcile re-drives)', async () => {
    const { service, inventoryService, payableRepo } = build();
    inventoryService.receiveStock.mockRejectedValueOnce(new Error('inbound crash'));
    // createPayable still resolves — the recognition is valid; the INBOUND converges via reconcile.
    await service.createPayable(scope, inventoryDto as never);
    const comps = payableRepo.updatePayable.mock.calls.filter(
      (c) => (c[2] as { status?: string }).status === 'CANCELLED',
    );
    expect(comps).toHaveLength(0);
  });
});

// ── MULTI-ITEM (NF-e) inventory purchase — aggregation + per-item isolation + re-drive ──────────
describe('PayableService.createPayable — multi-item inventory purchase (BE-INCR-NFE F-NFE7→a)', () => {
  /** The NF-e shape: the note total on the row, the per-SKU breakdown in the dto. Two lines resolve to
   *  the SAME productRef (a NF-e may repeat a cProd across <det>), the third is another SKU. */
  const multiDto = {
    unitId: 'unit-1', supplierName: 'ACME', documentNumber: 'CHAVE-44', description: 'NF-e compra',
    issueDate: '2026-06-10', dueDate: '2026-07-10', amountCents: 19333,
    inventoryMultiItem: true,
    inventoryItems: [
      { productRef: 'prod-shamp', qty: 10, valueCents: 10545, description: 'Shampoo' },
      { productRef: 'prod-shamp', qty: 5, valueCents: 5272, description: 'Shampoo (2ª linha)' },
      { productRef: 'prod-masc', qty: 3, valueCents: 3516, description: 'Máscara' },
    ],
  };

  it('the DTO accepts the multi-item shape (Σ itens === amountCents)', () => {
    expect(CreatePayableSchema.safeParse(multiDto).success).toBe(true);
  });

  it('AGREGA por productRef antes do receiveStock — o subrazão recebe o TOTAL debitado em 1.1.6', async () => {
    const { service, inventoryService, postEntry } = build();
    await service.createPayable(scope, multiDto as never);

    // 3 note lines → 2 SKUs → 2 calls. Driving 3 calls would make the 2nd shampoo line look like a
    // REPLAY of the first (same inventoryItemId + kind + sourceType + sourceId=payableId), so
    // receiveStock would return WITHOUT incrementing and R$ 52,72 would vanish from the subledger.
    expect(inventoryService.receiveStock).toHaveBeenCalledTimes(2);
    const calls = inventoryService.receiveStock.mock.calls.map(
      (c) => (c as unknown[])[1] as Record<string, unknown>,
    );
    expect(calls[0]).toMatchObject({
      productRef: 'prod-shamp',
      qty: 15, // 10 + 5 summed
      totalValueCents: 15817, // 10545 + 5272 summed
      sourceType: INVENTORY_INBOUND_SOURCE_TYPE,
      sourceId: 'pay-new',
    });
    expect(calls[1]).toMatchObject({ productRef: 'prod-masc', qty: 3, totalValueCents: 3516 });

    // TIE-OUT: Σ what the subledger was told to receive === the 1.1.6 debit that was posted.
    const receivedCents = calls.reduce((a, c) => a + (c.totalValueCents as number), 0);
    const input = (postEntry.mock.calls[0] as unknown[])[1] as PostEntryInput;
    const estoquesDebit = input.lines.find((l) => l.accountCode === ESTOQUES_CODE)!.debitCents;
    expect(receivedCents).toBe(estoquesDebit);
    expect(receivedCents).toBe(19333);
  });

  it('ISOLA a falha por item: o item 2 de 3 falha e os itens 1 e 3 ENTRAM mesmo assim', async () => {
    const { service, inventoryService } = build();
    const threeSkus = {
      ...multiDto,
      inventoryItems: [
        { productRef: 'p1', qty: 1, valueCents: 10000 },
        { productRef: 'p2', qty: 2, valueCents: 5000 },
        { productRef: 'p3', qty: 3, valueCents: 4333 },
      ],
    };
    (inventoryService.receiveStock as jest.Mock).mockImplementation(async (_s: unknown, p: { productRef: string }) => {
      if (p.productRef === 'p2') throw new Error('inbound crash on p2');
      return { valueCents: 0 };
    });

    // Best-effort as before (the recognition is valid and stays), but the loop is NOT abandoned.
    await expect(service.createPayable(scope, threeSkus as never)).resolves.toBeDefined();

    const driven = inventoryService.receiveStock.mock.calls.map(
      (c) => ((c as unknown[])[1] as { productRef: string }).productRef,
    );
    expect(driven).toEqual(['p1', 'p2', 'p3']); // p3 was still attempted after p2 blew up
  });

  it('RE-DRIVE posterior completa o item faltante (idempotente por SKU em sourceId=payableId)', async () => {
    const { service, inventoryService } = build();
    const items = [
      { productRef: 'p1', qty: 1, valueCents: 10000 },
      { productRef: 'p2', qty: 2, valueCents: 5000 },
      { productRef: 'p3', qty: 3, valueCents: 4333 },
    ];
    (inventoryService.receiveStock as jest.Mock).mockImplementation(async (_s: unknown, p: { productRef: string }) => {
      if (p.productRef === 'p2') throw new Error('inbound crash on p2');
      return { valueCents: 0 };
    });
    await service.createPayable(scope, { ...multiDto, inventoryItems: items } as never);

    // The subledger is short by p2. A re-drive with the SAME breakdown completes it; p1/p3 replay
    // harmlessly (read-first idempotency on (item, INBOUND, sourceType, payableId)).
    inventoryService.receiveStock.mockReset();
    inventoryService.receiveStock.mockResolvedValue({ valueCents: 0 });
    const out = await service.receiveInventoryItems(scope, {
      payableId: 'pay-new',
      occurredAt: new Date('2026-06-10'),
      description: 'NF-e compra',
      items,
    });

    expect(out.failed).toEqual([]);
    expect(out.received).toBe(3);
    const redriven = inventoryService.receiveStock.mock.calls.map(
      (c) => (c as unknown[])[1] as Record<string, unknown>,
    );
    expect(redriven.map((c) => c.productRef)).toEqual(['p1', 'p2', 'p3']);
    expect(redriven.every((c) => c.sourceId === 'pay-new')).toBe(true);
    expect(redriven.find((c) => c.productRef === 'p2')).toMatchObject({ qty: 2, totalValueCents: 5000 });
  });
});

// ── BE-INCR-FIXED-ASSETS PR-5 (nó C8, Passo 27, F-FA12 → a): modo 4 (fixedAssetItems) ─────────────
describe('PayableService.createPayable — modo 4 (fixedAssetItems, debita class.costAccountId)', () => {
  const pureAssetDto = {
    unitId: 'unit-1', supplierName: 'ACME', documentNumber: 'CHAVE-MAQ', description: 'NF-e imobilizado',
    issueDate: '2026-06-10', dueDate: '2026-07-10', amountCents: 85000,
    inventoryMultiItem: true,
    fixedAssetItems: [{ classId: 'class-maq', cProd: 'MAQ-1', costCents: 85000, ncm: '8452.10', qty: 1 }],
  };

  it('nota 100% imobilizado: debita class.costAccountId (NUNCA 1.1.6 Estoques), sem StockMovement', async () => {
    const { service, postEntry, inventoryService } = build();
    await service.createPayable(scope, pureAssetDto as never);

    const input = (postEntry.mock.calls[0] as unknown[])[1] as PostEntryInput;
    expect(input.lines.find((l) => l.accountCode === ESTOQUES_CODE)).toBeUndefined();
    expect(input.lines).toContainEqual({ accountCode: '4.1', debitCents: 85000, creditCents: 0 }); // acc-maq resolvido pelo accountRepo mock
    expect(input.lines).toContainEqual({ accountCode: FORNECEDORES_A_PAGAR_CODE, debitCents: 0, creditCents: 85000 });
    expect(inventoryService.receiveStock).not.toHaveBeenCalled();
  });

  it('nota mista (estoque + imobilizado): 2 débitos — 1.1.6 (itens) e a conta do bem (F-FA12 → a)', async () => {
    const { service, postEntry, inventoryService } = build();
    const mistaDto = {
      unitId: 'unit-1', supplierName: 'ACME', documentNumber: 'CHAVE-MISTA', description: 'NF-e mista',
      issueDate: '2026-06-10', dueDate: '2026-07-10', amountCents: 100000,
      inventoryMultiItem: true,
      inventoryItems: [{ productRef: 'prod-1', qty: 1, valueCents: 15000 }],
      fixedAssetItems: [{ classId: 'class-maq', cProd: 'MAQ-1', costCents: 85000, ncm: '8452.10', qty: 1 }],
    };
    await service.createPayable(scope, mistaDto as never);

    const input = (postEntry.mock.calls[0] as unknown[])[1] as PostEntryInput;
    const estoqueLine = input.lines.find((l) => l.accountCode === ESTOQUES_CODE);
    const maqLine = input.lines.find((l) => l.accountCode === '4.1');
    expect(estoqueLine).toMatchObject({ debitCents: 15000 });
    expect(maqLine).toMatchObject({ debitCents: 85000 });
    // Σ dos 2 débitos === amountCents (tie-out do lançamento).
    expect(estoqueLine!.debitCents + maqLine!.debitCents).toBe(100000);
    expect(inventoryService.receiveStock).toHaveBeenCalledTimes(1); // só o item de estoque
  });

  it('agrupa por conta: 2 itens da MESMA classe → 1 única linha de débito somada', async () => {
    const { service, postEntry } = build();
    const dto2 = {
      ...pureAssetDto,
      amountCents: 170000,
      fixedAssetItems: [
        { classId: 'class-maq', cProd: 'MAQ-1', costCents: 85000, ncm: '8452.10', qty: 1 },
        { classId: 'class-maq', cProd: 'MAQ-2', costCents: 85000, ncm: '8452.10', qty: 1 },
      ],
    };
    await service.createPayable(scope, dto2 as never);
    const input = (postEntry.mock.calls[0] as unknown[])[1] as PostEntryInput;
    const maqLines = input.lines.filter((l) => l.accountCode === '4.1');
    expect(maqLines).toHaveLength(1);
    expect(maqLines[0].debitCents).toBe(170000);
  });

  // Re-review do #366: 2 itens SEM nItem (fallback por índice) → sourceItemRef 1-based distinto
  // ("1"/"2", nunca "0"/"0" ou qualquer colisão) — os 2 chegam ao draftCreator como 2 rascunhos,
  // custos preservados (nenhum "ledger com custo total, 1 rascunho só, sem erro").
  it('2 itens SEM nItem (fallback por índice, 1-based) → 2 entradas com sourceItemRef distinto, sem colisão', async () => {
    const { service, fixedAssetDraftCreator } = build();
    const dto2 = {
      ...pureAssetDto,
      amountCents: 170000,
      fixedAssetItems: [
        { classId: 'class-maq', cProd: 'MAQ-1', costCents: 85000, ncm: '8452.10', qty: 1 },
        { classId: 'class-maq', cProd: 'MAQ-2', costCents: 85000, ncm: '8452.10', qty: 1 },
      ],
    };
    await service.createPayable(scope, dto2 as never);
    const args = fixedAssetDraftCreator.createDraftFromPayable.mock.calls[0] as unknown[];
    const items = args[2] as { sourceItemRef: string; costCents: number }[];
    expect(items.map((i) => i.sourceItemRef)).toEqual(['1', '2']); // 1-based, distinto — nunca ["0","0"] ou repetido
    expect(items.map((i) => i.costCents)).toEqual([85000, 85000]); // nenhum custo fundido/perdido
  });

  it('classId inexistente no escopo → 400, nada é postado', async () => {
    const { service, postEntry, fixedAssetClassRepo } = build();
    (fixedAssetClassRepo.findById as jest.Mock).mockResolvedValueOnce(null);
    await expect(service.createPayable(scope, pureAssetDto as never)).rejects.toThrow(ValidationError);
    expect(postEntry).not.toHaveBeenCalled();
  });

  it('wiring ausente (sem fixedAssetClassRepo) → 400 loud, nunca silencioso', async () => {
    const { service } = buildWithoutInventory();
    await expect(service.createPayable(scope, pureAssetDto as never)).rejects.toThrow(ValidationError);
  });

  // Review #366, achado 1: a validação por NCM tem de rodar ANTES de qualquer efeito — nenhum
  // Payable, nenhuma JournalEntry, nenhum 201. Antes desta correção o erro só aparecia DEPOIS do
  // postEntry (dentro de createDraftFromPayable), engolido por um logger.warn best-effort.
  it('achado 1: NCM sem correspondência no Anexo III (9999.99) → 400 ANTES de qualquer efeito — 0 payables, 0 entries', async () => {
    const { service, payableRepo, postEntry, fixedAssetDraftCreator } = build();
    const dto = { ...pureAssetDto, fixedAssetItems: [{ classId: 'class-maq', cProd: 'MAQ-1', costCents: 85000, ncm: '9999.99', qty: 1 }] };
    await expect(service.createPayable(scope, dto as never)).rejects.toThrow(/Nenhuma taxa de depreciação/);
    expect(payableRepo.create).not.toHaveBeenCalled();
    expect(postEntry).not.toHaveBeenCalled();
    expect(fixedAssetDraftCreator.createDraftFromPayable).not.toHaveBeenCalled();
  });

  // Review #366, achado 2: NCM 8417 (dado REAL do fixture do Anexo III) tem 2 taxas distintas sob
  // o mesmo prefixo (fornos industriais 10% × fornos p/ vidro, Nota 1, 33,3%) — ambíguo, 400 ANTES
  // de qualquer efeito, nunca escolhe uma das duas pela ordem do seed.
  it('achado 2: NCM 8417 com 2 taxas distintas (Anexo III) → 400 ambíguo ANTES de qualquer efeito', async () => {
    const { service, payableRepo, postEntry } = build({
      ratesByNcm: [
        { id: 'rate-8417-geral', ncm: '8417', annualRateBp: 1000, hiddenAt: null },
        { id: 'rate-8417-vidro', ncm: '8417', annualRateBp: 3330, hiddenAt: null },
      ],
    });
    const dto = { ...pureAssetDto, fixedAssetItems: [{ classId: 'class-maq', cProd: 'FORNO-1', costCents: 85000, ncm: '8417.10', qty: 1 }] };
    await expect(service.createPayable(scope, dto as never)).rejects.toThrow(/MAIS DE UMA taxa/);
    expect(payableRepo.create).not.toHaveBeenCalled();
    expect(postEntry).not.toHaveBeenCalled();
  });

  // BE-INCR-LEGAL-PARAMS PR-3 (L-1): taxa CUSTOM do escopo vai em `rateId`; do Anexo de plataforma, em `legalParameterId`.
  it('PR-3: NCM que casa com taxa CUSTOM do escopo → rateId (legalParameterId null)', async () => {
    const { service, fixedAssetDraftCreator } = build({
      ratesByNcm: [{ id: 'custom-8452', ncm: '8452.10', annualRateBp: 2500, hiddenAt: null, origem: 'ESCOPO' }],
    });
    await service.createPayable(scope, pureAssetDto as never);
    const items = (fixedAssetDraftCreator.createDraftFromPayable.mock.calls[0] as unknown[])[2] as Record<string, unknown>[];
    expect(items[0]).toMatchObject({ rateId: 'custom-8452', legalParameterId: null, annualRateBp: 2500 });
  });

  it('NÃO persiste fixedAssetItems na linha do Payable (decisão do dono 23/09) — o breakdown vai no rawJson do SourceDocument da recognition', async () => {
    const { service, payableRepo, postEntry } = build();
    await service.createPayable(scope, pureAssetDto as never);
    const created = (payableRepo.create.mock.calls[0] as unknown[])[0] as Record<string, unknown>;
    expect(created.fixedAssetItems).toBeUndefined();
    const input = (postEntry.mock.calls[0] as unknown[])[1] as PostEntryInput;
    expect(input.sourceDocument?.rawJson).toBeTruthy();
    const parsed = JSON.parse(input.sourceDocument!.rawJson as string);
    expect(parsed).toEqual({
      fixedAssetItems: [{
        classId: 'class-maq', accountCode: '4.1', cProd: 'MAQ-1', sourceItemRef: '1', costCents: 85000,
        ncm: '8452.10', qty: 1, rateId: null, legalParameterId: 'rate-ncm-8452', annualRateBp: 1000,
      }],
    });
  });

  it('chama fixedAssetDraftCreator.createDraftFromPayable após a recognition (best-effort)', async () => {
    const { service, fixedAssetDraftCreator } = build();
    const payable = await service.createPayable(scope, pureAssetDto as never);
    expect(fixedAssetDraftCreator.createDraftFromPayable).toHaveBeenCalledTimes(1);
    const args = fixedAssetDraftCreator.createDraftFromPayable.mock.calls[0] as unknown[];
    expect(args[1]).toBe(payable);
    expect(args[2]).toEqual([{
      classId: 'class-maq', accountCode: '4.1', cProd: 'MAQ-1', sourceItemRef: '1', costCents: 85000,
      ncm: '8452.10', qty: 1, rateId: null, legalParameterId: 'rate-ncm-8452', annualRateBp: 1000,
    }]);
  });

  it('falha do draftCreator é best-effort — createPayable ainda resolve (reconcile re-drive depois)', async () => {
    const { service, fixedAssetDraftCreator } = build();
    (fixedAssetDraftCreator.createDraftFromPayable as jest.Mock).mockRejectedValueOnce(new Error('boom'));
    await expect(service.createPayable(scope, pureAssetDto as never)).resolves.toBeDefined();
  });

  it('sem itens de imobilizado, o draftCreator NUNCA é chamado', async () => {
    const { service, fixedAssetDraftCreator } = build();
    await service.createPayable(scope, createDto as never);
    expect(fixedAssetDraftCreator.createDraftFromPayable).not.toHaveBeenCalled();
  });

  // Passo 29 (adversarial, decisão do dono 23/09): "re-upload da mesma chave → 409 e 0 rascunhos".
  it('re-upload da mesma NF-e (mesma supplierName+documentNumber) → P2002/409, 0 rascunhos NOVOS', async () => {
    const { service, payableRepo, fixedAssetDraftCreator } = build();
    await service.createPayable(scope, pureAssetDto as never); // 1ª importação — 1 rascunho
    expect(fixedAssetDraftCreator.createDraftFromPayable).toHaveBeenCalledTimes(1);

    payableRepo.create.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('unique', { code: 'P2002', clientVersion: 'x' }),
    );
    await expect(service.createPayable(scope, pureAssetDto as never)).rejects.toBeInstanceOf(ValidationError);
    // O 2º createPayable nunca chega à recognition nem ao draft creator — a @@unique do Payable
    // (tx1) rejeita ANTES de qualquer efeito de imobilizado.
    expect(fixedAssetDraftCreator.createDraftFromPayable).toHaveBeenCalledTimes(1); // ainda 1, não 2
  });

  // Passo 29 (adversarial): "crash entre payable e rascunho → reconcile cria 1×" — o draftCreator
  // falha na chamada síncrona (crash simulado); o redrive relê o MESMO rawJson já postado e
  // completa o rascunho exatamente 1 vez (idempotente pelo read-first do FixedAssetService real —
  // aqui dublê, então a idempotência em si é provada em FixedAssetService.test.ts; este teste prova
  // que o REDRIVE É CHAMADO com o MESMO breakdown que a recognition realmente persistiu).
  it('crash entre payable e rascunho: createPayable resolve mesmo com o draftCreator falhando; redriveMissingDrafts relê o MESMO rawJson e tenta de novo', async () => {
    const { service, postEntry, fixedAssetDraftCreator, sourceProvenanceRepo, payableRepo, findEntryBySource } = build();
    (fixedAssetDraftCreator.createDraftFromPayable as jest.Mock).mockRejectedValueOnce(new Error('crash simulado'));

    const payable = await service.createPayable(scope, pureAssetDto as never);
    expect(fixedAssetDraftCreator.createDraftFromPayable).toHaveBeenCalledTimes(1); // tentou, crashou

    // O redrive relê o rawJson que a recognition REALMENTE persistiu (não um valor inventado pelo teste).
    const postedInput = (postEntry.mock.calls[0] as unknown[])[1] as PostEntryInput;
    const rawJson = postedInput.sourceDocument!.rawJson as string;

    payableRepo.findAllActive.mockResolvedValueOnce([payable]);
    (findEntryBySource as jest.Mock).mockImplementationOnce(async () => ({ id: 'entry-redrive', date: new Date('2026-06-10') }));
    (sourceProvenanceRepo.findSourcesByEntry as jest.Mock).mockResolvedValueOnce([
      { sourceDocumentId: 'doc-redrive', sourceDocument: { id: 'doc-redrive', rawJson } },
    ]);
    (fixedAssetDraftCreator.createDraftFromPayable as jest.Mock).mockResolvedValueOnce({ created: 1 }); // 2ª tentativa cria

    const created = await service.redriveMissingDrafts(scope);

    expect(created).toBe(1);
    expect(fixedAssetDraftCreator.createDraftFromPayable).toHaveBeenCalledTimes(2); // 1ª crashou, 2ª (redrive) criou
    const secondCallItems = (fixedAssetDraftCreator.createDraftFromPayable as jest.Mock).mock.calls[1][2];
    expect(secondCallItems).toEqual(JSON.parse(rawJson).fixedAssetItems); // MESMO breakdown, não recomputado
  });
});

// ── BE-INCR-LEGAL-PARAMS PR-3 (review independente, achado 1): rawJson de antes do PR-3 ──
describe('PayableService.redriveMissingDrafts — rawJson gravado antes do PR-3', () => {
  it('rateId de linha ANEXO_* apagada pela migração é reconduzido ao Anexo de plataforma pelo NCM; CUSTOM vivo fica', async () => {
    const { service, payableRepo, fixedAssetDraftCreator, sourceProvenanceRepo, findEntryBySource } = build({
      ratesByNcm: [
        { id: 'lp3-dep-anexo-8452', ncm: '8452', annualRateBp: 1000, hiddenAt: null },
        { id: 'custom-vivo', ncm: '9999', annualRateBp: 2500, hiddenAt: null, origem: 'ESCOPO' },
      ],
    });
    const payable = { ...payableRow(), id: 'pay-legado', inventoryMultiItem: true };
    payableRepo.findAllActive.mockResolvedValueOnce([payable]);
    (findEntryBySource as jest.Mock).mockImplementationOnce(async () => ({ id: 'entry-legado', date: new Date('2026-06-10') }));
    const base = { classId: 'class-maq', accountCode: '4.1', costCents: 85000, qty: 1 };
    const items = [
      { ...base, cProd: 'MAQ-1', sourceItemRef: '1', ncm: '8452.10', rateId: 'anexo-por-escopo-apagado', annualRateBp: 1000 },
      { ...base, cProd: 'MAQ-2', sourceItemRef: '2', ncm: '9999.00', rateId: 'custom-vivo', annualRateBp: 2500 },
    ];
    (sourceProvenanceRepo.findSourcesByEntry as jest.Mock).mockResolvedValueOnce([
      { sourceDocumentId: 'doc-legado', sourceDocument: { id: 'doc-legado', rawJson: JSON.stringify({ fixedAssetItems: items }) } },
    ]);

    await service.redriveMissingDrafts(scope);

    const enviados = (fixedAssetDraftCreator.createDraftFromPayable as jest.Mock).mock.calls[0][2] as Record<string, unknown>[];
    expect(enviados[0]).toMatchObject({ rateId: null, legalParameterId: 'lp3-dep-anexo-8452', annualRateBp: 1000 });
    expect(enviados[1]).toMatchObject({ rateId: 'custom-vivo', legalParameterId: null, annualRateBp: 2500 });
  });
});

// ── BE-INCR-FIXED-ASSETS PR-5 (Passo 28/29, F-FA12 → a): redriveMissingDrafts (IFixedAssetDraftRedriver) ──
describe('PayableService.redriveMissingDrafts — gancho do reconcile (item 13/28)', () => {
  it('relê o SourceDocument.rawJson da recognition e chama createDraftFromPayable', async () => {
    const { service, payableRepo, fixedAssetDraftCreator, sourceProvenanceRepo, findEntryBySource } = build();
    const payable = { ...payableRow(), id: 'pay-asset', inventoryMultiItem: true };
    payableRepo.findAllActive.mockResolvedValueOnce([payable]);
    (findEntryBySource as jest.Mock).mockImplementationOnce(async () => ({ id: 'entry-asset', date: new Date('2026-06-10') }));
    const items = [{ classId: 'class-maq', accountCode: '4.1', cProd: 'MAQ-1', costCents: 85000, qty: 1 }];
    (sourceProvenanceRepo.findSourcesByEntry as jest.Mock).mockResolvedValueOnce([
      { sourceDocumentId: 'doc-1', sourceDocument: { id: 'doc-1', rawJson: JSON.stringify({ fixedAssetItems: items }) } },
    ]);

    const created = await service.redriveMissingDrafts(scope);

    expect(fixedAssetDraftCreator.createDraftFromPayable).toHaveBeenCalledWith(scope, payable, items, 'doc-1');
    expect(created).toBe(1);
  });

  it('sem SourceDocument (recognition ainda não postada) — pula o payable, 0 criado', async () => {
    const { service, payableRepo, fixedAssetDraftCreator, findEntryBySource } = build();
    const payable = { ...payableRow(), id: 'pay-asset', inventoryMultiItem: true };
    payableRepo.findAllActive.mockResolvedValueOnce([payable]);
    (findEntryBySource as jest.Mock).mockImplementationOnce(async () => null);

    const created = await service.redriveMissingDrafts(scope);

    expect(fixedAssetDraftCreator.createDraftFromPayable).not.toHaveBeenCalled();
    expect(created).toBe(0);
  });

  it('payable não-multiItem é ignorado (nunca tem itens de imobilizado)', async () => {
    const { service, payableRepo, fixedAssetDraftCreator } = build();
    payableRepo.findAllActive.mockResolvedValueOnce([payableRow({ inventoryMultiItem: false })]);

    const created = await service.redriveMissingDrafts(scope);

    expect(fixedAssetDraftCreator.createDraftFromPayable).not.toHaveBeenCalled();
    expect(created).toBe(0);
  });

  it('sem wiring (fixedAssetDraftCreator OU sourceProvenanceRepo ausente), devolve 0 sem lançar', async () => {
    const { service } = buildWithoutInventory();
    await expect(service.redriveMissingDrafts(scope)).resolves.toBe(0);
  });
});

describe('PayableService.cancelPayable — inventory purchase REVERSAL at original cost (D3(b)/D8)', () => {
  it('reverses the received stock (sourceId=payableId, distinct reversal key) then the ledger', async () => {
    const { service, inventoryService, reverseEntry, payableRepo } = build({
      findEntryBySource: (type) => (type === AP_PAYABLE_SOURCE_TYPE ? { id: 'rec-inv' } : null),
    });
    payableRepo.findByIdWithPayments.mockResolvedValueOnce({
      ...payableRow({ inventoryProductRef: 'prod-shampoo', inventoryQty: 10, expenseAccountId: null }),
      payments: [],
    });

    await service.cancelPayable(scope, 'pay-1', { unitId: 'unit-1', reversalDate: '2026-07-14', reason: 'devolução' } as never);

    expect(inventoryService.reverseStockForReceipt).toHaveBeenCalledTimes(1);
    const params = (inventoryService.reverseStockForReceipt.mock.calls[0] as unknown[])[1] as Record<string, unknown>;
    expect(params).toMatchObject({
      sourceType: INVENTORY_INBOUND_SOURCE_TYPE,
      sourceId: 'pay-1',
      reversalEventId: 'pay-1:cancel', // distinct from the receipt key (payableId)
    });
    // Ledger recognition still reversed (D 2.1.2 / C 1.1.6 at original cost).
    expect(reverseEntry).toHaveBeenCalledTimes(1);
  });

  it('F-PS1: drives the PHYSICAL counter-movement on cancel (best-effort, never blocks the cancel)', async () => {
    const { service, physicalStockSync, payableRepo } = build({
      findEntryBySource: (type) => (type === AP_PAYABLE_SOURCE_TYPE ? { id: 'rec-inv' } : null),
    });
    payableRepo.findByIdWithPayments.mockResolvedValueOnce({
      ...payableRow({ inventoryProductRef: 'prod-shampoo', inventoryQty: 10, expenseAccountId: null }),
      payments: [],
    });
    physicalStockSync.reversePurchaseInbound.mockRejectedValueOnce(new Error('physical boom'));

    await expect(
      service.cancelPayable(scope, 'pay-1', { unitId: 'unit-1', reversalDate: '2026-07-14' } as never),
    ).resolves.toBeTruthy();
    expect(physicalStockSync.reversePurchaseInbound).toHaveBeenCalledTimes(1);
    expect((physicalStockSync.reversePurchaseInbound.mock.calls[0] as unknown[])[1]).toMatchObject({
      payableId: 'pay-1',
    });
  });
});

describe('PayableService.reconcilePayables — inventory crash-recovery (Gap 2 / Gate 8)', () => {
  it('posts the missing 1.1.6 debit for an inventory payable (NOT skipped on expenseAccountId=null) and re-drives the INBOUND', async () => {
    const { service, payableRepo, postEntry, inventoryService } = build();
    payableRepo.findAllActive.mockResolvedValueOnce([
      payableRow({ id: 'pay-inv', status: 'OPEN', expenseAccountId: null, inventoryProductRef: 'prod-shampoo', inventoryQty: 10, amountCents: 30000n }),
    ]);
    // findEntryBySource returns null → recognition missing (the crash window).
    const out = await service.reconcilePayables(scope);

    expect(out.recognitionsPosted).toBe(1);
    const input = (postEntry.mock.calls[0] as unknown[])[1] as PostEntryInput;
    expect(input.sourceType).toBe(AP_PAYABLE_SOURCE_TYPE);
    expect(input.sourceId).toBe('pay-inv');
    // Debit lands on 1.1.6 (tie-out: the posted debit == amountCents == what Σ(1.1.6) will carry).
    expect(input.lines).toContainEqual({ accountCode: ESTOQUES_CODE, debitCents: 30000, creditCents: 0 });
    // INBOUND re-driven idempotently by read-first on payableId.
    expect(inventoryService.receiveStock).toHaveBeenCalledTimes(1);
    const params = (inventoryService.receiveStock.mock.calls[0] as unknown[])[1] as Record<string, unknown>;
    expect(params).toMatchObject({ sourceId: 'pay-inv', totalValueCents: 30000, sourceType: INVENTORY_INBOUND_SOURCE_TYPE });
  });
});

/**
 * BE-INCR-SUBLEDGER-FILTERS — a COSTURA serviço→repo. O teste de integração dirige o repositório e
 * pula esta camada; sem o caso abaixo, apagar o repasse de um filtro em `listPayables` deixa tsc,
 * unit e integração TODOS verdes (sonda do review independente). É a forma canônica do
 * "param aceito-e-ignorado": `?q=Aluguel` devolveria a lista inteira.
 */
describe('PayableService.listPayables — repasse de filtros (BE-INCR-SUBLEDGER-FILTERS)', () => {
  const query = {
    unitId: 'unit-1',
    status: 'OPEN' as const,
    counterpartyId: 'cp-1',
    dueFrom: '2026-03-01',
    dueTo: '2026-03-31',
    q: 'aluguel',
    overdue: true,
    page: 2,
    limit: 25,
  };

  it('entrega TODOS os filtros do DTO ao repositório, e converte page→skip', async () => {
    const { service, payableRepo } = build();
    await service.listPayables(scope, query);

    expect(payableRepo.findManyByUnit).toHaveBeenCalledTimes(1);
    const [recebeuScope, params] = payableRepo.findManyByUnit.mock.calls[0] as unknown[];
    expect(recebeuScope).toBe(scope);
    expect(params).toEqual({
      status: 'OPEN',
      counterpartyId: 'cp-1',
      dueFrom: '2026-03-01',
      dueTo: '2026-03-31',
      q: 'aluguel',
      overdue: true,
      skip: 25, // (page 2 - 1) * limit 25
      limit: 25,
    });
  });

  it('não inventa filtro quando a query só tem o obrigatório', async () => {
    const { service, payableRepo } = build();
    await service.listPayables(scope, { unitId: 'unit-1', page: 1, limit: 50 } as never);

    const params = (payableRepo.findManyByUnit.mock.calls[0] as unknown[])[1] as Record<string, unknown>;
    for (const chave of ['status', 'counterpartyId', 'dueFrom', 'dueTo', 'q']) {
      expect(params[chave]).toBeUndefined();
    }
  });
});

/**
 * TESTE-GUARDA — review do PR #267, achado C1/C2 (sessao-instrumentacao 2026-09-03, fork (a) do dono).
 *
 * LAC-E (F-E2, #259) e F-D2 entraram em `main` DEPOIS da tag nfe-fase-b-preserved; o rebase textual
 * passou limpo, mas os dois gates só conhecem o par single-SKU (`inventoryProductRef`/`inventoryQty`).
 * No modo multi-item esses campos são `undefined` POR DESENHO do DTO — então o gate valida
 * `undefined` (rejeita "Produto 'undefined'" ou passa por coincidência via findFirst id=undefined) e
 * NENHUM `inventoryItems[].productRef` é conferido; o espelho físico recebe productRef/qty undefined.
 * Comportamento esperado (fork (a)): LAC-E roda por item agregado, F-D2 é dirigido por item agregado.
 */
describe('PayableService.createPayable — multi-item × gates pós-fork (PR #267 C1/C2, fork (a))', () => {
  const multiDto = {
    unitId: 'unit-1', supplierName: 'ACME', documentNumber: 'CHAVE-44', description: 'NF-e compra',
    issueDate: '2026-06-10', dueDate: '2026-07-10', amountCents: 19333,
    inventoryMultiItem: true,
    inventoryItems: [
      { productRef: 'prod-shamp', qty: 10, valueCents: 10545, description: 'Shampoo' },
      { productRef: 'prod-shamp', qty: 5, valueCents: 5272, description: 'Shampoo (2ª linha)' },
      { productRef: 'prod-masc', qty: 3, valueCents: 3516, description: 'Máscara' },
    ],
  };

  it('LAC-E por item: productExists é chamado com CADA productRef agregado, nunca com undefined, e o item inexistente é rejeitado pelo nome', async () => {
    const { service, productRefLookup } = build();
    (productRefLookup.productExists as jest.Mock).mockImplementation(async (_s: unknown, ref: string) => ref !== 'prod-masc');

    const attempt = service.createPayable(scope, multiDto as never);
    // Só 'prod-masc' não existe → a compra inteira é rejeitada citando o item (fail-loud, como no single-SKU).
    await expect(attempt).rejects.toThrow(/prod-masc/);

    const checked = productRefLookup.productExists.mock.calls.map((c) => (c as unknown[])[1]);
    expect(checked).toEqual(['prod-shamp', 'prod-masc']); // hoje: [undefined]
  });

  it('F-D2 por item: recordPurchaseInbound é dirigido por SKU agregado com productRef/qty reais, nunca undefined', async () => {
    const { service, physicalStockSync } = build();
    await service.createPayable(scope, multiDto as never);

    const driven = physicalStockSync.recordPurchaseInbound.mock.calls.map(
      (c) => (c as unknown[])[1] as { productRef: string; qty: number; totalValueCents: number },
    );
    expect(driven.map((d) => [d.productRef, d.qty, d.totalValueCents])).toEqual([
      ['prod-shamp', 15, 15817],
      ['prod-masc', 3, 3516],
    ]); // hoje: [[undefined, undefined, 19333]]
  });
});

// ── ITEM-DESTINATION (BRIEF itens 10–13, F-ID-3 a / F-ID-5 a): insumoItems → despesa na entrada ─────────
describe('PayableService.createPayable — insumoItems (ITEM-DESTINATION)', () => {
  const insumoAcc = expenseAcc({ id: 'acc-insumo', code: '4.1.9', name: 'Insumos do serviço' });
  const icmsAcc = expenseAcc({ id: 'acc-icms', code: '1.1.8', name: 'ICMS a Recuperar', nature: 'Asset' });
  const byId = (accs: Account[]) => async (_s: unknown, id: string) => accs.find((a) => a.id === id) ?? null;
  const mistaDto = {
    unitId: 'unit-1', supplierName: 'ACME', documentNumber: 'CHAVE-INSUMO', description: 'NF-e mista',
    issueDate: '2026-06-10', dueDate: '2026-07-10', amountCents: 10000,
    inventoryMultiItem: true,
    inventoryItems: [{ productRef: 'prod-revenda', qty: 1, valueCents: 5000 }],
    insumoItems: [{ accountId: 'acc-insumo', productRef: 'prod-tinta', cProd: 'T1', nItem: 2, costCents: 4000 }],
    recoverableTaxLines: [{ accountId: 'acc-icms', amountCents: 1000, kind: 'ICMS' }],
  };

  it('item 10 — nota mista: D 1.1.6 + D despesa de insumo + D a recuperar / C 2.1.2 = bruto; 1 INBOUND e 1 movimento físico', async () => {
    const { service, postEntry, accountRepo, inventoryService, physicalStockSync } = build();
    accountRepo.findById.mockImplementation(byId([insumoAcc, icmsAcc]) as never);
    await service.createPayable(scope, CreatePayableSchema.parse(mistaDto));

    const input = (postEntry.mock.calls[0] as unknown[])[1] as PostEntryInput;
    expect(input.lines).toEqual([
      { accountCode: ESTOQUES_CODE, debitCents: 5000, creditCents: 0 },
      { accountCode: '1.1.8', debitCents: 1000, creditCents: 0 },
      { accountCode: '4.1.9', debitCents: 4000, creditCents: 0 },
      { accountCode: FORNECEDORES_A_PAGAR_CODE, debitCents: 0, creditCents: 10000 },
    ]);
    expect(inventoryService.receiveStock).toHaveBeenCalledTimes(1);
    expect((inventoryService.receiveStock.mock.calls[0] as unknown[])[1]).toMatchObject({ productRef: 'prod-revenda' });
    expect(physicalStockSync.recordPurchaseInbound).toHaveBeenCalledTimes(1);
  });

  it('item 10 — nota 100% insumo: só D despesa / C 2.1.2; nenhum StockMovement, nenhum físico, catálogo não consultado', async () => {
    const { service, postEntry, accountRepo, inventoryService, physicalStockSync, productRefLookup } = build();
    accountRepo.findById.mockImplementation(byId([insumoAcc]) as never);
    await service.createPayable(scope, CreatePayableSchema.parse({
      ...mistaDto, amountCents: 4000, inventoryItems: undefined, recoverableTaxLines: undefined,
    }));
    const input = (postEntry.mock.calls[0] as unknown[])[1] as PostEntryInput;
    expect(input.lines).toEqual([
      { accountCode: '4.1.9', debitCents: 4000, creditCents: 0 },
      { accountCode: FORNECEDORES_A_PAGAR_CODE, debitCents: 0, creditCents: 4000 },
    ]);
    expect(inventoryService.receiveStock).not.toHaveBeenCalled();
    expect(physicalStockSync.recordPurchaseInbound).not.toHaveBeenCalled();
    expect(productRefLookup.productExists).not.toHaveBeenCalled();
  });

  it('item 10 — 2 itens de insumo na MESMA conta → 1 linha somada', async () => {
    const { service, postEntry, accountRepo } = build();
    accountRepo.findById.mockImplementation(byId([insumoAcc]) as never);
    await service.createPayable(scope, CreatePayableSchema.parse({
      ...mistaDto, amountCents: 7000, inventoryItems: undefined, recoverableTaxLines: undefined,
      insumoItems: [mistaDto.insumoItems[0], { ...mistaDto.insumoItems[0], cProd: 'T2', nItem: 3, costCents: 3000 }],
    }));
    const input = (postEntry.mock.calls[0] as unknown[])[1] as PostEntryInput;
    expect(input.lines.filter((l) => l.accountCode === '4.1.9')).toEqual([{ accountCode: '4.1.9', debitCents: 7000, creditCents: 0 }]);
  });

  it.each([
    ['inexistente no escopo', [] as Account[], /não existe/],
    ['de ATIVO', [expenseAcc({ id: 'acc-insumo', code: '1.1.3.01', nature: 'Asset' })], /nature=Expense/],
    ['sintética (não folha)', [expenseAcc({ id: 'acc-insumo', acceptsEntries: false })], /analítica/],
  ])('item 11 (defesa em profundidade) — conta de insumo %s → 400, nada é criado', async (_n, accs, msg) => {
    const { service, accountRepo, payableRepo, postEntry } = build();
    accountRepo.findById.mockImplementation(byId(accs) as never);
    const dto = CreatePayableSchema.parse({ ...mistaDto, recoverableTaxLines: undefined, amountCents: 9000 });
    await expect(service.createPayable(scope, dto)).rejects.toThrow(msg);
    expect(payableRepo.create).not.toHaveBeenCalled();
    expect(postEntry).not.toHaveBeenCalled();
  });

  it('item 13 — payable.created carrega insumoCents (string); 0 quando não há insumo', async () => {
    const { service, accountRepo, auditService } = build();
    accountRepo.findById.mockImplementation(byId([insumoAcc, icmsAcc]) as never);
    await service.createPayable(scope, CreatePayableSchema.parse(mistaDto));
    const created = (svc: { auditService: { append: jest.Mock } }) =>
      (svc.auditService.append.mock.calls.map((c) => (c as unknown[])[2] as { eventType: string; payload: Record<string, string> })
        .find((e) => e.eventType === 'payable.created'))!.payload;
    const payload = created({ auditService });
    expect(payload.insumoCents).toBe('4000');

    const plain = build();
    await plain.service.createPayable(scope, createDto as never);
    const p2 = created(plain);
    expect(p2.insumoCents).toBe('0');
  });

  // Review #461 (achado 2): `reversePurchaseInbound` é por payable — esta chamada única NÃO distingue "1 Out" de
  // "2 Outs" no físico; quem segura isso é o lado da criação (insumo nunca chama recordPurchaseInbound, item 10).
  it('item 12 — cancelar nota com insumo: estorna o entry inteiro (1 reverseEntry) e dispara 1 estorno de estoque e 1 do físico por payable', async () => {
    const { service, reverseEntry, payableRepo, physicalStockSync, inventoryService } = build({
      findEntryBySource: (type) => (type === AP_PAYABLE_SOURCE_TYPE ? { id: 'entry-rec' } : null),
    });
    payableRepo.findByIdWithPayments.mockResolvedValue({ ...payableRow({ inventoryMultiItem: true, expenseAccountId: null } as Partial<Payable>), payments: [] } as never);
    await service.cancelPayable(scope, 'pay-1', { unitId: 'unit-1', reversalDate: '2026-06-20', reason: 'erro' } as never);
    expect(reverseEntry).toHaveBeenCalledTimes(1);
    expect((reverseEntry.mock.calls[0] as unknown[])[1]).toMatchObject({ lancamentoId: 'entry-rec' });
    expect(inventoryService.reverseStockForReceipt).toHaveBeenCalledTimes(1);
    expect(physicalStockSync.reversePurchaseInbound).toHaveBeenCalledTimes(1);
  });
});

// ── C8 emenda 3.2 P1 (BE-INCR-FIXED-ASSETS-EMENDA-3-2-brief.md E2–E8): imobilizado direto na despesa (IN RFB 1.700 art. 120) ──
describe('PayableService.createPayable — fixedAssetItems EXPENSE (C8 emenda 3.2)', () => {
  const despesa = expenseAcc({ id: 'acc-desp', code: '4.2.7', name: 'Bens de pequeno valor' });
  const comDespesa = (accountRepo: { findById: jest.Mock }) =>
    accountRepo.findById.mockImplementation((async (_s: unknown, id: string) => (id === 'acc-desp' ? despesa : expenseAcc())) as never);
  const expenseItem = { treatment: 'EXPENSE', expenseAccountId: 'acc-desp', cProd: 'CAD-1', costCents: 270000, ncm: '9401.71', qty: 3, nItem: 2 };
  const capitalizeItem = { classId: 'class-maq', cProd: 'MAQ-1', costCents: 85000, ncm: '8452.10', qty: 1, nItem: 1 };
  const dto = (items: object[], amountCents: number) =>
    CreatePayableSchema.parse({
      unitId: 'unit-1', supplierName: 'ACME', documentNumber: 'CHAVE-EXP', description: 'NF-e', issueDate: '2026-06-10',
      dueDate: '2026-07-10', amountCents, inventoryMultiItem: true, fixedAssetItems: items,
    });
  type AuditCall = [unknown, unknown, { eventType: string; payload: Record<string, unknown> }];
  const payableCreated = (append: jest.Mock) =>
    (append.mock.calls as unknown as AuditCall[]).map((c) => c[2]).find((e) => e.eventType === 'payable.created')!;

  it('E2/E5 — 3 cadeiras × R$ 900 (linha de R$ 2.700): elegível; debita a despesa no MESMO lançamento e NÃO rascunha', async () => {
    const { service, postEntry, accountRepo, fixedAssetDraftCreator, depreciationRateRepo } = build();
    comDespesa(accountRepo);
    await service.createPayable(scope, dto([expenseItem], 270000));
    const input = (postEntry.mock.calls[0] as unknown[])[1] as PostEntryInput;
    expect(input.lines).toEqual([
      { accountCode: '4.2.7', debitCents: 270000, creditCents: 0 },
      { accountCode: FORNECEDORES_A_PAGAR_CODE, debitCents: 0, creditCents: 270000 },
    ]);
    expect(fixedAssetDraftCreator.createDraftFromPayable).not.toHaveBeenCalled();
    // E3 (ii): item EXPENSE não resolve classe nem taxa — um NCM sem taxa não derruba a compra.
    expect(depreciationRateRepo.catalogo).not.toHaveBeenCalled();
  });

  it('E5 — rawJson guarda o item EXPENSE com treatment e unitário (trilha, PN CST 100/78 item 13)', async () => {
    const { service, postEntry, accountRepo } = build();
    comDespesa(accountRepo);
    await service.createPayable(scope, dto([capitalizeItem, expenseItem], 355000));
    const input = (postEntry.mock.calls[0] as unknown[])[1] as PostEntryInput;
    const parsed = JSON.parse(input.sourceDocument!.rawJson as string) as { fixedAssetItems: Record<string, unknown>[] };
    expect(parsed.fixedAssetItems[1]).toEqual({
      treatment: 'EXPENSE', accountCode: '4.2.7', cProd: 'CAD-1', sourceItemRef: '2', costCents: 270000, ncm: '9401.71', qty: 3, unitCostCents: '90000',
    });
    expect(input.lines).toEqual([
      { accountCode: '4.1', debitCents: 85000, creditCents: 0 },
      { accountCode: '4.2.7', debitCents: 270000, creditCents: 0 },
      { accountCode: FORNECEDORES_A_PAGAR_CODE, debitCents: 0, creditCents: 355000 },
    ]);
  });

  it('E5 — nota com 1 CAPITALIZE + 1 EXPENSE: o rascunho recebe só o CAPITALIZE', async () => {
    const { service, accountRepo, fixedAssetDraftCreator } = build();
    comDespesa(accountRepo);
    await service.createPayable(scope, dto([capitalizeItem, expenseItem], 355000));
    const items = (fixedAssetDraftCreator.createDraftFromPayable.mock.calls[0] as unknown[])[2] as { cProd: string }[];
    expect(items.map((i) => i.cProd)).toEqual(['MAQ-1']);
  });

  it('E2 — 2 linhas somando R$ 2.000, cada uma ≤ R$ 1.200: ambas elegíveis (o limite é por unidade, nunca o total)', async () => {
    const { service, postEntry, accountRepo } = build();
    comDespesa(accountRepo);
    await service.createPayable(scope, dto([
      { ...expenseItem, cProd: 'A', costCents: 100000, qty: 1, nItem: 1 },
      { ...expenseItem, cProd: 'B', costCents: 100000, qty: 1, nItem: 2 },
    ], 200000));
    expect(postEntry).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['1 item × R$ 1.300', 130000, 1],
    ['borda 360001 / 3 → unitário 120001', 360001, 3],
  ])('E4 — %s sem vida útil ≤ 1 ano → 400 citando o art. 120, ANTES de qualquer efeito', async (_n, costCents, qty) => {
    const { service, postEntry, payableRepo, accountRepo } = build();
    comDespesa(accountRepo);
    await expect(service.createPayable(scope, dto([{ ...expenseItem, costCents, qty }], costCents))).rejects.toThrow(/art\. 120/);
    expect(payableRepo.create).not.toHaveBeenCalled();
    expect(postEntry).not.toHaveBeenCalled();
  });

  it('E2 — borda 360000 / 3 → unitário 120000 (= limite): elegível', async () => {
    const { service, postEntry, accountRepo } = build();
    comDespesa(accountRepo);
    await service.createPayable(scope, dto([{ ...expenseItem, costCents: 360000, qty: 3 }], 360000));
    expect(postEntry).toHaveBeenCalledTimes(1);
  });

  it('E4b — R$ 5.000 EXPENSE com usefulLifeUpToOneYear → aceito, sem rascunho; a declaração vai na trilha (E8)', async () => {
    const { service, accountRepo, auditService, fixedAssetDraftCreator } = build();
    comDespesa(accountRepo);
    await service.createPayable(scope, dto([{ ...expenseItem, costCents: 500000, qty: 1, usefulLifeUpToOneYear: true }], 500000));
    expect(fixedAssetDraftCreator.createDraftFromPayable).not.toHaveBeenCalled();
    expect(JSON.parse(payableCreated(auditService.append).payload.expensedFixedAssetItems as string)).toEqual([
      { sourceItemRef: '2', cProd: 'CAD-1', costCents: 500000, unitCostCents: '500000', usefulLifeUpToOneYear: true },
    ]);
  });

  it('E8 — sem item EXPENSE, o payload do payable.created NÃO ganha a chave (hash de evento antigo intacto)', async () => {
    const { service, auditService } = build();
    await service.createPayable(scope, dto([capitalizeItem], 85000));
    expect(payableCreated(auditService.append).payload).not.toHaveProperty('expensedFixedAssetItems');
  });

  it('E3 — a conta do item EXPENSE tem de ser folha de despesa do escopo (mesmo gate do expenseAccountId)', async () => {
    const { service, accountRepo, postEntry } = build();
    accountRepo.findById.mockImplementation((async () => expenseAcc({ id: 'acc-desp', code: '1.2.1', nature: 'Asset' })) as never);
    await expect(service.createPayable(scope, dto([expenseItem], 270000))).rejects.toThrow(ValidationError);
    expect(postEntry).not.toHaveBeenCalled();
  });
});

describe('PayableService.redriveMissingDrafts — item EXPENSE não é rascunhado (C8 emenda 3.2 E5)', () => {
  const run = async (items: object[]) => {
    const { service, payableRepo, fixedAssetDraftCreator, sourceProvenanceRepo, findEntryBySource } = build();
    payableRepo.findAllActive.mockResolvedValueOnce([{ ...payableRow(), id: 'pay-x', inventoryMultiItem: true }]);
    (findEntryBySource as jest.Mock).mockImplementationOnce(async () => ({ id: 'entry-x', date: new Date('2026-06-10') }));
    (sourceProvenanceRepo.findSourcesByEntry as jest.Mock).mockResolvedValueOnce([
      { sourceDocumentId: 'doc-x', sourceDocument: { id: 'doc-x', rawJson: JSON.stringify({ fixedAssetItems: items }) } },
    ]);
    await service.redriveMissingDrafts(scope);
    return fixedAssetDraftCreator.createDraftFromPayable;
  };
  const cap = { classId: 'class-maq', accountCode: '4.1', cProd: 'MAQ-1', sourceItemRef: '1', costCents: 85000, qty: 1, rateId: null, legalParameterId: 'p', annualRateBp: 1000 };
  const exp = { treatment: 'EXPENSE', accountCode: '4.2.7', cProd: 'CAD-1', sourceItemRef: '2', costCents: 270000, qty: 3, unitCostCents: '90000' };

  it('1 CAPITALIZE + 1 EXPENSE → o redrive rascunha só o CAPITALIZE', async () => {
    const creator = await run([cap, exp]);
    expect((creator.mock.calls[0] as unknown[])[2]).toEqual([cap]);
  });

  it('só EXPENSE → o creator nem é chamado', async () => {
    const creator = await run([exp]);
    expect(creator).not.toHaveBeenCalled();
  });

  it('JSON legado sem treatment = CAPITALIZE', async () => {
    const creator = await run([cap]);
    expect((creator.mock.calls[0] as unknown[])[2]).toEqual([cap]);
  });
});
