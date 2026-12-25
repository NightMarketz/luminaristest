import { CreatePayableSchema, ListPayablesQuerySchema, RegisterPaymentSchema } from '../PayableDto';
import { MAX_CENTS } from '../../../platform/public/money';

const validCreate = {
  unitId: 'unit-1', supplierName: 'ACME', documentNumber: 'NF-1', description: 'x',
  issueDate: '2026-06-10', dueDate: '2026-07-10', amountCents: 50000, expenseAccountId: 'exp-1',
};

describe('CreatePayableSchema', () => {
  it('accepts a well-formed payload', () => {
    expect(CreatePayableSchema.safeParse(validCreate).success).toBe(true);
  });

  it('rejects amountCents over MAX_CENTS (Int32 ceiling, ACC-014)', () => {
    expect(CreatePayableSchema.safeParse({ ...validCreate, amountCents: MAX_CENTS + 1 }).success).toBe(false);
  });

  it('rejects zero / negative amount', () => {
    expect(CreatePayableSchema.safeParse({ ...validCreate, amountCents: 0 }).success).toBe(false);
    expect(CreatePayableSchema.safeParse({ ...validCreate, amountCents: -1 }).success).toBe(false);
  });

  it('rejects a non-calendar date (2026-02-30 rolls, so round-trip fails)', () => {
    expect(CreatePayableSchema.safeParse({ ...validCreate, issueDate: '2026-02-30' }).success).toBe(false);
  });

  it('rejects unknown keys (.strict — a typo fails loud, not silently dropped)', () => {
    expect(CreatePayableSchema.safeParse({ ...validCreate, amuntCents: 50000 }).success).toBe(false);
  });
});

describe('RegisterPaymentSchema', () => {
  const valid = { unitId: 'unit-1', method: 'Pix', paidAt: '2026-07-05', amountCents: 50000 };

  it('accepts the closed set of methods', () => {
    for (const method of ['Cash', 'Pix', 'TED', 'Boleto']) {
      expect(RegisterPaymentSchema.safeParse({ ...valid, method }).success).toBe(true);
    }
  });

  it('rejects a method outside the closed map', () => {
    expect(RegisterPaymentSchema.safeParse({ ...valid, method: 'Crypto' }).success).toBe(false);
  });

  it('rejects amountCents over MAX_CENTS', () => {
    expect(RegisterPaymentSchema.safeParse({ ...valid, amountCents: MAX_CENTS + 1 }).success).toBe(false);
  });
});

/**
 * BE-INCR-SUBLEDGER-FILTERS §2, comportamento 8 — a fronteira rejeita valor inválido em vez de
 * silenciá-lo. O caso que importa é a data: uma regex de YYYY-MM-DD aceita '2026-02-30', e o
 * `new Date` rola para 03-02 em SILÊNCIO — a faixa passaria a filtrar por um dia que ninguém pediu.
 */
describe('ListPayablesQuerySchema — filtros (BE-INCR-SUBLEDGER-FILTERS)', () => {
  const base = { unitId: 'u1' };

  it('aceita a query sem nenhum filtro novo (todos opcionais)', () => {
    const r = ListPayablesQuerySchema.safeParse(base);
    expect(r.success).toBe(true);
  });

  it('aceita os quatro filtros juntos', () => {
    const r = ListPayablesQuerySchema.safeParse({
      ...base,
      counterpartyId: 'cp-1',
      dueFrom: '2026-03-01',
      dueTo: '2026-03-31',
      q: 'aluguel',
    });
    expect(r.success).toBe(true);
  });

  it('rejeita data que a regex aceitaria mas o calendário não tem', () => {
    // Par positivo/negativo: sem o 03-01 abaixo, um schema totalmente quebrado também passaria.
    expect(ListPayablesQuerySchema.safeParse({ ...base, dueFrom: '2026-03-01' }).success).toBe(true);
    expect(ListPayablesQuerySchema.safeParse({ ...base, dueFrom: '2026-02-30' }).success).toBe(false);
    expect(ListPayablesQuerySchema.safeParse({ ...base, dueTo: '2026-06-31' }).success).toBe(false);
  });

  it('rejeita data fora do formato date-only', () => {
    expect(ListPayablesQuerySchema.safeParse({ ...base, dueFrom: '01/03/2026' }).success).toBe(false);
    expect(ListPayablesQuerySchema.safeParse({ ...base, dueTo: '2026-03-01T00:00:00Z' }).success).toBe(false);
  });

  it('rejeita filtro de texto vazio (string vazia casaria tudo)', () => {
    expect(ListPayablesQuerySchema.safeParse({ ...base, q: '' }).success).toBe(false);
    expect(ListPayablesQuerySchema.safeParse({ ...base, counterpartyId: '' }).success).toBe(false);
  });
});

describe('CreatePayableSchema — 3-mode gate (expense / single-SKU / multi-item NF-e, F0-1b)', () => {
  const base = {
    unitId: 'unit-1', supplierName: 'ACME', documentNumber: 'NF-1', description: 'x',
    issueDate: '2026-06-10', dueDate: '2026-07-10', amountCents: 19333,
  };

  it('accepts a single-SKU inventory purchase (inventoryProductRef + inventoryQty)', () => {
    const r = CreatePayableSchema.safeParse({ ...base, inventoryProductRef: 'prod-1', inventoryQty: 3 });
    expect(r.success).toBe(true);
  });

  it('accepts a multi-item NF-e purchase whose items sum EXACTLY to amountCents', () => {
    const r = CreatePayableSchema.safeParse({
      ...base,
      inventoryMultiItem: true,
      inventoryItems: [
        { productRef: 'p1', qty: 10, valueCents: 10545 },
        { productRef: 'p2', qty: 5, valueCents: 5272 },
        { productRef: 'p3', qty: 3, valueCents: 3516 },
      ],
    });
    expect(r.success).toBe(true);
  });

  it('rejects a multi-item purchase whose items do NOT tie out to amountCents (Gate 1)', () => {
    const r = CreatePayableSchema.safeParse({
      ...base,
      inventoryMultiItem: true,
      inventoryItems: [{ productRef: 'p1', qty: 1, valueCents: 19000 }], // 19000 ≠ 19333
    });
    expect(r.success).toBe(false);
  });

  it('rejects multi-item mixed with expense or single-SKU fields', () => {
    expect(CreatePayableSchema.safeParse({
      ...base, inventoryMultiItem: true, expenseAccountId: 'exp-1',
      inventoryItems: [{ productRef: 'p1', qty: 1, valueCents: 19333 }],
    }).success).toBe(false);
    expect(CreatePayableSchema.safeParse({
      ...base, inventoryMultiItem: true, inventoryProductRef: 'prod-1', inventoryQty: 1,
      inventoryItems: [{ productRef: 'p1', qty: 1, valueCents: 19333 }],
    }).success).toBe(false);
  });

  it('rejects inventoryMultiItem=true with no items', () => {
    expect(CreatePayableSchema.safeParse({ ...base, inventoryMultiItem: true }).success).toBe(false);
  });

  it('rejects inventoryItems supplied WITHOUT the multi-item flag', () => {
    expect(CreatePayableSchema.safeParse({
      ...base, expenseAccountId: 'exp-1',
      inventoryItems: [{ productRef: 'p1', qty: 1, valueCents: 19333 }],
    }).success).toBe(false);
  });

  it('rejects a payload with NO debit mode (no expense, no inventory)', () => {
    expect(CreatePayableSchema.safeParse(base).success).toBe(false);
  });
});

// ── BE-INCR-FIXED-ASSETS PR-5 (nó C8, Passo 27, F-FA12 → a): modo 4 (fixedAssetItems) ─────────────
describe('CreatePayableSchema — modo 4 (fixedAssetItems, combinável só com o modo 3)', () => {
  const base = {
    unitId: 'unit-1', supplierName: 'ACME', documentNumber: 'NF-1', description: 'x',
    issueDate: '2026-06-10', dueDate: '2026-07-10', amountCents: 85000,
  };

  it('accepts a note 100% imobilizado: inventoryMultiItem + fixedAssetItems só, sem inventoryItems', () => {
    const r = CreatePayableSchema.safeParse({
      ...base,
      inventoryMultiItem: true,
      fixedAssetItems: [{ classId: 'class-1', cProd: 'MAQ-1', costCents: 85000 }],
    });
    expect(r.success).toBe(true);
  });

  it('nota mista: inventoryItems + fixedAssetItems juntos, Σ ambos === amountCents (2 débitos)', () => {
    const r = CreatePayableSchema.safeParse({
      ...base,
      amountCents: 100000,
      inventoryMultiItem: true,
      inventoryItems: [{ productRef: 'p1', qty: 1, valueCents: 15000 }],
      fixedAssetItems: [{ classId: 'class-1', cProd: 'MAQ-1', costCents: 85000 }],
    });
    expect(r.success).toBe(true);
  });

  it('rejects fixedAssetItems fora do modo 3 (sem inventoryMultiItem)', () => {
    const r = CreatePayableSchema.safeParse({
      ...base,
      fixedAssetItems: [{ classId: 'class-1', cProd: 'MAQ-1', costCents: 85000 }],
    });
    expect(r.success).toBe(false);
  });

  it('rejects modo 4 + modo 1 (expenseAccountId) juntos', () => {
    const r = CreatePayableSchema.safeParse({
      ...base,
      inventoryMultiItem: true,
      expenseAccountId: 'exp-1',
      fixedAssetItems: [{ classId: 'class-1', cProd: 'MAQ-1', costCents: 85000 }],
    });
    expect(r.success).toBe(false);
  });

  it('rejects quando a soma (itens + imobilizado) não tie-out com amountCents', () => {
    const r = CreatePayableSchema.safeParse({
      ...base,
      amountCents: 100000,
      inventoryMultiItem: true,
      inventoryItems: [{ productRef: 'p1', qty: 1, valueCents: 15000 }],
      fixedAssetItems: [{ classId: 'class-1', cProd: 'MAQ-1', costCents: 80000 }], // 15000+80000 ≠ 100000
    });
    expect(r.success).toBe(false);
  });

  it('rejects unknown keys on a fixedAssetItem (.strict)', () => {
    const r = CreatePayableSchema.safeParse({
      ...base,
      inventoryMultiItem: true,
      fixedAssetItems: [{ classId: 'class-1', cProd: 'MAQ-1', costCents: 85000, productRef: 'oops' }],
    });
    expect(r.success).toBe(false);
  });

  // Re-review do #366: nItem parcial (só em ALGUNS itens) faz o item sem nItem cair no fallback
  // por índice, que podia colidir com o nItem explícito de outro item — 400 ANTES de chegar ao
  // service (a colisão nunca deve virar dado a resolver silenciosamente).
  it('rejects nItem presente em SÓ UM dos 2 itens (achado do re-review — risco de colisão com o fallback)', () => {
    const r = CreatePayableSchema.safeParse({
      ...base,
      amountCents: 60000,
      inventoryMultiItem: true,
      fixedAssetItems: [
        { classId: 'class-1', cProd: 'MAQ-1', costCents: 30000, nItem: 1 },
        { classId: 'class-1', cProd: 'MAQ-2', costCents: 30000 }, // sem nItem — cairia no índice 0/fallback "1"
      ],
    });
    expect(r.success).toBe(false);
  });

  it('rejects nItem repetido entre 2 itens (ex.: [{nItem:2},{nItem:2}]) — colidiria no rascunho', () => {
    const r = CreatePayableSchema.safeParse({
      ...base,
      amountCents: 60000,
      inventoryMultiItem: true,
      fixedAssetItems: [
        { classId: 'class-1', cProd: 'MAQ-1', costCents: 30000, nItem: 2 },
        { classId: 'class-1', cProd: 'MAQ-2', costCents: 30000, nItem: 2 },
      ],
    });
    expect(r.success).toBe(false);
  });

  it('aceita nItem AUSENTE em TODOS os itens (fallback por índice 1-based, sem risco de colisão)', () => {
    const r = CreatePayableSchema.safeParse({
      ...base,
      amountCents: 60000,
      inventoryMultiItem: true,
      fixedAssetItems: [
        { classId: 'class-1', cProd: 'MAQ-1', costCents: 30000 },
        { classId: 'class-1', cProd: 'MAQ-2', costCents: 30000 },
      ],
    });
    expect(r.success).toBe(true);
  });

  it('aceita nItem presente e ÚNICO em TODOS os itens', () => {
    const r = CreatePayableSchema.safeParse({
      ...base,
      amountCents: 60000,
      inventoryMultiItem: true,
      fixedAssetItems: [
        { classId: 'class-1', cProd: 'MAQ-1', costCents: 30000, nItem: 5 },
        { classId: 'class-1', cProd: 'MAQ-2', costCents: 30000, nItem: 7 },
      ],
    });
    expect(r.success).toBe(true);
  });
});

// ── ITEM-DESTINATION item 3 / F-ID-3 (a): insumoItems (despesa na entrada), só no modo 3 ────────────
describe('CreatePayableSchema — insumoItems (ITEM-DESTINATION, só com inventoryMultiItem)', () => {
  const base = {
    unitId: 'unit-1', supplierName: 'ACME', documentNumber: 'NF-1', description: 'x',
    issueDate: '2026-06-10', dueDate: '2026-07-10',
  };
  const insumo = { accountId: 'exp-insumo', productRef: 'tinta-1', cProd: 'T1', nItem: 2, costCents: 3000 };

  it('aceita nota 100% insumo: inventoryMultiItem + insumoItems só (gate "ao menos um dos três")', () => {
    expect(CreatePayableSchema.safeParse({ ...base, amountCents: 3000, inventoryMultiItem: true, insumoItems: [insumo] }).success).toBe(true);
  });

  it('tie-out: Σ estoque + Σ imobilizado + Σ insumo + Σ créditos === amountCents', () => {
    const ok = {
      ...base,
      amountCents: 10000,
      inventoryMultiItem: true,
      inventoryItems: [{ productRef: 'p1', qty: 1, valueCents: 4000 }],
      fixedAssetItems: [{ classId: 'class-1', cProd: 'MAQ-1', costCents: 2000 }],
      insumoItems: [insumo],
      recoverableTaxLines: [{ accountId: 'rec-1', amountCents: 1000, kind: 'ICMS' }],
    };
    expect(CreatePayableSchema.safeParse(ok).success).toBe(true);
    const r = CreatePayableSchema.safeParse({ ...ok, amountCents: 7000 }); // sem contar o insumo
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0].message).toMatch(/insumo \(3000\)/);
  });

  it('rejeita insumoItems fora do modo 3', () => {
    const r = CreatePayableSchema.safeParse({ ...base, amountCents: 3000, expenseAccountId: 'exp-1', insumoItems: [insumo] });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0].path).toEqual(['insumoItems']);
  });

  it('linha de insumo é .strict() e exige centavos positivos', () => {
    const p = (it: Record<string, unknown>) =>
      CreatePayableSchema.safeParse({ ...base, amountCents: 3000, inventoryMultiItem: true, insumoItems: [it] }).success;
    expect(p({ ...insumo, qty: 1 })).toBe(false);
    expect(p({ ...insumo, costCents: 0 })).toBe(false);
    expect(p({ ...insumo, description: 'Tinta 7.0' })).toBe(true);
  });
});

// IBS-CBS-2027 PR-3 (BRIEF item 14, §4.2): recoverableTaxLines vira união — X6 (kind) ∪ IBS/CBS (tributo), formato X6 intacto.
describe('CreatePayableSchema — linha de crédito de IBS/CBS (IBS-CBS-2027 PR-3 item 14)', () => {
  const base = {
    unitId: 'unit-1', supplierName: 'ACME', documentNumber: 'NF-1', description: 'x', issueDate: '2027-03-05', dueDate: '2027-04-05',
    inventoryMultiItem: true, insumoItems: [{ accountId: 'exp', productRef: 'p', cProd: 'C', nItem: 1, costCents: 10000 }],
  };
  const ibs = { tributo: 'IBS', accountId: 'rec-ibs', amountCents: 5, status: 'PENDENTE', sourceDocumentId: null };
  const cbs = { ...ibs, tributo: 'CBS', accountId: 'rec-cbs', amountCents: 440 };

  it('X6 + IBS + CBS na mesma nota; o crédito entra no tie-out', () => {
    const lines = [{ accountId: 'rec-1', amountCents: 1000, kind: 'ICMS' }, ibs, cbs];
    expect(CreatePayableSchema.safeParse({ ...base, amountCents: 10000 + 1000 + 5 + 440, insumoItems: [{ ...base.insumoItems[0], costCents: 10000 }], recoverableTaxLines: lines }).success).toBe(true);
    expect(CreatePayableSchema.safeParse({ ...base, amountCents: 10000 + 1000, recoverableTaxLines: lines }).success).toBe(false);
  });

  it('nasce PENDENTE sem comprovante: APROPRIADO ou sourceDocumentId na criação ⇒ 400 (a apropriação tem rota própria)', () => {
    expect(CreatePayableSchema.safeParse({ ...base, amountCents: 10005, recoverableTaxLines: [{ ...ibs, status: 'APROPRIADO' }] }).success).toBe(false);
    expect(CreatePayableSchema.safeParse({ ...base, amountCents: 10005, recoverableTaxLines: [{ ...ibs, sourceDocumentId: 'sd-1' }] }).success).toBe(false);
  });

  it('crédito > 0 exige a conta a recuperar; linha só de uso/consumo (crédito 0) dispensa a conta', () => {
    expect(CreatePayableSchema.safeParse({ ...base, amountCents: 10005, recoverableTaxLines: [{ ...ibs, accountId: null }] }).success).toBe(false);
    expect(CreatePayableSchema.safeParse({ ...base, amountCents: 10000, recoverableTaxLines: [{ ...ibs, accountId: null, amountCents: 0, usoConsumoCents: 7 }] }).success).toBe(true);
    expect(CreatePayableSchema.safeParse({ ...base, amountCents: 10000, recoverableTaxLines: [{ ...ibs, amountCents: 0 }] }).success).toBe(false);
  });

  it('uma linha por tributo', () => {
    expect(CreatePayableSchema.safeParse({ ...base, amountCents: 10010, recoverableTaxLines: [ibs, ibs] }).success).toBe(false);
  });
});

// ── C8 emenda 3.2 P1 (E3/E4b/E7, contrato §3.1 do BRIEF) ───────────────────────────────────────────────────────
describe('CreatePayableSchema — fixedAssetItem.treatment (C8 emenda 3.2)', () => {
  const base = {
    unitId: 'unit-1', supplierName: 'ACME', documentNumber: 'NF-1', description: 'x',
    issueDate: '2026-06-10', dueDate: '2026-07-10', amountCents: 90000, inventoryMultiItem: true,
  };
  const parse = (item: Record<string, unknown>) =>
    CreatePayableSchema.safeParse({ ...base, fixedAssetItems: [{ cProd: 'CAD-1', costCents: 90000, ...item }] });

  it('EXPENSE com expenseAccountId e sem classId → aceito; ausente = CAPITALIZE (exige classId)', () => {
    expect(parse({ treatment: 'EXPENSE', expenseAccountId: 'acc-desp' }).success).toBe(true);
    expect(parse({ classId: 'class-1' }).success).toBe(true);
    expect(parse({}).success).toBe(false);
  });

  it.each([
    ['EXPENSE sem expenseAccountId', { treatment: 'EXPENSE' }, 'expenseAccountId'],
    ['EXPENSE com classId', { treatment: 'EXPENSE', expenseAccountId: 'a', classId: 'c' }, 'classId'],
    ['CAPITALIZE com expenseAccountId', { classId: 'c', expenseAccountId: 'a' }, 'expenseAccountId'],
    ['E7 — conjunto declarado com EXPENSE', { treatment: 'EXPENSE', expenseAccountId: 'a', setDeclared: true }, 'setDeclared'],
    ['E4b — vida útil ≤ 1 ano com CAPITALIZE', { classId: 'c', usefulLifeUpToOneYear: true }, 'usefulLifeUpToOneYear'],
  ])('%s → 400 no campo certo', (_n, item, campo) => {
    const r = parse(item);
    expect(r.success).toBe(false);
    expect(r.error!.issues.map((i) => i.path.at(-1))).toContain(campo);
  });

  it('E7 — setDeclared com CAPITALIZE e E4b — vida útil ≤ 1 ano com EXPENSE → aceitos', () => {
    expect(parse({ classId: 'c', setDeclared: true }).success).toBe(true);
    expect(parse({ treatment: 'EXPENSE', expenseAccountId: 'a', usefulLifeUpToOneYear: true }).success).toBe(true);
  });
});
