import { MAX_CENTS } from '../../features/accounting/models/money';
import { multiplyToCentsHalfUp } from '../decimalMoney';
import { ValidationError } from '../errors';
import { saleLineCents, saleTotalsCents } from '../saleLine';

/**
 * CENTAVOS-EXATOS PR-4 (BRIEF item 14; F-CE-2 b, F-CE-3 a): a linha é `quantidade × preço` em decimal, arredondada UMA vez;
 * o total é a soma das linhas. Ordem da NF-e: MOC 7.0 Anexo I, regra I11-10 com a nota (*4) e regra W07-10.
 */
describe('CENTAVOS-EXATOS PR-4 — linha e total em centavos inteiros', () => {
  it('0,333 × 10 + 2,5 × 33,33 = 333 + 8333 = 8666 (em float o total arredondava para 8665)', () => {
    expect(Math.round((0.333 * 10 + 2.5 * 33.33) * 100)).toBe(8665);
    const itens = [{ quantity: 10, unitPrice: 0.333 }, { quantity: 2.5, unitPrice: 33.33 }];
    expect(itens.map((i) => saleLineCents(i.quantity, i.unitPrice))).toEqual([333, 8333]);
    expect(saleTotalsCents(itens, 0)).toEqual({ subtotalCents: 8666, discountCents: 0, totalCents: 8666 });
  });

  it.each<[number, number, bigint]>([
    [3, 1.005, 302n], // 3,015 exato; em float 3,0149999999999997
    [1, 1.005, 101n],
    [1, 0.004, 0n],
    [0, 99.99, 0n],
    [-1, 1.005, -101n],
    [-2, -1.5, 300n],
    [1e-7, 1e7, 100n],
    [1e21, 1, 10n ** 23n],
  ])('%p × %p = %p centavos', (q, p, esperado) => {
    expect(multiplyToCentsHalfUp(q, p)).toBe(esperado);
  });

  it('propriedade: quantidade inteira × preço de 2 casas não muda (venda ordinária)', () => {
    for (let preco = 1; preco <= 20_000; preco += 37) {
      for (const q of [1, 2, 3, 7, 12, 100]) expect(saleLineCents(q, preco / 100)).toBe(q * preco);
    }
  });

  it('quantidade ausente ou 0 conta como 1; desconto sai do total, que não fica negativo', () => {
    expect(saleTotalsCents([{ unitPrice: 10 }, { quantity: 0, unitPrice: 5 }, null], 2.5)).toEqual({ subtotalCents: 1500, discountCents: 250, totalCents: 1250 });
    expect(saleTotalsCents([{ quantity: 1, unitPrice: 10 }], 12)).toEqual({ subtotalCents: 1000, discountCents: 1200, totalCents: 0 });
    expect(saleTotalsCents([], undefined)).toEqual({ subtotalCents: 0, discountCents: 0, totalCents: 0 });
  });

  it('não finito ou acima de MAX_CENTS: erro de validação, nunca NaN gravado', () => {
    expect(() => saleLineCents(NaN, 1)).toThrow(ValidationError);
    expect(() => saleTotalsCents([{ quantity: 1, unitPrice: 'abc' }], 0)).toThrow(ValidationError);
    expect(saleLineCents(1, MAX_CENTS / 100)).toBe(MAX_CENTS);
    expect(() => saleLineCents(2, MAX_CENTS / 100)).toThrow(ValidationError);
    expect(() => multiplyToCentsHalfUp(Infinity, 1)).toThrow(RangeError);
  });
});
