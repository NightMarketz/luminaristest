import { describe, it, expect } from 'vitest';
import { isValidGtin } from '../gtin';

// Mesma lista de `server/src/lib/__tests__/gtin.test.ts`: os dois lados têm de concordar.
describe('isValidGtin (CP-14)', () => {
  it.each(['7891000315507', '96385074', '036000291452', '10012345678902', '4006381333931'])('aceita %s', (code) => {
    expect(isValidGtin(code)).toBe(true);
  });

  it.each(['7891000315508', '7891000351507', '78910003155', '789100031550A', ' 7891000315507', ''])('recusa "%s"', (code) => {
    expect(isValidGtin(code)).toBe(false);
  });
});
