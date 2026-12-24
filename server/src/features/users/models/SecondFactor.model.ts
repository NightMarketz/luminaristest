/**
 * Segundo fator no login (BRIEF BE-INCR-SEGUNDO-FATOR-LOGIN, PR-2). Segredo, código e frase nunca vão a log, trilha ou
 * mensagem de erro; os erros daqui são textos fixos.
 */
import { z } from 'zod';
import { AppError } from '../../../lib/errors';
import type { KeyringSpec } from '../../../lib/secretBox';
import type { SafeUserProfile } from '../public/user.types';

/** Keyring próprio (escolha 7): sem ele, ligar e conferir código respondem 503; nunca grava em claro. */
export const AUTH_TOTP_KEYRING: KeyringSpec = {
  prefix: 'AUTH_TOTP',
  missingCode: 'second_factor_key_missing',
  label: 'do segundo fator',
};

export const TOTP_ISSUER = 'Luminaris';
/** Conferências de código ou de frase por janela (item 9). */
export const MAX_ATTEMPTS = 5;
export const ATTEMPT_WINDOW_MS = 3600 * 1000;
/** Vida da frase pendente, a única que existe cifrada (escolha 3). */
export const PENDING_TTL_MS = 900 * 1000;

export const SECOND_FACTOR_ENABLED = 'second_factor.enabled';
export const SECOND_FACTOR_DISABLED = 'second_factor.disabled';
export const SECOND_FACTOR_PHRASE_CHANGED = 'second_factor.recovery_phrase_changed';
export const SECOND_FACTOR_PHRASE_USED = 'second_factor.recovery_phrase_used';
export const SECOND_FACTOR_RESET = 'second_factor.reset';

/** Bloqueio por excesso de conferências: 400 com sessão (escolha 14), 429 no login; `retryAfterSeconds` vai ao corpo. */
export class SecondFactorLockedError extends AppError {
  constructor(public readonly retryAfterSeconds: number, statusCode = 400) {
    super('Muitas tentativas. Tente mais tarde.', statusCode, 'SECOND_FACTOR_LOCKED');
    Object.setPrototypeOf(this, SecondFactorLockedError.prototype);
  }
}

export const TotpCodeSchema = z.string().regex(/^\d{6}$/);
export const ConfirmWordsSchema = z
  .array(z.object({ position: z.number().int().min(1).max(12), word: z.string().min(1).max(32) }).strict())
  .length(3);
export type ConfirmWords = z.infer<typeof ConfirmWordsSchema>;

/** A frase sai uma vez, na resposta que a criou. */
export interface PhraseOnce {
  recoveryPhrase: string[];
  confirmPositions: number[];
}
export interface SecondFactorSetup extends PhraseOnce {
  secret: string;
  otpauthUri: string;
}
export interface SecondFactorStatus {
  enabled: boolean;
  enabledAt: string | null;
  recoveryPhraseCreatedAt: string | null;
  setupPending: boolean;
  phoneLast4: string | null;
}

/** O que o passo 2 do login entrega à rota para ela assinar a sessão. */
export interface SecondFactorLogin {
  user: SafeUserProfile;
  tokenVersion: number;
  rememberMe: boolean;
}

export interface IUserSecondFactor {
  id: string;
  userId: string;
  secret: Uint8Array;
  keyVersion: number;
  enabledAt: Date | null;
  lastCounter: number | null;
  failedSince: Date | null;
  recoveryCreatedAt: Date | null;
  pendingRecovery: Uint8Array | null;
  pendingRecoveryKeyVersion: number | null;
  pendingRecoveryHash: string | null;
  pendingPositions: string | null;
  pendingRecoveryAt: Date | null;
}

/** Colunas da frase pendente, gravadas e apagadas sempre juntas. */
export interface PendingRecovery {
  pendingRecovery: Uint8Array<ArrayBuffer>;
  pendingRecoveryKeyVersion: number;
  pendingRecoveryHash: string;
  pendingPositions: string;
  pendingRecoveryAt: Date;
}
export const NO_PENDING_RECOVERY = {
  pendingRecovery: null,
  pendingRecoveryKeyVersion: null,
  pendingRecoveryHash: null,
  pendingPositions: null,
  pendingRecoveryAt: null,
} as const;
