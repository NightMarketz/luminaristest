import { isValidGtin } from '../gtin';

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
