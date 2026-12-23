import { RESALE_REVENUE_ACCOUNT, SERVICE_REVENUE_ACCOUNT, splitRevenueCredit } from '../revenueSplit';

/**
 * revenueSplit — teste-guarda da lacuna L-20261124-062159-9d1e (nó X14, contábil G3).
 *
 * O rateio do total entre 3.1 e 3.3 era `Math.round(totalCents * (service / base))` em float: um empate EXATO de meio
 * centavo caía para baixo quando a divisão float dava 0,4999… (0,01 / 0,20 = 0,049999999999999996 → 10 × isso = 0,4999…).
 * A regra é meio-para-cima EXATO sobre centavos inteiros (a mesma `divHalfUp` do `ratearReceita`, para o tie-out do
 * razão com a subrazão fechar).
 */
const cents = (lines: ReturnType<typeof splitRevenueCredit>, code: string) =>
  lines.find((l) => l.accountCode === code)?.creditCents ?? 0;

describe('splitRevenueCredit — meio centavo exato vai para cima (centavos inteiros + divHalfUp)', () => {
  it('10 centavos entre 0,01 e 0,19: 10 × 1/20 = 0,5 exato → serviço 1, revenda 9 (float dava 0 e 10)', () => {
    const lines = splitRevenueCredit(10, { serviceReais: 0.01, productReais: 0.19 });
    expect(cents(lines, SERVICE_REVENUE_ACCOUNT)).toBe(1);
    expect(cents(lines, RESALE_REVENUE_ACCOUNT)).toBe(9);
  });

  it('5 centavos entre 0,01 e 0,01: 5 × 1/2 = 2,5 exato → serviço 3, revenda 2', () => {
    const lines = splitRevenueCredit(5, { serviceReais: 0.01, productReais: 0.01 });
    expect(cents(lines, SERVICE_REVENUE_ACCOUNT)).toBe(3);
    expect(cents(lines, RESALE_REVENUE_ACCOUNT)).toBe(2);
  });

  it('invariante: Σ dos créditos === totalCents em toda combinação de pesos em centavos pequenos', () => {
    for (let total = 1; total <= 30; total++) {
      for (let s = 0; s <= 25; s++) {
        for (let p = 0; p <= 25; p++) {
          if (s + p === 0) continue;
          const lines = splitRevenueCredit(total, { serviceReais: s / 100, productReais: p / 100 });
          const soma = lines.reduce((acc, l) => acc + l.creditCents, 0);
          expect(soma).toBe(total);
        }
      }
    }
  });

  it('serviço = meio-para-cima exato de total × s / (s + p) para todo par de centavos (oráculo em inteiros)', () => {
    for (let total = 1; total <= 40; total++) {
      for (let s = 0; s <= 25; s++) {
        for (let p = 0; p <= 25; p++) {
          if (s + p === 0) continue;
          const esperado = Math.floor((2 * total * s + (s + p)) / (2 * (s + p)));
          const lines = splitRevenueCredit(total, { serviceReais: s / 100, productReais: p / 100 });
          expect([total, s, p, cents(lines, SERVICE_REVENUE_ACCOUNT)]).toEqual([total, s, p, esperado]);
        }
      }
    }
  });

  it('base zero: dois pesos abaixo de meio centavo (0,004 + 0,004) caem no crédito único em 3.1, sem dividir por zero', () => {
    expect(splitRevenueCredit(1, { serviceReais: 0.004, productReais: 0.004 })).toEqual([
      { accountCode: SERVICE_REVENUE_ACCOUNT, debitCents: 0, creditCents: 1 },
    ]);
  });

  it('peso sub-centavo entra pelo corpo exato: 1,005 + 1,005 pesam 101 e 101 (o float dava 100 e 100) e 1,005 + 0,285 somam o total', () => {
    const iguais = splitRevenueCredit(201, { serviceReais: 1.005, productReais: 1.005 });
    expect([cents(iguais, SERVICE_REVENUE_ACCOUNT), cents(iguais, RESALE_REVENUE_ACCOUNT)]).toEqual([101, 100]);
    // 13 000 × 101/130 = 10 100 exato; com pesos do float (100 e 28) seria 10 156.
    const mista = splitRevenueCredit(13_000, { serviceReais: 1.005, productReais: 0.285 });
    expect([cents(mista, SERVICE_REVENUE_ACCOUNT), cents(mista, RESALE_REVENUE_ACCOUNT)]).toEqual([10_100, 2_900]);
  });

  it('sem decomposição utilizável continua tudo em 3.1 (compatibilidade)', () => {
    expect(splitRevenueCredit(1234)).toEqual([{ accountCode: SERVICE_REVENUE_ACCOUNT, debitCents: 0, creditCents: 1234 }]);
    expect(splitRevenueCredit(1234, { serviceReais: 0, productReais: 0 })).toEqual([
      { accountCode: SERVICE_REVENUE_ACCOUNT, debitCents: 0, creditCents: 1234 },
    ]);
  });
});
