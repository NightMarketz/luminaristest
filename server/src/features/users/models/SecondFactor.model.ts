/**
 * Segundo fator no login (BRIEF BE-INCR-SEGUNDO-FATOR-LOGIN, PR-2). Segredo, código e frase nunca vão a log, trilha ou
 * mensagem de erro; os erros daqui são textos fixos.
 */
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { AppError } from '../../../lib/errors';
import type { KeyringSpec } from '../../../lib/secretBox';
import type { IUser } from '../public/user.types';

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
export const SECOND_FACTOR_RESET_REQUESTED = 'second_factor.reset_requested';
export const SECOND_FACTOR_RESET_CANCELLED = 'second_factor.reset_cancelled';
export const SECOND_FACTOR_RESET_EXPIRED = 'second_factor.reset_expired';
export const SECOND_FACTOR_DEVICE_REMEMBERED = 'second_factor.device_remembered';
export const SECOND_FACTOR_DEVICE_REVOKED = 'second_factor.device_revoked';

/** Aparelho lembrado (item 35): por quanto tempo dispensa o código. */
export const TRUSTED_DEVICE_TTL_MS = 90 * 24 * 3600 * 1000;

/** O banco guarda só isto da chave do cookie. */
export const deviceKeyHash = (key: string): string => createHash('sha256').update(key).digest('hex');

const BROWSERS: [RegExp, string][] = [
  [/Edg(e|A|iOS)?\//, 'Edge'],
  [/OPR\//, 'Opera'],
  [/SamsungBrowser\//, 'Samsung Internet'],
  [/(Firefox|FxiOS)\//, 'Firefox'],
  [/(Chrome|CriOS)\//, 'Chrome'],
  [/Version\/.*Safari\//, 'Safari'],
];
const SYSTEMS: [RegExp, string][] = [
  [/iPhone|iPad|iPod/, 'iOS'],
  [/Android/, 'Android'],
  [/Windows/, 'Windows'],
  [/Mac OS X/, 'macOS'],
  [/CrOS/, 'ChromeOS'],
  [/Linux/, 'Linux'],
];

/** O `User-Agent` é texto de fora: dele só sai nome desta lista, nunca um pedaço do que chegou. */
export function trustedDeviceLabel(userAgent: string | undefined): string {
  const text = (userAgent ?? '').slice(0, 512);
  return [BROWSERS, SYSTEMS]
    .map((list) => list.find(([pattern]) => pattern.test(text))?.[1])
    .filter(Boolean)
    .join(' · ');
}

/** O que a lista mostra: nem a chave, nem o resumo. */
export type TrustedDeviceView = { id: string; label: string; createdAt: string; expiresAt: string; current: boolean };

export interface ITrustedDevice {
  id: string;
  userId: string;
  keyHash: string;
  label: string;
  expiresAt: Date;
  createdAt: Date;
}

/** Pedido de liberação (itens 45 a 51): espera até poder efetivar e prazo para efetivar depois disso. */
export const RESET_WAIT_MS = 24 * 3600 * 1000;
export const RESET_TTL_MS = 168 * 3600 * 1000;
export const RESET_DOCUMENT_TYPES = ['RG', 'CNH', 'PASSAPORTE', 'RNE', 'OUTRO'] as const;
export type ResetDocumentType = (typeof RESET_DOCUMENT_TYPES)[number];

/**
 * Texto digitado pela equipe (operador, conferente, motivo). Fica no pedido e na trilha, que não guardam documento,
 * CNPJ, telefone nem e-mail: `@` e 5 dígitos ou mais (com ou sem pontuação) são recusados.
 */
export const ResetTeamTextSchema = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .refine((v) => !v.includes('@') && !/\d(?:[\s().\/-]*\d){4,}/.test(v), 'sem e-mail nem número de documento ou telefone');

export interface IResetRequest {
  id: string;
  userId: string;
  status: string;
  availableAt: Date;
  expiresAt: Date;
  createdAt: Date;
  checks: string;
}
export type NewResetRequest = Omit<IResetRequest, 'id' | 'status'> & {
  requestedBy: string;
  verifiedBy: string;
  documentType: ResetDocumentType;
};
/** Para quem a equipe avisa antes de abrir o pedido. */
export interface ResetNotices {
  phone: string | null;
  previous: string[];
}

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
  /** Pedido de liberação aberto e ainda não vencido (item 51). Sem nomes da equipe. */
  resetRequest: { requestedAt: string; availableAt: string } | null;
}

/** O que o passo 2 do login entrega à rota para ela assinar a sessão. */
export interface SecondFactorLogin {
  user: Omit<IUser, 'password'>;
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
