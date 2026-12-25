/** BE-INCR-ESTOQUE-COM-VALOR EV-4 — contrato do documento de ajuste (DoR: quantidade, custo, data, linha repetida e 501ª linha). */
import { MAX_CENTS } from '../../../platform/public/money';
import { CreateStockAdjustmentSchema } from '../StockAdjustmentDto';

const linha = { productRef: 'p1', qty: 10, unitCostCents: 1_200 };
const corpo = (over: Record<string, unknown> = {}) => ({
  unitId: 'u1',
  clientKey: '3f0c1e52-5d0f-4a51-9a4e-0a4a1c1d2e3f',
  kind: 'OPENING',
  occurredOn: '2026-06-15',
  lines: [linha],
  ...over,
});
const erros = (body: unknown) => {
  const r = CreateStockAdjustmentSchema.safeParse(body);
  return r.success ? [] : r.error.issues.map((i) => i.message);
};
const recusa = (over: Record<string, unknown>) => expect(erros(corpo(over)).length).toBeGreaterThan(0);

describe('CreateStockAdjustmentSchema', () => {
  it('aceita OPENING e VALUATION com linhas válidas e nota opcional', () => {
    expect(erros(corpo())).toEqual([]);
    expect(erros(corpo({ kind: 'VALUATION', note: 'balanço de abertura' }))).toEqual([]);
  });

  it.each([1.5, 0, -1, '10', 2 ** 31])('quantidade %p é recusada', (qty) => recusa({ lines: [{ ...linha, qty }] }));

  it.each([12.5, 0, -1, MAX_CENTS + 1])('custo unitário %p é recusado', (unitCostCents) => recusa({ lines: [{ ...linha, unitCostCents }] }));

  it.each(['2026-02-30', '2026-13-01', '15/06/2026', ''])('data %p é recusada (calendário, não só formato)', (occurredOn) => recusa({ occurredOn }));

  it('o mesmo produto em duas linhas é recusado com DUPLICATE_PRODUCT_LINE e o produto', () => {
    const msgs = erros(corpo({ lines: [linha, { ...linha, qty: 2 }] }));
    expect(msgs).toHaveLength(1);
    expect(msgs[0]).toMatch(/^DUPLICATE_PRODUCT_LINE\b.*p1/);
  });

  it('500 linhas passam; a 501ª é recusada; nenhuma linha também', () => {
    const linhas = (n: number) => Array.from({ length: n }, (_, i) => ({ ...linha, productRef: `p${i}` }));
    expect(erros(corpo({ lines: linhas(500) }))).toEqual([]);
    recusa({ lines: linhas(501) });
    recusa({ lines: [] });
  });

  it('linha ou total acima do teto do razão é recusado aqui, não depois de gravar a intenção', () => {
    expect(erros(corpo({ lines: [{ ...linha, qty: 1, unitCostCents: MAX_CENTS }] }))).toEqual([]);
    recusa({ lines: [{ ...linha, qty: 2, unitCostCents: MAX_CENTS }] });
    recusa({ lines: [{ ...linha, qty: 1, unitCostCents: MAX_CENTS }, { productRef: 'p2', qty: 1, unitCostCents: 1 }] });
  });

  it('campo desconhecido, clientKey que não é uuid, tipo de outro PR e nota longa são recusados', () => {
    recusa({ outro: 1 });
    recusa({ clientKey: 'abc' });
    recusa({ kind: 'COUNT' });
    recusa({ note: 'x'.repeat(281) });
    recusa({ lines: [{ ...linha, valueCents: 1 }] });
  });
});
