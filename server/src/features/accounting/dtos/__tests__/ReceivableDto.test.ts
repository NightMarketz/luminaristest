import { CreateReceivableSchema, ListReceivablesQuerySchema, RegisterReceiptSchema } from '../ReceivableDto';
import { MAX_CENTS } from '../../../platform/public/money';

const validCreate = {
  unitId: 'unit-1', customerName: 'Cliente XPTO', documentNumber: 'FAT-1', description: 'x',
  issueDate: '2026-06-10', dueDate: '2026-07-10', amountCents: 50000, revenueAccountId: 'rev-1',
};

describe('CreateReceivableSchema', () => {
  it('accepts a well-formed payload', () => {
    expect(CreateReceivableSchema.safeParse(validCreate).success).toBe(true);
  });

  it('rejects amountCents over MAX_CENTS (Int32 ceiling, ACC-014)', () => {
    expect(CreateReceivableSchema.safeParse({ ...validCreate, amountCents: MAX_CENTS + 1 }).success).toBe(false);
  });

  it('rejects zero / negative amount', () => {
    expect(CreateReceivableSchema.safeParse({ ...validCreate, amountCents: 0 }).success).toBe(false);
    expect(CreateReceivableSchema.safeParse({ ...validCreate, amountCents: -1 }).success).toBe(false);
  });

  it('rejects a non-calendar date (2026-02-30 rolls, so round-trip fails)', () => {
    expect(CreateReceivableSchema.safeParse({ ...validCreate, issueDate: '2026-02-30' }).success).toBe(false);
  });

  it('rejects unknown keys (.strict — a typo fails loud, not silently dropped)', () => {
    expect(CreateReceivableSchema.safeParse({ ...validCreate, amuntCents: 50000 }).success).toBe(false);
  });
});

describe('RegisterReceiptSchema', () => {
  const valid = { unitId: 'unit-1', method: 'Pix', receivedAt: '2026-07-05', amountCents: 50000 };

  it('accepts the closed set of methods', () => {
    for (const method of ['Cash', 'Pix', 'TED', 'Boleto']) {
      expect(RegisterReceiptSchema.safeParse({ ...valid, method }).success).toBe(true);
    }
  });

  it('rejects a method outside the closed map', () => {
    expect(RegisterReceiptSchema.safeParse({ ...valid, method: 'Crypto' }).success).toBe(false);
  });

  it('rejects amountCents over MAX_CENTS', () => {
    expect(RegisterReceiptSchema.safeParse({ ...valid, amountCents: MAX_CENTS + 1 }).success).toBe(false);
  });
});

/**
 * BE-INCR-SUBLEDGER-FILTERS §2, comportamento 8 — espelho literal do AP (F6). A validação de data
 * é a mesma `isValidDateOnly` (round-trip): '2026-02-30' rolaria para 03-02 em silêncio.
 */
describe('ListReceivablesQuerySchema — filtros (BE-INCR-SUBLEDGER-FILTERS)', () => {
  const base = { unitId: 'u1' };

  it('aceita a query sem nenhum filtro novo (todos opcionais)', () => {
    expect(ListReceivablesQuerySchema.safeParse(base).success).toBe(true);
  });

  it('aceita os quatro filtros juntos', () => {
    const r = ListReceivablesQuerySchema.safeParse({
      ...base,
      counterpartyId: 'cp-1',
      dueFrom: '2026-03-01',
      dueTo: '2026-03-31',
      q: 'mensalidade',
    });
    expect(r.success).toBe(true);
  });

  it('rejeita data que a regex aceitaria mas o calendário não tem', () => {
    expect(ListReceivablesQuerySchema.safeParse({ ...base, dueFrom: '2026-03-01' }).success).toBe(true);
    expect(ListReceivablesQuerySchema.safeParse({ ...base, dueFrom: '2026-02-30' }).success).toBe(false);
    expect(ListReceivablesQuerySchema.safeParse({ ...base, dueTo: '2026-06-31' }).success).toBe(false);
  });

  it('rejeita filtro de texto vazio (string vazia casaria tudo)', () => {
    expect(ListReceivablesQuerySchema.safeParse({ ...base, q: '' }).success).toBe(false);
    expect(ListReceivablesQuerySchema.safeParse({ ...base, counterpartyId: '' }).success).toBe(false);
  });
});
