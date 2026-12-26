import type { TFunction } from 'i18next';
import { resolveErrorMessage } from '../../../lib/utils/error-handler';

/** Campos que o servidor manda no corpo do erro e o `apiClient` copia para o `Error`. */
export interface SecondFactorApiError {
  code?: string;
  status?: number;
  retryAfterSeconds?: number;
}

export function errorCodeOf(err: unknown): string | undefined {
  return (err as SecondFactorApiError | null)?.code;
}

/** Tempo que falta num bloqueio; minuto começado conta inteiro. */
function waitTime(seconds: number): string {
  return seconds >= 60 ? `${Math.ceil(seconds / 60)} min` : `${seconds} s`;
}

export function secondFactorErrorMessage(err: unknown, t: TFunction): string {
  const { code, status, retryAfterSeconds } = (err ?? {}) as SecondFactorApiError;
  if (code === 'SECOND_FACTOR_LOCKED' && retryAfterSeconds) {
    return t('secondFactor.locked', { time: waitTime(retryAfterSeconds) });
  }
  if (code === 'SECOND_FACTOR_INVALID') return t('secondFactor.invalidCode');
  if (code === 'CURRENT_PASSWORD_INVALID') return t('secondFactor.wrongPassword');
  if (code === 'RECOVERY_PHRASE_MISMATCH') return t('secondFactor.wordsMismatch');
  if (code === 'SECOND_FACTOR_SETUP_EXPIRED' || code === 'RECOVERY_PHRASE_EXPIRED') return t('secondFactor.setupExpired');
  if (code === 'SECOND_FACTOR_RESET_NEEDS_REQUEST') return t('secondFactor.needsRequest');
  if (code === 'SECOND_FACTOR_NOT_ENABLED') return t('secondFactor.notEnabled');
  // 429 sem tempo: o limite por endereço do login ou o de senha errada.
  if (status === 429) return t('secondFactor.tooMany');
  if (status === 503) return t('secondFactor.unavailable');
  return resolveErrorMessage(err, t);
}
