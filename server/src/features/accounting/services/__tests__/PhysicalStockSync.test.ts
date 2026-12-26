/**
 * DynamicTablePhysicalStockSync — espelho físico da compra (BE-INCR-PURCHASE-PHYSICAL-SYNC).
 *
 * What is mocked: IDynamicTableRepository (reads) e DynamicTableService (escrita isSystem).
 * These tests pin:
 *  - o movimento In nasce com reason='Purchase', detailKey determinístico (o discriminador que
 *    SOBREVIVE ao strip do Zod — sourceType custom seria removido pelo schema do preset),
 *    cost em REAIS informativo (F-PS2) e escrita `isSystem: true`;
 *  - idempotência read-first por detailKey ('already-exists', zero escrita);
 *  - bootstrap da linha productUnits quando o produto nunca foi movimentado na unidade
 *    (o plugin RECUSA movimento sem a linha — insumo ausente 1 do BRIEF);
 *  - F-PS1: reversão é CONTRA-MOVIMENTO Out (reason='Adjustment', chave ':reversal'), nunca
 *    delete; 'already-reversed' e 'not-found' sem escrita;
 *  - tenant sem tabela stockMovements → 'skipped' sem explodir.
 */
import { DynamicTablePhysicalStockSync } from '../PhysicalStockSync';
import type { AccountingScope } from '../../../platform/public/accountingScope.types';

const scope: AccountingScope = {
  ownerUserId: 'owner-1',
  actorUserId: 'owner-1',
  unitId: 'unit-1',
  ledgerCode: 'DEFAULT',
  baseCurrencyCode: 'BRL',
  timeZone: 'America/Sao_Paulo',
};

const MOVES_TABLE = { id: 'tbl-moves', internalName: 'stockMovements' };
const PU_TABLE = { id: 'tbl-pu', internalName: 'productUnits' };

function build(over: {
  movesTable?: typeof MOVES_TABLE | null;
  rowsByKey?: Record<string, Array<{ id: string; data: Record<string, unknown> }>>;
  puRows?: Array<{ id: string; data: Record<string, unknown> }>;
} = {}) {
  const rowsByKey = over.rowsByKey ?? {};
  const repo = {
    findTableByInternalName: jest.fn(async (_u: string, name: string) => {
      if (name === 'stockMovements') return 'movesTable' in over ? over.movesTable : MOVES_TABLE;
      if (name === 'productUnits') return PU_TABLE;
      return null;
    }),
    findRowsByFieldValue: jest.fn(async (tableId: string, field: string, value: string) => {
      if (tableId === PU_TABLE.id) return over.puRows ?? [];
      if (field === 'detailKey') return rowsByKey[value] ?? [];
      return [];
    }),
    findRowsByFieldValues: jest.fn(async (tableId: string, _field: string, values: string[]) =>
      tableId === PU_TABLE.id ? (over.puRows ?? []) : values.flatMap((v) => rowsByKey[v] ?? []),
    ),
  };
  const dts = {
    createTableData: jest.fn(async () => ({ id: 'row-new' })),
    runInTransaction: jest.fn(async (fn: (tx: unknown) => Promise<unknown>) => fn('tx')),
  };
  /* eslint-disable @typescript-eslint/no-explicit-any */
  const writeEffects = { afterDataWrite: jest.fn(), afterStructureWrite: jest.fn() };
  const sync = new DynamicTablePhysicalStockSync(dts as any, repo as any, writeEffects);
  /* eslint-enable @typescript-eslint/no-explicit-any */
  return { sync, repo, dts, writeEffects };
}

const PU_ROW = { id: 'pu-1', data: { productId: 'prod-1', unitId: 'unit-1', stock: 3 } };

const inboundParams = {
  productRef: 'prod-1',
  unitId: 'unit-1',
  qty: 10,
  payableId: 'pay-1',
  occurredAt: new Date('2026-09-01T12:00:00Z'),
  totalValueCents: 30000,
};

describe('recordPurchaseInbound', () => {
  it('cria o movimento In com detailKey discriminador, cost em reais e isSystem', async () => {
    const { sync, dts } = build({ puRows: [PU_ROW] });
    await expect(sync.recordPurchaseInbound(scope, inboundParams)).resolves.toBe('created');

    expect(dts.createTableData).toHaveBeenCalledTimes(1);
    const [user, tableId, payload, options] = dts.createTableData.mock.calls[0] as unknown[];
    expect((user as { userId: string }).userId).toBe('owner-1');
    expect(tableId).toBe(MOVES_TABLE.id);
    const written = (payload as { data: Record<string, unknown> }).data;
    expect(written).toMatchObject({
      productId: 'prod-1',
      unitId: 'unit-1',
      type: 'In',
      quantity: 10,
      reason: 'Purchase',
      cost: 300, // F-PS2: total informativo em REAIS (30000 centavos)
      detailKey: 'ACCOUNTING_PAYABLE:pay-1',
    });
    // sourceType custom NÃO é enviado: o schema do preset o removeria (strip do Zod) — o
    // discriminador que o plugin lê é o PREFIXO do detailKey (campo declarado).
    expect('sourceType' in written).toBe(false);
    expect(options).toEqual({ isSystem: true });
  });

  it('é idempotente por detailKey: movimento existente ⇒ already-exists, ZERO escrita', async () => {
    const { sync, dts } = build({
      puRows: [PU_ROW],
      rowsByKey: { 'ACCOUNTING_PAYABLE:pay-1': [{ id: 'mov-1', data: {} }] },
    });
    await expect(sync.recordPurchaseInbound(scope, inboundParams)).resolves.toBe('already-exists');
    expect(dts.createTableData).not.toHaveBeenCalled();
  });

  it('produto nunca movimentado na unidade: cria a linha productUnits (stock 0) ANTES do movimento', async () => {
    const { sync, dts } = build({ puRows: [] });
    await sync.recordPurchaseInbound(scope, inboundParams);

    expect(dts.createTableData).toHaveBeenCalledTimes(2);
    const [, firstTable, firstPayload] = dts.createTableData.mock.calls[0] as unknown[];
    expect(firstTable).toBe(PU_TABLE.id);
    expect((firstPayload as { data: Record<string, unknown> }).data).toEqual({
      productId: 'prod-1',
      unitId: 'unit-1',
      stock: 0,
    });
    const [, secondTable] = dts.createTableData.mock.calls[1] as unknown[];
    expect(secondTable).toBe(MOVES_TABLE.id);
  });

  it('tenant sem tabela stockMovements ⇒ skipped, sem explodir', async () => {
    const { sync, dts } = build({ movesTable: null });
    await expect(sync.recordPurchaseInbound(scope, inboundParams)).resolves.toBe('skipped');
    expect(dts.createTableData).not.toHaveBeenCalled();
  });
});

describe('reversePurchaseInbound (F-PS1: contra-movimento, nunca delete)', () => {
  const original = {
    id: 'mov-1',
    data: { productId: 'prod-1', unitId: 'unit-1', quantity: 10 },
  };

  it('cria contra-movimento Out com a chave :reversal e reason Adjustment', async () => {
    const { sync, dts } = build({ rowsByKey: { 'ACCOUNTING_PAYABLE:pay-1': [original] } });
    await expect(
      sync.reversePurchaseInbound(scope, { payableId: 'pay-1', reversalDate: new Date('2026-09-02T00:00:00Z') }),
    ).resolves.toBe('reversed');

    expect(dts.createTableData).toHaveBeenCalledTimes(1);
    const [, , payload] = dts.createTableData.mock.calls[0] as unknown[];
    expect((payload as { data: Record<string, unknown> }).data).toMatchObject({
      productId: 'prod-1',
      unitId: 'unit-1',
      type: 'Out',
      quantity: 10,
      reason: 'Adjustment',
      detailKey: 'ACCOUNTING_PAYABLE:pay-1:reversal',
    });
    // Nota: o contra-movimento NÃO carrega o prefixo de isenção puro do inbound — mas carrega
    // ':reversal', e o plugin só isenta a validação de COMPRA manual (reason Purchase); um Out
    // com reason Adjustment nunca entra naquele branch.
  });

  it('reversão já existente ⇒ already-reversed; físico nunca criado ⇒ not-found — ambos sem escrita', async () => {
    const done = build({
      rowsByKey: {
        'ACCOUNTING_PAYABLE:pay-1': [original],
        'ACCOUNTING_PAYABLE:pay-1:reversal': [{ id: 'mov-2', data: {} }],
      },
    });
    await expect(
      done.sync.reversePurchaseInbound(scope, { payableId: 'pay-1', reversalDate: new Date() }),
    ).resolves.toBe('already-reversed');
    expect(done.dts.createTableData).not.toHaveBeenCalled();

    const never = build();
    await expect(
      never.sync.reversePurchaseInbound(scope, { payableId: 'pay-9', reversalDate: new Date() }),
    ).resolves.toBe('not-found');
    expect(never.dts.createTableData).not.toHaveBeenCalled();
  });
});

describe('recordAdjustmentInbounds (ESTOQUE-COM-VALOR EV-8)', () => {
  const params = { adjustmentId: 'aj-1', occurredAt: new Date('2026-10-15T00:00:00Z'), lines: [{ productRef: 'prod-1', qty: 4, valueCents: 1_999 }] };
  const guard = jest.fn(async () => undefined);
  beforeEach(() => guard.mockClear());

  it('cria a entrada In/Adjustment pela transação da origem, com a chave do ajuste e do produto', async () => {
    const { sync, dts, writeEffects } = build({ puRows: [PU_ROW] });
    await sync.recordAdjustmentInbounds(scope, params, guard);
    expect(dts.createTableData).toHaveBeenCalledTimes(1);
    const [, tableId, payload, options] = dts.createTableData.mock.calls[0] as unknown[];
    expect(tableId).toBe(MOVES_TABLE.id);
    expect((payload as { data: unknown }).data).toEqual({
      productId: 'prod-1', unitId: 'unit-1', type: 'In', quantity: 4, date: '2026-10-15T00:00:00.000Z', reason: 'Adjustment', cost: 19.99,
      detailKey: 'ACCOUNTING_ADJUST:aj-1:prod-1',
    });
    expect(options).toEqual({ isSystem: true, tx: 'tx' });
    expect(guard).toHaveBeenCalledWith('tx');
    expect(writeEffects.afterDataWrite).toHaveBeenCalledWith('owner-1');
  });

  it('tudo já gravado: nenhuma transação, nenhuma escrita', async () => {
    const detailKey = 'ACCOUNTING_ADJUST:aj-1:prod-1';
    const { sync, dts } = build({ puRows: [PU_ROW], rowsByKey: { [detailKey]: [{ id: 'mov-1', data: { detailKey } }] } });
    await sync.recordAdjustmentInbounds(scope, params, guard);
    expect(dts.runInTransaction).not.toHaveBeenCalled();
    expect(dts.createTableData).not.toHaveBeenCalled();
  });

  it('produto sem linha de estoque na unidade: ela nasce zerada antes do movimento', async () => {
    const { sync, dts } = build({ puRows: [{ id: 'pu-x', data: { productId: 'prod-1', unitId: 'outra', stock: 9 } }] });
    await sync.recordAdjustmentInbounds(scope, params, guard);
    const escritas = dts.createTableData.mock.calls as unknown as Array<[unknown, string, { data: unknown }]>;
    expect(escritas.map(([, tabela]) => tabela)).toEqual([PU_TABLE.id, MOVES_TABLE.id]);
    expect(escritas[0][2].data).toEqual({ productId: 'prod-1', unitId: 'unit-1', stock: 0 });
  });

  it('a guarda da transação lança: nada é gravado', async () => {
    const { sync, dts, writeEffects } = build({ puRows: [PU_ROW] });
    guard.mockRejectedValueOnce(new Error('sem a posse'));
    await expect(sync.recordAdjustmentInbounds(scope, params, guard)).rejects.toThrow('sem a posse');
    expect(dts.createTableData).not.toHaveBeenCalled();
    expect(writeEffects.afterDataWrite).not.toHaveBeenCalled();
  });

  it('sem a tabela de movimentos recusa, em vez de seguir sem o físico', async () => {
    const { sync } = build({ movesTable: null });
    await expect(sync.recordAdjustmentInbounds(scope, params, guard)).rejects.toThrow(/não está instalada/);
  });
});

describe('recordAdjustmentReversals (ESTOQUE-COM-VALOR EV-10)', () => {
  const chave = (ref: string) => `ACCOUNTING_ADJUST:aj-1:${ref}`;
  const entrada = (ref: string, quantity: number) => ({ id: `mov-${ref}`, data: { productId: ref, unitId: 'unit-1', type: 'In', quantity, detailKey: chave(ref) } });
  const params = { adjustmentId: 'aj-1', occurredAt: new Date('2026-10-20T00:00:00Z'), productRefs: ['prod-1', 'prod-2', 'prod-3'] };
  const guard = jest.fn(async () => undefined);
  beforeEach(() => guard.mockClear());

  it('contra-linha Out só de quem tem linha e ainda não voltou, com a quantidade da linha gravada', async () => {
    const { sync, dts, writeEffects } = build({
      rowsByKey: {
        [chave('prod-1')]: [entrada('prod-1', 4)],
        [chave('prod-2')]: [entrada('prod-2', 7)],
        [`${chave('prod-2')}:R`]: [{ id: 'mov-r', data: { detailKey: `${chave('prod-2')}:R` } }],
      },
    });
    await sync.recordAdjustmentReversals(scope, params, guard);
    expect(dts.createTableData).toHaveBeenCalledTimes(1);
    const [, tableId, payload, options] = dts.createTableData.mock.calls[0] as unknown[];
    expect(tableId).toBe(MOVES_TABLE.id);
    expect((payload as { data: unknown }).data).toEqual({
      productId: 'prod-1', unitId: 'unit-1', type: 'Out', quantity: 4, date: '2026-10-20T00:00:00.000Z', reason: 'Adjustment', detailKey: `${chave('prod-1')}:R`,
    });
    expect(options).toEqual({ isSystem: true, tx: 'tx' });
    expect(guard).toHaveBeenCalledWith('tx');
    expect(writeEffects.afterDataWrite).toHaveBeenCalledWith('owner-1');
  });

  it('a guarda da transação lança: nada é gravado', async () => {
    const { sync, dts } = build({ rowsByKey: { [chave('prod-1')]: [entrada('prod-1', 4)] } });
    guard.mockRejectedValueOnce(new Error('sem a posse'));
    await expect(sync.recordAdjustmentReversals(scope, params, guard)).rejects.toThrow('sem a posse');
    expect(dts.createTableData).not.toHaveBeenCalled();
  });

  it('sem a tabela de movimentos não há linha a desfazer: termina sem escrever', async () => {
    const { sync, dts } = build({ movesTable: null });
    await expect(sync.recordAdjustmentReversals(scope, params, guard)).resolves.toBeUndefined();
    expect(dts.runInTransaction).not.toHaveBeenCalled();
  });
});
