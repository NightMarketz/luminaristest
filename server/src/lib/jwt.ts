import jwt, { type Secret, type SignOptions } from 'jsonwebtoken';
import { Request } from 'express';
import { logger } from './logger';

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

export function getAuthToken(req: Request): string | undefined {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    let token = authHeader.split(' ')[1]?.trim();
    // Strip potential quotes if present (some clients add them)
    if (token && token.startsWith('"') && token.endsWith('"')) {
      token = token.substring(1, token.length - 1);
    }
    if (token) {
      return token;
    }
  }
  // Fallback: try reading from cookies if Authorization header is missing
  const cookieHeader = req.headers.cookie;
  if (cookieHeader) {
    try {
      const cookies = cookieHeader.split(';').map((c) => c.trim());
      const authCookie = cookies.find((c) => c.startsWith('auth_token='));
      if (authCookie) {
        let token = decodeURIComponent(authCookie.split('=')[1] || '').trim();
        // Strip potential quotes
        if (token.startsWith('"') && token.endsWith('"')) {
          token = token.substring(1, token.length - 1);
        }
        if (token) {
          return token;
        }
      }
    } catch (e) {
      // warn: a malformed cookie is a client condition, not a server defect (F-OBS-2).
      logger.warn('[jwt] Error parsing cookies', { error: e });
    }
  }
  return undefined;
}
