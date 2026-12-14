import { ResetSystemSchema } from '@/features/onboarding/dtos/ResetSystem.dto';

/**
 * Confirmação digitada do reset (BE-INCR-RESET-CONSISTENTE, nó I7; PR estreito de 14/12/2026).
 * O reset só roda com o texto exato "RESETAR" no corpo: sem isso, nada é apagado.
 */
describe('ResetSystemSchema — confirmação digitada do reset', () => {
  it('recusa corpo vazio', () => {
    expect(ResetSystemSchema.safeParse(undefined).success).toBe(false);
    expect(ResetSystemSchema.safeParse({}).success).toBe(false);
  });

  it('recusa variações do texto (minúsculas, espaço, outra palavra)', () => {
    expect(ResetSystemSchema.safeParse({ confirm: 'resetar' }).success).toBe(false);
    expect(ResetSystemSchema.safeParse({ confirm: 'RESETAR ' }).success).toBe(false);
    expect(ResetSystemSchema.safeParse({ confirm: 'sim' }).success).toBe(false);
  });

  it('aceita exatamente "RESETAR"', () => {
    expect(ResetSystemSchema.safeParse({ confirm: 'RESETAR' }).success).toBe(true);
  });
});
