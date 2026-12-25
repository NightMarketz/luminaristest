import { ReceivableService } from '../ReceivableService';
import { ForbiddenError, MaxCentsExceededError, NotFoundError, ValidationError } from '../../../../lib/errors';
import { resolveAccountingScopeInternal } from '../../../platform/public/resolveAccountingScopeInternal';
import { CLIENTES_A_RECEBER_CODE } from '../../fixtures/ChartOfAccountsFixture';
import { AR_RECEIVABLE_SOURCE_TYPE, AR_RECEIPT_SOURCE_TYPE } from '../../models/Receivable.model';
import { COUNTERPARTY_NAME_MAX_LENGTH } from '../../models/Counterparty.model';
import { Prisma } from 'generated/prisma';
import type { Account, Receivable, ReceivableReceipt } from 'generated/prisma';
import type { PostEntryInput } from '../../dtos/PostingDto';

const scope = resolveAccountingScopeInternal({ userId: 'owner-1' }, 'unit-1');

function revenueAcc(over: Partial<Account> = {}): Account {
  return {
    id: 'rev-1', userId: 'owner-1', unitId: 'unit-1', code: '3.1', name: 'Receita de Serviços',
    nature: 'Revenue', acceptsEntries: true, createdAt: new Date(), updatedAt: new Date(),
    deletedAt: null, ...over,
  } as Account;
}

function receivableRow(over: Partial<Receivable> = {}): Receivable {
  return {
    id: 'rec-1', userId: 'owner-1', unitId: 'unit-1', customerName: 'Cliente XPTO', customerRef: null,
    documentNumber: 'FAT-100', description: 'Serviço faturado', issueDate: new Date('2026-06-10'),
    dueDate: new Date('2026-07-10'), amountCents: 50000, revenueAccountId: 'rev-1',
    receivedCents: 0, // BE-INCR-PARTIAL-SETTLEMENT: cache Σ receipts ACTIVE
    status: 'OPEN', createdById: 'owner-1', cancelledById: null, cancelReason: null,
    createdAt: new Date(), updatedAt: new Date(), deletedAt: null, ...over,
  } as Receivable;
}

function receiptRow(over: Partial<ReceivableReceipt> = {}): ReceivableReceipt {
  return {
    id: 'recp-1', userId: 'owner-1', unitId: 'unit-1', receivableId: 'rec-1', amountCents: 50000,
    method: 'Pix', receivedAt: new Date('2026-07-05'), receivedByUserId: 'owner-1', status: 'ACTIVE',
    entryId: null, createdAt: new Date(), updatedAt: new Date(), ...over,
  } as ReceivableReceipt;
}

interface Opts {
  canManage?: boolean;
  canRead?: boolean;
  claimResults?: number[]; // successive claimForReceipt return values
  markResults?: number[]; // successive finalizeIfReceiving (RECEIVING→RECEIVED|PARTIALLY_RECEIVED CAS) return values
  releaseResults?: number[]; // successive releaseSettlement return values (0 = in flight / breach)
  findEntryBySource?: (type: string, id: string) => unknown;
  revenueAccount?: Account | null;
  counterparty?: { id: string; userId: string; unitId: string; type: string } | null;
  counterpartyByName?: { id: string; userId: string; unitId: string; type: string } | null;
  canManageCounterparty?: boolean;
  liveCharges?: Array<{ id: string; status: string; kind: string; amountCents: bigint } | null>; // successive findLiveByReceivable results (F5 PR-2, P2-13)
}

function build(opts: Opts = {}) {
  let entrySeq = 0;
  const postEntry = jest.fn(async (_s: unknown, input: PostEntryInput) => ({ id: `entry-${++entrySeq}`, ...input }));
  const reverseEntry = jest.fn(async (_s: unknown, input: { lancamentoId: string; reversalPostingDate: string }) => ({
    reversal: { id: `rev-${input.lancamentoId}`, date: new Date(input.reversalPostingDate) },
    original: { id: input.lancamentoId },
  }));
  const findEntryBySource = jest.fn(async (_s: unknown, type: string, id: string) =>
    (opts.findEntryBySource ? opts.findEntryBySource(type, id) : null),
  );

  const claimResults = [...(opts.claimResults ?? [1])];
  const claimForReceipt = jest.fn(async () => (claimResults.length ? claimResults.shift()! : 1));
  const markResults = [...(opts.markResults ?? [])];
  const finalizeIfReceiving = jest.fn(async () => (markResults.length ? markResults.shift()! : 1));
  const releaseResults = [...(opts.releaseResults ?? [])];
  const releaseSettlement = jest.fn(async () => (releaseResults.length ? releaseResults.shift()! : 1));

  const createdReceipts: ReceivableReceipt[] = [];
  const receivableRepo = {
    create: jest.fn(async (data: Record<string, unknown>) => receivableRow({ id: 'rec-new', ...data } as Partial<Receivable>)),
    findById: jest.fn(async () => receivableRow()),
    findByIdWithReceipts: jest.fn(async () => ({ ...receivableRow(), receipts: [] })),
    findManyByUnit: jest.fn(async () => ({ receivables: [], total: 0 })),
    findAllActive: jest.fn(async () => [] as Receivable[]),
    claimForReceipt,
    finalizeIfReceiving,
    releaseSettlement,
    releaseClaim: jest.fn(async () => 1),
    resolveRevertedClaim: jest.fn(async () => 1),
    updateReceivable: jest.fn(async (_s, id: string, data: Record<string, unknown>) => receivableRow({ id, ...data } as Partial<Receivable>)),
    createReceipt: jest.fn(async (data: Record<string, unknown>) => {
      const r = receiptRow({ id: `recp-${createdReceipts.length + 1}`, ...data } as Partial<ReceivableReceipt>);
      createdReceipts.push(r);
      return r;
    }),
    findReceiptById: jest.fn(async () => receiptRow()),
    cancelReceiptIfActive: jest.fn(async () => 1), // review #307 F8
    findActiveReceipt: jest.fn(async () => null),
    findAllActiveReceipts: jest.fn(async () => [] as ReceivableReceipt[]),
    updateReceipt: jest.fn(async (_s, id: string, data: Record<string, unknown>) => receiptRow({ id, ...data } as Partial<ReceivableReceipt>)),
    runTransaction: jest.fn(async (fn: (tx: unknown) => Promise<unknown>) => fn({})),
  };
  const accountRepo = {
    findById: jest.fn(async () => (opts.revenueAccount === undefined ? revenueAcc() : opts.revenueAccount)),
  };
  const auditService = { append: jest.fn(async () => undefined) };
  const policy = {
    canManageReceivable: () => opts.canManage ?? true,
    canReadReceivable: () => opts.canRead ?? true,
    // A cunhagem implícita ESCREVE no catálogo — logo passa pela policy do catálogo, não pela do AR.
    canManageCounterparty: () => opts.canManageCounterparty ?? true,
  };
  // Default: a CUSTOMER counterparty in THIS scope. `null` simulates a cross-scope/absent id.
  const defaultCp = { id: 'cp-cus', userId: 'owner-1', unitId: 'unit-1', type: 'CUSTOMER' };
  const counterpartyRepo = {
    findById: jest.fn(async () => (opts.counterparty === undefined ? defaultCp : opts.counterparty)),
    // SEC-A1-5 find-or-create: `byName` undefined = catalog miss (⇒ mint); a row = hit (⇒ reuse).
    findByName: jest.fn(async () => opts.counterpartyByName ?? null),
    create: jest.fn(async (data: Record<string, unknown>) => ({ id: 'cp-minted', ref: null, ...data })),
  };

  const liveCharges = [...(opts.liveCharges ?? [])];
  const collectionChargeRepo = { findLiveByReceivable: jest.fn(async () => (liveCharges.length ? liveCharges.shift()! : null)) };
  const service = new ReceivableService(
    receivableRepo as never,
    accountRepo as never,
    { postEntry, reverseEntry, findEntryBySource } as never,
    auditService as never,
    policy as never,
    counterpartyRepo as never,
    collectionChargeRepo as never,
  );
  return { service, collectionChargeRepo, receivableRepo, accountRepo, auditService, postEntry, reverseEntry, findEntryBySource, counterpartyRepo };
}

const createDto = {
  unitId: 'unit-1', customerName: 'Cliente XPTO', documentNumber: 'FAT-100', description: 'Serviço faturado',
  issueDate: '2026-06-10', dueDate: '2026-07-10', amountCents: 50000, revenueAccountId: 'rev-1',
};
const receiveDto = { unitId: 'unit-1', method: 'Pix', receivedAt: '2026-07-05', amountCents: 50000 };

describe('ReceivableService.createReceivable — recognition (D2)', () => {
  it('books D 1.1.5 / C revenueAccount keyed sourceType=ar.receivable, sourceId=receivableId', async () => {
    const { service, postEntry } = build();
    await service.createReceivable(scope, createDto as never);

    expect(postEntry).toHaveBeenCalledTimes(1);
    const input = (postEntry.mock.calls[0] as unknown[])[1] as PostEntryInput;
    expect(input.sourceType).toBe(AR_RECEIVABLE_SOURCE_TYPE);
    expect(input.sourceId).toBe('rec-new'); // receivableId, never a fabricated key
    expect(input.date).toBe('2026-06-10'); // competência = issueDate
    // Recognition: debit the dedicated control account 1.1.5, credit revenue 3.1 (inverted from AP).
    expect(input.lines).toContainEqual({ accountCode: CLIENTES_A_RECEBER_CODE, debitCents: 50000, creditCents: 0 });
    expect(input.lines).toContainEqual({ accountCode: '3.1', debitCents: 0, creditCents: 50000 });
    // Provenance seam (D6/F4): the fatura flows into sourceDocument.
    expect(input.sourceDocument?.externalRef).toBe('FAT-100');
    expect(input.sourceDocument?.documentDate).toBe('2026-06-10');
  });

  it('rejects a non-Revenue contrapartida (gate D4)', async () => {
    const { service } = build({ revenueAccount: revenueAcc({ nature: 'Asset' }) });
    await expect(service.createReceivable(scope, createDto as never)).rejects.toBeInstanceOf(ValidationError);
  });

  it('rejects a synthetic (non-leaf) revenue account', async () => {
    const { service } = build({ revenueAccount: revenueAcc({ acceptsEntries: false }) });
    await expect(service.createReceivable(scope, createDto as never)).rejects.toBeInstanceOf(ValidationError);
  });

  it('compensates the row (soft-delete + rename) when the recognition posting fails', async () => {
    const { service, postEntry, receivableRepo } = build();
    postEntry.mockRejectedValueOnce(new Error('period closed'));
    await expect(service.createReceivable(scope, createDto as never)).rejects.toThrow('period closed');
    const comp = receivableRepo.updateReceivable.mock.calls.at(-1)![2] as Record<string, unknown>;
    expect(comp.status).toBe('CANCELLED');
    expect(comp.deletedAt).toBeInstanceOf(Date);
    expect(comp.documentNumber).toBe('deleted:rec-new:FAT-100');
  });

  it('forbids without canManageReceivable', async () => {
    const { service } = build({ canManage: false });
    await expect(service.createReceivable(scope, createDto as never)).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe('ReceivableService.createReceivable — counterparty link (INCR-COUNTERPARTY / SEC-A1-1)', () => {
  const dtoWithCp = { ...createDto, counterpartyId: 'cp-cus' };

  it('resolves counterpartyId RE-SCOPED and persists it on the row', async () => {
    const { service, receivableRepo, counterpartyRepo } = build();
    await service.createReceivable(scope, dtoWithCp as never);
    // Carries the tx too — SEC-A1-5 moved the resolution inside tx1.
    expect(counterpartyRepo.findById).toHaveBeenCalledWith(scope, 'cp-cus', expect.anything());
    const created = receivableRepo.create.mock.calls[0]![0] as Record<string, unknown>;
    expect(created.counterpartyId).toBe('cp-cus');
    expect(created.customerName).toBe('Cliente XPTO'); // snapshot preserved alongside the FK
  });

  it('rejects a counterpartyId of ANOTHER scope (findById → null ⇒ ValidationError, IDOR #1)', async () => {
    const { service, receivableRepo } = build({ counterparty: null });
    await expect(service.createReceivable(scope, dtoWithCp as never)).rejects.toBeInstanceOf(ValidationError);
    expect(receivableRepo.create).not.toHaveBeenCalled();
  });

  it('rejects linking a receivable to a SUPPLIER counterparty', async () => {
    const { service } = build({ counterparty: { id: 'cp-sup', userId: 'owner-1', unitId: 'unit-1', type: 'SUPPLIER' } });
    await expect(service.createReceivable(scope, dtoWithCp as never)).rejects.toBeInstanceOf(ValidationError);
  });

  // ── SEC-A1-5 / F-NN1(a): the FK is NOT NULL, so "no counterpartyId" resolves from the name ──────

  it('mints the CUSTOMER identity from customerName when no counterpartyId is supplied (comp. 2)', async () => {
    const { service, receivableRepo, counterpartyRepo } = build();
    await service.createReceivable(scope, createDto as never);

    expect(counterpartyRepo.findById).not.toHaveBeenCalled(); // no id in the body ⇒ name path
    expect(counterpartyRepo.findByName).toHaveBeenCalledWith(scope, 'CUSTOMER', 'Cliente XPTO', expect.anything());
    const minted = counterpartyRepo.create.mock.calls[0]![0] as Record<string, unknown>;
    expect(minted).toMatchObject({ type: 'CUSTOMER', name: 'Cliente XPTO', ref: null });
    const created = receivableRepo.create.mock.calls[0]![0] as Record<string, unknown>;
    expect(created.counterpartyId).toBe('cp-minted'); // NEVER null
    expect(created.customerName).toBe('Cliente XPTO'); // snapshot preserved alongside the FK
  });

  it('reuses the existing CUSTOMER of the same name instead of minting a duplicate (comp. 3)', async () => {
    const existing = { id: 'cp-existing', userId: 'owner-1', unitId: 'unit-1', type: 'CUSTOMER' };
    const { service, receivableRepo, counterpartyRepo } = build({ counterpartyByName: existing });
    await service.createReceivable(scope, createDto as never);

    expect(counterpartyRepo.create).not.toHaveBeenCalled();
    const created = receivableRepo.create.mock.calls[0]![0] as Record<string, unknown>;
    expect(created.counterpartyId).toBe('cp-existing');
  });

  it('emits counterparty.created for the implicit mint, in the SAME tx (T8 + comp. 7)', async () => {
    const { service, receivableRepo, counterpartyRepo, auditService } = build();
    await service.createReceivable(scope, createDto as never);

    const mintTx = (counterpartyRepo.create.mock.calls as unknown as unknown[][])[0]![1];
    const rowTx = (receivableRepo.create.mock.calls as unknown as unknown[][])[0]![1];
    expect(mintTx).toBe(rowTx); // ACC-012 — mint and row roll back together

    const mintAudit = (auditService.append.mock.calls as unknown as unknown[][]).find(
      (c) => (c[2] as { eventType: string }).eventType === 'counterparty.created',
    );
    expect(mintAudit).toBeDefined();
    expect(mintAudit![0]).toBe(rowTx); // append(tx, scope, event)
  });

  // ── Achado C do review independente: espelho do AP. `customerName` não tem `.max`
  // (ReceivableDto.ts:45), então a cunhagem escapava do limite do catálogo e da policy dele.

  const nomeLongo = 'X'.repeat(COUNTERPARTY_NAME_MAX_LENGTH + 1);

  it('recusa cunhar contraparte com nome acima do limite do catálogo (achado C)', async () => {
    const { service, receivableRepo, counterpartyRepo } = build();

    await expect(
      service.createReceivable(scope, { ...createDto, customerName: nomeLongo } as never),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(counterpartyRepo.create).not.toHaveBeenCalled();
    expect(receivableRepo.create).not.toHaveBeenCalled();
  });

  it('exige canManageCounterparty para cunhar — não basta canManageReceivable (achado C)', async () => {
    const { service, counterpartyRepo, receivableRepo } = build({ canManageCounterparty: false });

    await expect(service.createReceivable(scope, createDto as never)).rejects.toBeInstanceOf(ForbiddenError);
    expect(counterpartyRepo.create).not.toHaveBeenCalled();
    expect(receivableRepo.create).not.toHaveBeenCalled();
  });

  it('CONTROLE: sem canManageCounterparty mas com id explícito, o receivable passa (a guarda é da ESCRITA)', async () => {
    const { service, receivableRepo } = build({ canManageCounterparty: false });

    await service.createReceivable(scope, dtoWithCp as never);

    const created = receivableRepo.create.mock.calls[0]![0] as Record<string, unknown>;
    expect(created.counterpartyId).toBe('cp-cus');
  });

  it('adopts the racer counterparty on P2002 instead of failing the receivable (comp. 8)', async () => {
    const { service, receivableRepo, counterpartyRepo } = build();
    counterpartyRepo.create.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('unique', { code: 'P2002', clientVersion: 'x' }),
    );
    counterpartyRepo.findByName
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 'cp-racer', userId: 'owner-1', unitId: 'unit-1', type: 'CUSTOMER' });

    await service.createReceivable(scope, createDto as never);

    const created = receivableRepo.create.mock.calls[0]![0] as Record<string, unknown>;
    expect(created.counterpartyId).toBe('cp-racer');
  });
});

describe('ReceivableService.registerReceipt — receipt (D2/D3/D4)', () => {
  it('books D method-account / C 1.1.5 keyed sourceType=ar.receipt, sourceId=receiptId (NOT receivableId)', async () => {
    const { service, postEntry } = build();
    await service.registerReceipt(scope, 'rec-1', receiveDto as never);

    const input = (postEntry.mock.calls[0] as unknown[])[1] as PostEntryInput;
    expect(input.sourceType).toBe(AR_RECEIPT_SOURCE_TYPE);
    expect(input.sourceId).toBe('recp-1'); // receiptId — the whole point of D3
    expect(input.sourceId).not.toBe('rec-1');
    expect(input.date).toBe('2026-07-05'); // data efetiva do crédito
    // Receipt: debit Banco (Pix), credit the control account 1.1.5 (inverted from AP).
    expect(input.lines).toContainEqual({ accountCode: '1.1.1.01', debitCents: 50000, creditCents: 0 }); // Pix → Banco
    expect(input.lines).toContainEqual({ accountCode: CLIENTES_A_RECEBER_CODE, debitCents: 0, creditCents: 50000 });
  });

  it('Cash debits Caixa 1.1.3; unknown method REJECTS (closed map, D2)', async () => {
    const cash = build();
    await cash.service.registerReceipt(scope, 'rec-1', { ...receiveDto, method: 'Cash' } as never);
    const input = (cash.postEntry.mock.calls[0] as unknown[])[1] as PostEntryInput;
    expect(input.lines).toContainEqual({ accountCode: '1.1.1.02', debitCents: 50000, creditCents: 0 });

    const bad = build();
    await expect(
      bad.service.registerReceipt(scope, 'rec-1', { ...receiveDto, method: 'Crypto' } as never),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(bad.postEntry).not.toHaveBeenCalled(); // rejected before any ledger write
  });

  it('TOCTOU: two parallel receipts → exactly one succeeds (claimForReceipt CAS)', async () => {
    const { service, postEntry, receivableRepo } = build({ claimResults: [1, 0] });
    const results = await Promise.allSettled([
      service.registerReceipt(scope, 'rec-1', receiveDto as never),
      service.registerReceipt(scope, 'rec-1', receiveDto as never),
    ]);
    const ok = results.filter((r) => r.status === 'fulfilled');
    const failed = results.filter((r) => r.status === 'rejected');
    expect(ok).toHaveLength(1);
    expect(failed).toHaveLength(1);
    expect((failed[0] as PromiseRejectedResult).reason).toBeInstanceOf(ValidationError);
    expect(postEntry).toHaveBeenCalledTimes(1);
    expect(receivableRepo.createReceipt).toHaveBeenCalledTimes(1);
  });

  // ── BE-INCR-PARTIAL-SETTLEMENT — MIRROR of PayableService (BRIEF itens 5, 6, 8) ──

  it('accepts a PARTIAL receipt (60%): sum-CAS gets (amountCents, novo) and the audit carries the balance after', async () => {
    const { service, receivableRepo, auditService, postEntry } = build();
    receivableRepo.findById.mockResolvedValueOnce(receivableRow({ status: 'PARTIALLY_RECEIVED', receivedCents: BigInt(30000) })); // re-read inside the finalize tx
    await service.registerReceipt(scope, 'rec-1', { ...receiveDto, amountCents: 30000 } as never);
    expect(receivableRepo.claimForReceipt).toHaveBeenCalledWith(scope, 'rec-1', 50000, 30000);
    const input = (postEntry.mock.calls[0] as unknown[])[1] as PostEntryInput;
    expect(input.lines).toContainEqual({ accountCode: CLIENTES_A_RECEBER_CODE, debitCents: 0, creditCents: 30000 });
    expect(receivableRepo.finalizeIfReceiving).toHaveBeenCalledWith(expect.anything(), 'rec-1', 50000, expect.anything());
    const evt = (auditService.append.mock.calls as unknown as Array<[unknown, unknown, { eventType: string; payload: Record<string, string> }]>)
      .find((c) => c[2].eventType === 'receivable.settlement_registered')!;
    expect(evt[2].payload).toMatchObject({ amountCents: '30000', receivedCentsAfter: '30000', remainingCents: '20000' });
  });

  it('rejects a receipt ABOVE the remaining balance before any CAS or ledger write', async () => {
    const { service, receivableRepo, postEntry } = build();
    receivableRepo.findByIdWithReceipts.mockResolvedValueOnce({ ...receivableRow({ status: 'PARTIALLY_RECEIVED', receivedCents: BigInt(30000) }), receipts: [] });
    await expect(
      service.registerReceipt(scope, 'rec-1', { ...receiveDto, amountCents: 22000 } as never),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(receivableRepo.claimForReceipt).not.toHaveBeenCalled();
    expect(postEntry).not.toHaveBeenCalled();
  });

  it('accepts a SECOND receipt on a PARTIALLY_RECEIVED receivable (guard pré-CAS — item 6)', async () => {
    const { service, receivableRepo, auditService } = build();
    receivableRepo.findByIdWithReceipts.mockResolvedValueOnce({ ...receivableRow({ status: 'PARTIALLY_RECEIVED', receivedCents: BigInt(30000) }), receipts: [] });
    receivableRepo.findById.mockResolvedValueOnce(receivableRow({ status: 'RECEIVED', receivedCents: BigInt(50000) })); // re-read inside the finalize tx
    await service.registerReceipt(scope, 'rec-1', { ...receiveDto, amountCents: 20000 } as never);
    expect(receivableRepo.claimForReceipt).toHaveBeenCalledWith(scope, 'rec-1', 50000, 20000);
    const evt = (auditService.append.mock.calls as unknown as Array<[unknown, unknown, { eventType: string; payload: Record<string, string> }]>)
      .find((c) => c[2].eventType === 'receivable.settlement_registered')!;
    expect(evt[2].payload).toMatchObject({ receivedCentsAfter: '50000', remainingCents: '0' });
  });

  it('reverting a claimed-but-unposted PARTIAL attempt gives the cents back and recomputes the status from the row RE-READ in the tx (review #307 F2)', async () => {
    const { service, receivableRepo, postEntry } = build();
    receivableRepo.findByIdWithReceipts.mockResolvedValueOnce({ ...receivableRow({ status: 'PARTIALLY_RECEIVED', receivedCents: BigInt(30000) }), receipts: [] });
    receivableRepo.findById.mockResolvedValueOnce(receivableRow({ status: 'RECEIVING', receivedCents: BigInt(30000) })); // after the decrement
    postEntry.mockRejectedValueOnce(new Error('period closed'));
    await expect(service.registerReceipt(scope, 'rec-1', { ...receiveDto, amountCents: 10000 } as never)).rejects.toThrow('period closed');
    expect(receivableRepo.releaseClaim).toHaveBeenCalledWith(scope, 'rec-1', 10000, expect.anything());
    expect(receivableRepo.resolveRevertedClaim).toHaveBeenLastCalledWith(scope, 'rec-1', 'PARTIALLY_RECEIVED', expect.anything());
  });

  it('SM F-01.2 / INV F-11.2: o revertClaim não devolve centavos nem grava status por escrita incondicional (só CAS sobre RECEIVING)', async () => {
    const { service, receivableRepo, postEntry } = build();
    receivableRepo.findByIdWithReceipts.mockResolvedValueOnce({ ...receivableRow({ status: 'PARTIALLY_RECEIVED', receivedCents: BigInt(30000) }), receipts: [] });
    receivableRepo.findById.mockResolvedValueOnce(receivableRow({ status: 'RECEIVING', receivedCents: BigInt(30000) }));
    postEntry.mockRejectedValueOnce(new Error('period closed'));
    await expect(service.registerReceipt(scope, 'rec-1', { ...receiveDto, amountCents: 10000 } as never)).rejects.toThrow('period closed');
    const unconditional = receivableRepo.updateReceivable.mock.calls
      .map((c) => c[2] as Record<string, unknown>)
      .filter((w) => 'receivedCents' in w || 'status' in w);
    expect(unconditional).toEqual([]);
  });

  it('rejects receiving a non-OPEN receivable', async () => {
    const { service, receivableRepo } = build();
    receivableRepo.findByIdWithReceipts.mockResolvedValueOnce({ ...receivableRow({ status: 'RECEIVED' }), receipts: [] });
    await expect(service.registerReceipt(scope, 'rec-1', receiveDto as never)).rejects.toBeInstanceOf(ValidationError);
  });

  it('does NOT revert the claim after a successful post (never revert over a booked ledger)', async () => {
    const { service, receivableRepo } = build();
    receivableRepo.runTransaction.mockRejectedValueOnce(new Error('finalize crash'));
    await expect(service.registerReceipt(scope, 'rec-1', receiveDto as never)).rejects.toThrow('finalize crash');
    const reverts = receivableRepo.updateReceivable.mock.calls.filter((c) => (c[2] as { status?: string }).status === 'OPEN');
    expect(reverts).toHaveLength(0);
  });

  it('emits receivable.settlement_registered exactly once on the happy path (CAS won)', async () => {
    const { service, auditService } = build(); // finalizeIfReceiving defaults to 1 (won)
    await service.registerReceipt(scope, 'rec-1', receiveDto as never);
    const calls = auditService.append.mock.calls as unknown as Array<[unknown, unknown, { eventType: string }]>;
    expect(calls.filter((c) => c[2].eventType === 'receivable.settlement_registered')).toHaveLength(1);
  });

  it('does NOT emit when a concurrent reconcile already finalized the receipt (CAS lost)', async () => {
    const { service, auditService } = build({ markResults: [0] }); // RECEIVING→RECEIVED CAS matched 0 rows
    await service.registerReceipt(scope, 'rec-1', receiveDto as never);
    const calls = auditService.append.mock.calls as unknown as Array<[unknown, unknown, { eventType: string }]>;
    expect(calls.filter((c) => c[2].eventType === 'receivable.settlement_registered')).toHaveLength(0);
  });
});

// TRIAGEM-AUDIT-2026-08-15 A2, fork (b) — MIRROR of the PayableService guard: the immutable audit
// chain must NEVER carry the customer name; the row description (FE/reports) keeps it.
describe('ReceivableService — auditDescription is PII-clean, description keeps the customer name (A2b)', () => {
  it('createReceivable: the recognition input carries an auditDescription without the customer name', async () => {
    const { service, postEntry } = build();
    await service.createReceivable(scope, createDto as never);

    const input = (postEntry.mock.calls[0] as unknown[])[1] as PostEntryInput;
    expect(input.description).toContain('Cliente XPTO');
    expect(input.auditDescription).toBeDefined();
    expect(input.auditDescription).not.toContain('Cliente XPTO');
  });

  it('registerReceipt: the receipt input carries an auditDescription without the customer name', async () => {
    const { service, postEntry } = build();
    await service.registerReceipt(scope, 'rec-1', receiveDto as never);

    const input = (postEntry.mock.calls[0] as unknown[])[1] as PostEntryInput;
    expect(input.description).toContain('Cliente XPTO');
    expect(input.auditDescription).toBeDefined();
    expect(input.auditDescription).not.toContain('Cliente XPTO');
  });
});

describe('ReceivableService.cancelReceivable — reverse recognition (F6/ACC-018/D3)', () => {
  it('reverses the recognition and renames the business key (rename-on-delete)', async () => {
    const { service, reverseEntry, receivableRepo } = build({
      findEntryBySource: (type) => (type === AR_RECEIVABLE_SOURCE_TYPE ? { id: 'rec-entry-1' } : null),
    });
    await service.cancelReceivable(scope, 'rec-1', { unitId: 'unit-1', reversalDate: '2026-07-14', reason: 'erro' } as never);

    expect(reverseEntry).toHaveBeenCalledTimes(1);
    expect((reverseEntry.mock.calls[0] as unknown[])[1]).toMatchObject({ lancamentoId: 'rec-entry-1', reversalPostingDate: '2026-07-14' });
    const upd = receivableRepo.updateReceivable.mock.calls.at(-1)![2] as Record<string, unknown>;
    expect(upd.status).toBe('CANCELLED');
    expect(upd.documentNumber).toBe('deleted:rec-1:FAT-100'); // frees the @@unique for a re-create
  });

  it('is idempotent when already cancelled', async () => {
    const { service, reverseEntry, receivableRepo } = build();
    receivableRepo.findByIdWithReceipts.mockResolvedValueOnce({ ...receivableRow({ status: 'CANCELLED' }), receipts: [] });
    await service.cancelReceivable(scope, 'rec-1', { unitId: 'unit-1', reversalDate: '2026-07-14' } as never);
    expect(reverseEntry).not.toHaveBeenCalled();
  });

  it('refuses to cancel a PARTIALLY_RECEIVED receivable with the dedicated message (ADR F-PS2 site 3 — BRIEF item 7)', async () => {
    const { service, receivableRepo } = build();
    receivableRepo.findByIdWithReceipts.mockResolvedValueOnce({ ...receivableRow({ status: 'PARTIALLY_RECEIVED', receivedCents: BigInt(30000) }), receipts: [] });
    await expect(
      service.cancelReceivable(scope, 'rec-1', { unitId: 'unit-1', reversalDate: '2026-07-14' } as never),
    ).rejects.toThrow('Desfaça as baixas ativas');
  });

  it('refuses to cancel a RECEIVED receivable (must undo the receipt first)', async () => {
    const { service, receivableRepo } = build();
    receivableRepo.findByIdWithReceipts.mockResolvedValueOnce({ ...receivableRow({ status: 'RECEIVED' }), receipts: [] });
    await expect(
      service.cancelReceivable(scope, 'rec-1', { unitId: 'unit-1', reversalDate: '2026-07-14' } as never),
    ).rejects.toBeInstanceOf(ValidationError);
  });
});

describe('ReceivableService.cancelReceivable — cobrança viva no provedor (F5 PR-2, P2-13; F5 a do dono, 10/10)', () => {
  const recognized = (type: string) => (type === AR_RECEIVABLE_SOURCE_TYPE ? { id: 'rec-entry-1' } : null);

  it('cobrança viva ⇒ 409 receivable_has_live_charge ANTES do estorno: reverseEntry e a escrita não rodam', async () => {
    const { service, reverseEntry, receivableRepo } = build({ findEntryBySource: recognized, liveCharges: [{ id: 'ch-1', status: 'PENDING', kind: 'PIX', amountCents: 10000n }] });
    await expect(
      service.cancelReceivable(scope, 'rec-1', { unitId: 'unit-1', reversalDate: '2026-07-14' } as never),
    ).rejects.toMatchObject({ statusCode: 409, errorCode: 'receivable_has_live_charge' });
    expect(reverseEntry).not.toHaveBeenCalled();
    expect(receivableRepo.updateReceivable).not.toHaveBeenCalled();
  });

  it('re-checa dentro da tx: cobrança criada entre o pré-cheque e a tx ⇒ 409 sem gravar CANCELLED', async () => {
    const { service, collectionChargeRepo, receivableRepo } = build({ findEntryBySource: recognized, liveCharges: [null, { id: 'ch-2', status: 'CREATING', kind: 'PIX', amountCents: 10000n }] });
    await expect(
      service.cancelReceivable(scope, 'rec-1', { unitId: 'unit-1', reversalDate: '2026-07-14' } as never),
    ).rejects.toMatchObject({ errorCode: 'receivable_has_live_charge' });
    expect(collectionChargeRepo.findLiveByReceivable).toHaveBeenCalledTimes(2);
    expect(receivableRepo.updateReceivable).not.toHaveBeenCalled();
  });
});

describe('ReceivableService.cancelReceipt — reverse receipt + reopen (net-zero on 1.1.5)', () => {
  it('reverses the receipt, cancels it, reopens the receivable', async () => {
    const { service, reverseEntry, receivableRepo } = build({
      findEntryBySource: (type) => (type === AR_RECEIPT_SOURCE_TYPE ? { id: 'set-1' } : null),
    });
    receivableRepo.findById
      .mockResolvedValueOnce(receivableRow({ status: 'RECEIVED', receivedCents: BigInt(50000) })) // pre-check (review #307 F1)
      .mockResolvedValueOnce(receivableRow({ status: 'RECEIVED', receivedCents: BigInt(0) })); // re-read after the release
    await service.cancelReceipt(scope, 'rec-1', 'recp-1', { unitId: 'unit-1', reversalDate: '2026-07-14' } as never);

    expect((reverseEntry.mock.calls[0] as unknown[])[1]).toMatchObject({ lancamentoId: 'set-1' });
    expect(receivableRepo.cancelReceiptIfActive).toHaveBeenCalledWith(scope, 'recp-1', expect.anything()); // F8
    expect(receivableRepo.releaseSettlement).toHaveBeenCalledWith(scope, 'rec-1', 50000, expect.anything());
    const receivableUpd = receivableRepo.updateReceivable.mock.calls.at(-1)![2] as Record<string, unknown>;
    expect(receivableUpd.status).toBe('OPEN'); // reopened
  });

  it('cancelling ONE receipt among N (the middle one) leaves the title PARTIALLY_RECEIVED (BRIEF item 9, mirror)', async () => {
    const { service, receivableRepo } = build({
      findEntryBySource: (type) => (type === AR_RECEIPT_SOURCE_TYPE ? { id: 'set-2' } : null),
    });
    receivableRepo.findReceiptById.mockResolvedValueOnce(receiptRow({ id: 'recp-2', amountCents: BigInt(15000) }));
    receivableRepo.findById
      .mockResolvedValueOnce(receivableRow({ status: 'RECEIVED', receivedCents: BigInt(50000) })) // pre-check
      .mockResolvedValueOnce(receivableRow({ status: 'RECEIVED', receivedCents: BigInt(35000) })); // re-read after the release
    await service.cancelReceipt(scope, 'rec-1', 'recp-2', { unitId: 'unit-1', reversalDate: '2026-07-14' } as never);
    expect(receivableRepo.releaseSettlement).toHaveBeenCalledWith(scope, 'rec-1', 15000, expect.anything());
    const receivableUpd = receivableRepo.updateReceivable.mock.calls.at(-1)![2] as Record<string, unknown>;
    expect(receivableUpd.status).toBe('PARTIALLY_RECEIVED');
  });

  it('a release CAS that returns 0 (invariant broken under a race) rejects after the pre-check passed', async () => {
    const { service, receivableRepo } = build({ releaseResults: [0] });
    receivableRepo.findById.mockResolvedValueOnce(receivableRow({ status: 'RECEIVED', receivedCents: BigInt(50000) })); // pre-check passes
    await expect(
      service.cancelReceipt(scope, 'rec-1', 'recp-1', { unitId: 'unit-1', reversalDate: '2026-07-14' } as never),
    ).rejects.toBeInstanceOf(ValidationError);
    const statusWrites = receivableRepo.updateReceivable.mock.calls.filter((c) => 'status' in (c[2] as object));
    expect(statusWrites).toHaveLength(0);
  });
});

describe('ReceivableService.reconcileReceivables — re-drive safety net (D4/ADR §6.2)', () => {
  it('re-posts a missing recognition for a live receivable', async () => {
    const { service, receivableRepo, postEntry } = build();
    receivableRepo.findAllActive.mockResolvedValueOnce([receivableRow({ id: 'rec-1', status: 'OPEN' })]);
    const out = await service.reconcileReceivables(scope);
    expect(out.recognitionsPosted).toBe(1);
    const input = (postEntry.mock.calls[0] as unknown[])[1] as PostEntryInput;
    expect(input.sourceType).toBe(AR_RECEIVABLE_SOURCE_TYPE);
    expect(input.sourceId).toBe('rec-1');
  });

  it('re-posts a missing receipt AND finalizes a RECEIVING receivable', async () => {
    const { service, receivableRepo, postEntry } = build();
    receivableRepo.findAllActiveReceipts.mockResolvedValueOnce([receiptRow({ id: 'recp-1', receivableId: 'rec-1' })]);
    receivableRepo.findById.mockResolvedValue(receivableRow({ id: 'rec-1', status: 'RECEIVING' }));
    const out = await service.reconcileReceivables(scope);
    expect(out.receiptsPosted).toBe(1);
    expect(out.finalized).toBe(1);
    const input = (postEntry.mock.calls[0] as unknown[])[1] as PostEntryInput;
    expect(input.sourceType).toBe(AR_RECEIPT_SOURCE_TYPE);
    expect(input.sourceId).toBe('recp-1');
    expect(receivableRepo.finalizeIfReceiving).toHaveBeenCalledWith(expect.anything(), 'rec-1', 50000, expect.anything());
  });

  it('does NOT emit (nor count) when the finalize CAS loses to a concurrent finalizer', async () => {
    const { service, receivableRepo, auditService } = build({
      markResults: [0],
      findEntryBySource: (type) => (type === AR_RECEIPT_SOURCE_TYPE ? { id: 'set-1' } : null),
    });
    receivableRepo.findAllActiveReceipts.mockResolvedValueOnce([receiptRow({ id: 'recp-1', receivableId: 'rec-1', entryId: null })]);
    receivableRepo.findById.mockResolvedValue(receivableRow({ id: 'rec-1', status: 'RECEIVING' }));
    const out = await service.reconcileReceivables(scope);

    expect(out.finalized).toBe(0);
    const calls = auditService.append.mock.calls as unknown as Array<[unknown, unknown, { eventType: string }]>;
    expect(calls.find((c) => c[2].eventType === 'receivable.settlement_registered')).toBeFalsy();
  });

  it('re-emits receivable.settlement_registered when finalizing a crash-stranded RECEIVING receivable', async () => {
    const { service, receivableRepo, auditService, postEntry } = build({
      findEntryBySource: (type) => (type === AR_RECEIPT_SOURCE_TYPE ? { id: 'set-1' } : null),
    });
    receivableRepo.findAllActiveReceipts.mockResolvedValueOnce([receiptRow({ id: 'recp-1', receivableId: 'rec-1', entryId: null })]);
    receivableRepo.findById.mockResolvedValue(receivableRow({ id: 'rec-1', status: 'RECEIVING' }));
    const out = await service.reconcileReceivables(scope);

    expect(postEntry).not.toHaveBeenCalled(); // receipt existed
    expect(out.finalized).toBe(1);
    const calls = auditService.append.mock.calls as unknown as Array<[unknown, unknown, { eventType: string; payload: Record<string, unknown> }]>;
    const evt = calls.find((c) => c[2].eventType === 'receivable.settlement_registered');
    expect(evt).toBeTruthy();
    expect(evt![2].payload).toMatchObject({ receivableId: 'rec-1', receiptId: 'recp-1', entryId: 'set-1' });
  });

  it('does NOT re-emit the domain audit for an already-finalized (RECEIVED + linked) receipt', async () => {
    const { service, receivableRepo, auditService } = build({
      findEntryBySource: (type) => (type === AR_RECEIPT_SOURCE_TYPE ? { id: 'set-1' } : null),
    });
    receivableRepo.findAllActiveReceipts.mockResolvedValueOnce([receiptRow({ id: 'recp-1', receivableId: 'rec-1', entryId: 'set-1' })]);
    receivableRepo.findById.mockResolvedValue(receivableRow({ id: 'rec-1', status: 'RECEIVED' }));
    const out = await service.reconcileReceivables(scope);

    expect(out.finalized).toBe(0);
    const calls = auditService.append.mock.calls as unknown as Array<[unknown, unknown, { eventType: string }]>;
    expect(calls.find((c) => c[2].eventType === 'receivable.settlement_registered')).toBeFalsy();
  });

  it('does NOT re-post when the recognition already exists (idempotent)', async () => {
    const { service, receivableRepo, postEntry } = build({
      findEntryBySource: (type) => (type === AR_RECEIVABLE_SOURCE_TYPE ? { id: 'rec-entry-1' } : null),
    });
    receivableRepo.findAllActive.mockResolvedValueOnce([receivableRow({ id: 'rec-1', status: 'OPEN' })]);
    const out = await service.reconcileReceivables(scope);
    expect(out.recognitionsPosted).toBe(0);
    expect(postEntry).not.toHaveBeenCalled();
  });

  it('skips cancelled receivables', async () => {
    const { service, receivableRepo, postEntry } = build();
    receivableRepo.findAllActive.mockResolvedValueOnce([receivableRow({ id: 'rec-x', status: 'CANCELLED' })]);
    const out = await service.reconcileReceivables(scope);
    expect(out.recognitionsPosted).toBe(0);
    expect(postEntry).not.toHaveBeenCalled();
  });
});

// TRIAGEM-AUDIT-2026-08-15 A4 — MIRROR of the PayableService guard: the base-class catch in
// reconcileReceivables swallowed every error into the same silent warn+continue. `failed`/`blocked`
// classify by the same SYNC_SKIP_ERROR_CODES discipline the sync bridges already use.
describe('ReceivableService.reconcileReceivables — failed vs blocked classification (A4)', () => {
  it('an UNEXPECTED recognition re-drive error is counted in `failed` (not silently 0)', async () => {
    const { service, receivableRepo, postEntry } = build();
    receivableRepo.findAllActive.mockResolvedValueOnce([receivableRow({ id: 'rec-1', status: 'OPEN' })]);
    postEntry.mockRejectedValueOnce(new Error('unexpected db outage'));
    const out = await service.reconcileReceivables(scope);
    expect(out.recognitionsPosted).toBe(0);
    expect(out.failed).toBe(1);
    expect(out.blocked ?? 0).toBe(0);
  });

  it('a deterministic MAX_CENTS_EXCEEDED recognition re-drive error is `blocked`, never `failed`', async () => {
    const { service, receivableRepo, postEntry } = build();
    receivableRepo.findAllActive.mockResolvedValueOnce([receivableRow({ id: 'rec-1', status: 'OPEN' })]);
    postEntry.mockRejectedValueOnce(new MaxCentsExceededError('3.1', 999999999, 1000000));
    const out = await service.reconcileReceivables(scope);
    expect(out.recognitionsPosted).toBe(0);
    expect(out.blocked).toBe(1);
    expect(out.failed ?? 0).toBe(0);
  });

  it('an UNEXPECTED receipt re-drive error is counted in `failed` (not silently 0)', async () => {
    const { service, receivableRepo, postEntry } = build();
    receivableRepo.findAllActiveReceipts.mockResolvedValueOnce([receiptRow({ id: 'recp-1', receivableId: 'rec-1' })]);
    postEntry.mockRejectedValueOnce(new Error('unexpected db outage'));
    const out = await service.reconcileReceivables(scope);
    expect(out.receiptsPosted).toBe(0);
    expect(out.failed).toBe(1);
    expect(out.blocked ?? 0).toBe(0);
  });
});

/**
 * BE-INCR-SUBLEDGER-FILTERS — costura serviço→repo, espelho do AP (F6). Mesma razão: a integração
 * dirige o repositório e pula esta camada.
 */
describe('ReceivableService.listReceivables — repasse de filtros (BE-INCR-SUBLEDGER-FILTERS)', () => {
  it('entrega TODOS os filtros do DTO ao repositório, e converte page→skip', async () => {
    const { service, receivableRepo } = build();
    await service.listReceivables(scope, {
      unitId: 'unit-1',
      status: 'OPEN' as const,
      counterpartyId: 'cp-1',
      dueFrom: '2026-03-01',
      dueTo: '2026-03-31',
      q: 'mensalidade',
      overdue: true,
      page: 2,
      limit: 25,
    });

    expect(receivableRepo.findManyByUnit).toHaveBeenCalledTimes(1);
    const [recebeuScope, params] = receivableRepo.findManyByUnit.mock.calls[0] as unknown[];
    expect(recebeuScope).toBe(scope);
    expect(params).toEqual({
      status: 'OPEN',
      counterpartyId: 'cp-1',
      dueFrom: '2026-03-01',
      dueTo: '2026-03-31',
      q: 'mensalidade',
      overdue: true,
      skip: 25,
      limit: 25,
    });
  });

  it('não inventa filtro quando a query só tem o obrigatório', async () => {
    const { service, receivableRepo } = build();
    await service.listReceivables(scope, { unitId: 'unit-1', page: 1, limit: 50 } as never);

    const params = (receivableRepo.findManyByUnit.mock.calls[0] as unknown[])[1] as Record<string, unknown>;
    for (const chave of ['status', 'counterpartyId', 'dueFrom', 'dueTo', 'q']) {
      expect(params[chave]).toBeUndefined();
    }
  });
});
