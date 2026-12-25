import { splitCents } from '../splitCents';

describe('splitCents — F-DFE-16 (b) N-ária, por maior resto', () => {
  it('splits proportionally to the weights, exact sum', () => {
    const shares = splitCents(1000, [3, 1]);
    expect(shares.reduce((a, b) => a + b, 0)).toBe(1000);
    expect(shares).toEqual([750, 250]);
  });

  it('os centavos que sobram vão para as maiores frações; no empate, para os primeiros', () => {
    // 1001 em 1:1:1 dá 333,67 cada: piso 333 e sobram 2 centavos.
    const shares = splitCents(1001, [1, 1, 1]);
    expect(shares.reduce((a, b) => a + b, 0)).toBe(1001);
    expect(shares).toEqual([334, 334, 333]);
  });

  it('a header discount that does not divide evenly still sums exact (mixed fixture class)', () => {
    // Two cTribNac groups weighted 251.99 and 123.45 (a total that never divides cleanly by 100).
    const shares = splitCents(37544, [25199, 12345]);
    expect(shares.reduce((a, b) => a + b, 0)).toBe(37544);
  });

  it('single weight returns the total untouched', () => {
    expect(splitCents(500, [1])).toEqual([500]);
  });

  it('all-zero weights falls back to the first element (documented ceiling)', () => {
    expect(splitCents(500, [0, 0])).toEqual([500, 0]);
  });

  it('empty weights returns empty', () => {
    expect(splitCents(500, [])).toEqual([]);
  });

  describe('lacuna fae2: nenhuma parte negativa', () => {
    it('2 centavos em 4 pesos e 6 centavos em 12 pesos', () => {
      expect(splitCents(2, [1, 1, 1, 1])).toEqual([1, 1, 0, 0]);
      expect(splitCents(6, Array(12).fill(1))).toEqual([1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0]);
    });

    it('total de 0 a 50 em 2 a 12 pesos, iguais e desiguais: soma exata e cada parte a menos de 1 centavo do proporcional', () => {
      for (let total = 0; total <= 50; total++) {
        for (let n = 2; n <= 12; n++) {
          for (const pesos of [Array<number>(n).fill(1), Array.from({ length: n }, (_, i) => (i + 1) * 1.37)]) {
            const soma = pesos.reduce((a, b) => a + b, 0);
            const partes = splitCents(total, pesos);
            expect(partes.reduce((a, b) => a + b, 0)).toBe(total);
            partes.forEach((p, i) => {
              expect(p).toBeGreaterThanOrEqual(0);
              expect(Math.abs(p - (total * pesos[i]) / soma)).toBeLessThan(1);
            });
          }
        }
      }
    });

    it('peso zero não recebe centavo de sobra, nem quando é o último', () => {
      expect(splitCents(100, [1, 1, 1, 0])).toEqual([34, 33, 33, 0]);
    });
  });
});
