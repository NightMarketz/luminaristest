import { isRestrictedGtin, isValidGtin } from '../gtin';

describe('isValidGtin (CP-14)', () => {
  it.each(['7891000315507', '96385074', '036000291452', '10012345678902', '4006381333931'])('aceita %s', (code) => {
    expect(isValidGtin(code)).toBe(true);
  });

  it.each([
    ['dígito errado', '7891000315508'],
    ['dois dígitos vizinhos trocados', '7891000351507'],
    ['tamanho que não é GTIN', '78910003155'],
    ['letra', '789100031550A'],
    ['espaço', ' 7891000315507'],
    ['vazio', ''],
  ])('recusa %s', (_caso, code) => {
    expect(isValidGtin(code)).toBe(false);
  });
});

describe('isRestrictedGtin (CP-19)', () => {
  it.each([
    ['balança e loja, EAN-13 com prefixo 2', '2000000000008'],
    ['EAN-13 com prefixo 020', '0200000000004'],
    ['EAN-13 com prefixo 040', '0400000000008'],
    ['UPC-A que começa com 2', '200000000004'],
    ['GTIN-8 com prefixo 2', '20000004'],
    ['GTIN-14 com prefixo 2 depois da embalagem', '12000000000005'],
  ])('%s é de circulação restrita', (_caso, code) => {
    expect(isRestrictedGtin(code)).toBe(true);
  });

  it.each(['7891000315507', '96385074', '036000291452', '10012345678902', '4006381333931', '', 'ABC'])('%s não é', (code) => {
    expect(isRestrictedGtin(code)).toBe(false);
  });
});
