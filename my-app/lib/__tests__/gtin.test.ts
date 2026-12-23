import { describe, it, expect } from 'vitest';
import { isRestrictedGtin, isValidGtin } from '../gtin';

// Mesma lista de `server/src/lib/__tests__/gtin.test.ts`: os dois lados têm de concordar.
describe('isValidGtin (CP-14)', () => {
  it.each(['7891000315507', '96385074', '036000291452', '10012345678902', '4006381333931'])('aceita %s', (code) => {
    expect(isValidGtin(code)).toBe(true);
  });

  it.each(['7891000315508', '7891000351507', '78910003155', '789100031550A', ' 7891000315507', ''])('recusa "%s"', (code) => {
    expect(isValidGtin(code)).toBe(false);
  });
});

describe('isRestrictedGtin (CP-21)', () => {
  it.each(['2000000000008', '0200000000004', '0400000000008', '200000000004', '20000004', '12000000000005'])('%s é de circulação restrita', (code) => {
    expect(isRestrictedGtin(code)).toBe(true);
  });

  it.each(['7891000315507', '96385074', '036000291452', '10012345678902', '4006381333931', '', 'ABC'])('%s não é', (code) => {
    expect(isRestrictedGtin(code)).toBe(false);
  });
});
