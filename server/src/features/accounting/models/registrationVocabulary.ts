import { ValidationError } from '../../../lib/errors';

/**
 * BE-INCR-PAIS-NA-BORDA-F5 P5 (molde do F-F3-1 a): código que o país define. O DTO só confere a sintaxe
 * (`REGIME_CODE_RE`); se o código existe, quem diz é a `RegistrationVocabularyPort`, no serviço.
 */
export const REGIME_CODE_RE = /^[A-Z][A-Z0-9_]{1,31}$/;
export const REGIME_CODE_MSG = 'regime: maiúsculas, dígitos e _ (2 a 32)';

export type RegistrationCodeError = 'REGIME_EMPRESA_DESCONHECIDO' | 'REGIME_CONTRAPARTE_DESCONHECIDO' | 'QUALIFICACAO_SIGNATARIO_DESCONHECIDA';

/** Código fora da lista do país ⇒ 400 com `errorCode` e o campo em `details`. Campo sem valor não se confere. */
export function assertKnownCodes(
  errorCode: RegistrationCodeError,
  checks: Record<string, { code: string | null | undefined; accepted: readonly string[] }>,
): void {
  const details: Record<string, string[]> = {};
  for (const [field, { code, accepted }] of Object.entries(checks)) {
    if (code != null && !accepted.includes(code)) details[field] = [`${field}: '${code}' não está na lista de códigos aceitos.`];
  }
  const erros = Object.values(details).flat();
  if (erros.length > 0) throw new ValidationError(erros.join(' '), details, errorCode);
}
