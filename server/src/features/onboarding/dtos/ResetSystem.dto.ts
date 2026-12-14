import { z } from 'zod';

/** Texto que o usuário digita para confirmar o reset do sistema. Exato: maiúsculas, sem espaço extra. */
export const RESET_CONFIRMATION_TEXT = 'RESETAR';

/**
 * Corpo do `DELETE /api/dashboard/system` (BE-INCR-RESET-CONSISTENTE, nó I7; confirmação digitada, 14/12/2026).
 * Sem o texto exato, o reset não roda e nada é apagado.
 */
export const ResetSystemSchema = z.object({
  confirm: z.literal(RESET_CONFIRMATION_TEXT),
});

export type ResetSystemInput = z.infer<typeof ResetSystemSchema>;
