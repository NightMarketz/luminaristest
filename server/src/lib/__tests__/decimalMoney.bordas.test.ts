import { centsFromReais } from '../../features/accountingBinding/domain/interpreter/money';
import { MODO_REAIS_PARA_CENTAVOS } from '../decimalMoney';
import { reaisToCents } from '../saleLine';
import { MAX_CENTS } from '../../features/accounting/models/money';

/**
 * CENTAVOS-EXATOS PR-3 (BRIEF §3 itens 9 e 13) — a virada, provada nas BORDAS REAIS, sem mock: com o modo vigente
 * (`MEIO_PARA_CIMA_DECIMAL`) os dois conversores vivos dão o meio-para-cima decimal no sub-centavo e NÃO mudam nenhum valor
 * de 2 casas. (O roteamento em si — as bordas seguem o núcleo — está em `decimalMoney.roteamento.test.ts`, com o núcleo trocado.)
 */
describe('CENTAVOS-EXATOS PR-3 — as bordas reais usam o corpo exato', () => {
  it('o modo vigente é MEIO_PARA_CIMA_DECIMAL', () => {
    expect(MODO_REAIS_PARA_CENTAVOS).toBe('MEIO_PARA_CIMA_DECIMAL');
  });

  it.each([
    [1.005, 101],
    [0.285, 29],
    [8.665, 867],
    [86.655, 8666],
    [1500.5, 150050],
  ])('reaisToCents(%s) = %i e centsFromReais(%s) = %i (meio-para-cima decimal)', (x, esperado) => {
    expect(reaisToCents(x)).toBe(esperado);
    expect(centsFromReais(x, 'ctx')).toBe(esperado);
  });

  it('valor de 2 casas não muda: nas duas bordas, R$ 0,01 … 2.000,00 e uma amostra até o teto MAX_CENTS dão Math.round(x*100)', () => {
    const diferentes: number[] = [];
    const confere = (k: number) => {
      const x = k / 100;
      const antes = Math.round(x * 100);
      if (antes !== k || reaisToCents(x) !== antes || centsFromReais(x, 'ctx') !== antes) diferentes.push(k);
    };
    for (let k = 1; k <= 200_000; k += 1) confere(k);
    const passo = Math.floor(MAX_CENTS / 99_991); // amostra determinística; 99 991 é primo, então os centavos finais variam
    for (let k = MAX_CENTS; k > 0; k -= passo) confere(k);
    expect(diferentes).toEqual([]);
  });
});
