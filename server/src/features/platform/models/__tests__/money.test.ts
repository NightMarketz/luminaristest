import { brl, divHalfUp } from '../../public/money';

/** BE-INCR-PAIS-NA-BORDA-F5 item 1: as duas contas universais que moravam em arquivo fiscal, pela porta que todos usam. */
describe('divHalfUp: meio para cima, em inteiros', () => {
  it.each([
    [0n, 7n, 0n],
    [49n, 100n, 0n],
    [50n, 100n, 1n],
    [51n, 100n, 1n],
    [150n, 100n, 2n],
    [250n, 100n, 3n], // o par (HALF_EVEN) daria 2
    [7n, 7n, 1n],
  ])('%s / %s = %s', (n, d, esperado) => {
    expect(divHalfUp(n, d)).toBe(esperado);
  });

  it('não perde o centavo acima de 2^53, onde o number já erra', () => {
    expect(divHalfUp(9_007_199_254_740_993n * 10_000n + 5_000n, 10_000n)).toBe(9_007_199_254_740_994n);
  });
});

describe('brl: centavos em texto', () => {
  it.each([
    [0n, 'R$ 0,00'],
    [5n, 'R$ 0,05'],
    [99_999n, 'R$ 999,99'],
    [100_000n, 'R$ 1.000,00'],
    [7_800_000_000n, 'R$ 78.000.000,00'],
    [-123_456n, '-R$ 1.234,56'],
  ])('%s vira %s', (cents, esperado) => {
    expect(brl(cents)).toBe(esperado);
  });
});
