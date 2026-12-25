import { StockAdjustmentMapper } from '../StockAdjustmentMapper';
import { MAX_CENTS } from '../../../../platform/public/money';
import type { OpeningGuardSourceType } from '../../openingOverlapPlan';

const mapper = new StockAdjustmentMapper();
const ajuste = (postCents: number) => ({ id: 'aj-1', unitId: 'u-1', occurredOn: '2026-10-15', postCents });
const guarda = (sourceType: OpeningGuardSourceType, cents: number) => ({ action: 'post' as const, adjustmentId: 'aj-1', sourceType, sourceId: 'aj-1:2', cents, date: '2026-10-20' });

describe('StockAdjustmentMapper', () => {
  it('D 1.1.3.01 / C 2.3.4.01 pelo valor a lançar, com a chave do ajuste e a data dele', () => {
    expect(mapper.map(ajuste(12_001))).toEqual({
      automaticWriter: true,
      unitId: 'u-1',
      date: '2026-10-15',
      description: 'Ajuste de estoque aj-1',
      sourceType: 'inventory.adjustment',
      sourceId: 'aj-1',
      lines: [
        { accountCode: '1.1.3.01', debitCents: 12_001, creditCents: 0 },
        { accountCode: '2.3.4.01', debitCents: 0, creditCents: 12_001 },
      ],
    });
  });

  it('o teto passa inteiro', () => {
    expect(mapper.map(ajuste(MAX_CENTS)).lines[0].debitCents).toBe(MAX_CENTS);
  });

  it.each([0, -1, 10.5, Number.NaN, MAX_CENTS + 1])('recusa %p: não converte nem arredonda', (cents) => {
    expect(() => mapper.map(ajuste(cents))).toThrow(/Valor inválido/);
    expect(() => mapper.mapGuard('u-1', guarda('inventory.opening_overlap', cents))).toThrow(/Valor inválido/);
  });

  it.each([
    ['inventory.opening_overlap', '2.3.4.01', '1.1.3.01', 'Ajuste do sistema: estoque já contado na carga inicial'],
    ['inventory.opening_uncovered', '1.1.3.01', '2.3.4.01', 'Ajuste do sistema: o balanço que cobria este estoque foi estornado'],
  ] as const)('guarda do dobro %s: D %s / C %s, automática', (sourceType, debito, credito, description) => {
    expect(mapper.mapGuard('u-1', guarda(sourceType, 10_000))).toEqual({
      automaticWriter: true,
      unitId: 'u-1',
      date: '2026-10-20',
      description,
      sourceType,
      sourceId: 'aj-1:2',
      lines: [
        { accountCode: debito, debitCents: 10_000, creditCents: 0 },
        { accountCode: credito, debitCents: 0, creditCents: 10_000 },
      ],
    });
  });
});
