/**
 * O cookie de sessão (BE-INCR-FIX-AUTH-CONTA-19). Único lugar que conhece o nome novo e os atributos.
 *
 * Em produção o prefixo `__Host-` faz o navegador recusar cookie posto por outro subdomínio; ele exige `Secure`,
 * `Path=/` e nenhum `Domain`, inclusive na hora de apagar.
 */
import type { CookieOptions, Request, Response } from 'express';

const IS_PRODUCTION = process.env.NODE_ENV === 'production';

export const SESSION_COOKIE = IS_PRODUCTION ? '__Host-lumi_session' : 'lumi_session';

/** Por onde a sessão chegou. */
export type SessionTransport = 'bearer' | 'cookie' | 'legacy-cookie';
export interface SessionCredential {
  token: string;
  transport: SessionTransport;
}

const ATTRIBUTES: CookieOptions = { httpOnly: true, path: '/', sameSite: 'strict', secure: IS_PRODUCTION };

/** `exp` é o do próprio token (segundos desde 1970): o cookie vive até quando o token vale. */
export function setSessionCookie(res: Response, token: string, exp: number): void {
  res.cookie(SESSION_COOKIE, token, { ...ATTRIBUTES, maxAge: (exp - Math.floor(Date.now() / 1000)) * 1000 });
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE, ATTRIBUTES);
}

/**
 * O desafio entre a senha e o segundo fator (BRIEF SEGUNDO-FATOR escolha 11): só viaja para `/api/auth`. Sem `__Host-`,
 * que exigiria `Path=/`.
 */
export const CHALLENGE_COOKIE = 'lumi_mfa';
const CHALLENGE_ATTRIBUTES: CookieOptions = { ...ATTRIBUTES, path: '/api/auth' };

export function setChallengeCookie(res: Response, token: string, ttlSeconds: number): void {
  res.cookie(CHALLENGE_COOKIE, token, { ...CHALLENGE_ATTRIBUTES, maxAge: ttlSeconds * 1000 });
}

export function clearChallengeCookie(res: Response): void {
  res.clearCookie(CHALLENGE_COOKIE, CHALLENGE_ATTRIBUTES);
}

export function readChallengeCookie(req: Request): string | undefined {
  return readCookie(req, CHALLENGE_COOKIE);
}

/**
 * A chave do aparelho lembrado (SEGUNDO-FATOR item 35): dispensa o código, nunca a senha. Só viaja para `/api/auth`, e
 * sobrevive ao logout.
 */
export const TRUSTED_DEVICE_COOKIE = 'lumi_td';

export function readTrustedDeviceCookie(req: Request): string | undefined {
  return readCookie(req, TRUSTED_DEVICE_COOKIE);
}

export function setTrustedDeviceCookie(res: Response, key: string, ttlMs: number): void {
  res.cookie(TRUSTED_DEVICE_COOKIE, key, { ...CHALLENGE_ATTRIBUTES, maxAge: ttlMs });
}

export function clearTrustedDeviceCookie(res: Response): void {
  res.clearCookie(TRUSTED_DEVICE_COOKIE, CHALLENGE_ATTRIBUTES);
}

/**
 * Valor de um cookie do pedido. Valor com codificação quebrada volta cru: a verificação do token o recusa (401), em vez
 * de ele passar por ausente.
 */
export function readCookie(req: Request, name: string): string | undefined {
  const pair = req.headers.cookie
    ?.split(';')
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${name}=`));
  if (!pair) return undefined;
  const raw = pair.slice(name.length + 1);
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export function readSessionCookie(req: Request): string | undefined {
  return readCookie(req, SESSION_COOKIE);
}
