import { createHmac } from 'node:crypto';
import jwt, { type Secret, type SignOptions } from 'jsonwebtoken';
import { Request } from 'express';
import { readCookie, readSessionCookie, type SessionCredential } from './sessionCookie';

const _rawSecret = process.env.JWT_SECRET;
if (!_rawSecret) {
  throw new Error('[FATAL] JWT_SECRET environment variable is not set. Cannot start server.');
}
if (_rawSecret.length < 32) {
  throw new Error('[FATAL] JWT_SECRET must be at least 32 characters');
}
const JWT_SECRET: Secret = _rawSecret;
/** Sessão sem "lembrar-me": 24 h, o mesmo prazo do cookie da tela. A variável de ambiente, se definida, manda. */
const DEFAULT_SESSION_EXPIRES_IN = '24h';
const JWT_EXPIRES_IN = ((process.env.JWT_EXPIRES_IN as string | undefined) || DEFAULT_SESSION_EXPIRES_IN) as SignOptions['expiresIn'];
/** "Lembrar-me" no login (§3.4 #16, dono 2026-10-22): 30 dias; o cookie do FE usa o mesmo prazo. */
const JWT_REMEMBER_EXPIRES_IN: SignOptions['expiresIn'] = '30d';

interface JWTPayload {
  id: string;
  username: string;
  role: string;
  userId?: string;
  email?: string;
  name?: string;
  /** User.tokenVersion at issue time; absent = 0 (tokens issued before §3.4 #3). */
  tokenVersion?: number;
  /** Expiry (epoch seconds), set by `jsonwebtoken` on verification. */
  exp?: number;
}

/**
 * Signs a session token. `expiresAt` (epoch seconds) fixes the deadline to an existing session's — used when a session is
 * re-issued (own password change) so the new token lives exactly as long as the one it replaces, neither longer nor shorter.
 * Without it the deadline is the usual one for the login (`rememberMe` → 30d, otherwise JWT_EXPIRES_IN).
 */
export function generateToken(payload: JWTPayload, opts: { rememberMe?: boolean; expiresAt?: number } = {}): string {
  if (opts.expiresAt !== undefined) {
    return jwt.sign({ ...payload, exp: opts.expiresAt } as object, JWT_SECRET, { algorithm: 'HS256' });
  }
  const options: SignOptions = { expiresIn: opts.rememberMe ? JWT_REMEMBER_EXPIRES_IN : JWT_EXPIRES_IN, algorithm: 'HS256' };
  return jwt.sign(payload as object, JWT_SECRET, options);
}

export function verifyToken(token: string): JWTPayload {
  return jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] }) as JWTPayload;
}

/**
 * Desafio entre a senha e o segundo fator (BRIEF SEGUNDO-FATOR escolha 11, item 28). A chave é derivada da
 * `JWT_SECRET`: o desafio nunca vale como sessão, e a sessão nunca vale como desafio.
 */
const CHALLENGE_SECRET = createHmac('sha256', _rawSecret).update('lumi:second-factor-challenge').digest();
export const CHALLENGE_TTL_SECONDS = 300;

export interface SecondFactorChallenge {
  userId: string;
  tokenVersion: number;
  /** A escolha de "lembrar-me" feita no passo da senha: manda no prazo da sessão. */
  rememberMe: boolean;
}

export function generateChallengeToken(challenge: SecondFactorChallenge): string {
  return jwt.sign({ ...challenge }, CHALLENGE_SECRET, { algorithm: 'HS256', expiresIn: CHALLENGE_TTL_SECONDS });
}

/** `null` para ausente, vencido, adulterado ou assinado com outra chave. */
export function readChallengeToken(token: string | undefined): SecondFactorChallenge | null {
  if (!token) return null;
  try {
    const { userId, tokenVersion, rememberMe } = jwt.verify(token, CHALLENGE_SECRET, {
      algorithms: ['HS256'],
    }) as SecondFactorChallenge;
    return { userId, tokenVersion, rememberMe };
  } catch {
    return null;
  }
}

/** Tira aspas que alguns clientes põem em volta do token. */
function unquote(value: string | undefined): string {
  const token = (value ?? '').trim();
  return token.startsWith('"') && token.endsWith('"') ? token.substring(1, token.length - 1) : token;
}

/** A sessão do pedido e por onde ela veio. Precedência: `Authorization` > cookie novo > cookie antigo. */
export function getAuthToken(req: Request): SessionCredential | undefined {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = unquote(authHeader.split(' ')[1]);
    if (token) return { token, transport: 'bearer' };
  }
  const token = unquote(readSessionCookie(req));
  if (token) return { token, transport: 'cookie' };
  const legacy = unquote(readCookie(req, 'auth_token'));
  if (legacy) return { token: legacy, transport: 'legacy-cookie' };
  return undefined;
}
