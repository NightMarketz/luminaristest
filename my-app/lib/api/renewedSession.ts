import { setCookie } from 'cookies-next';

/** Sessão nova que o servidor devolve a quem troca a própria senha (as outras sessões da conta caem). */
export interface RenewedSession {
  token: string;
  /** Mesmo prazo da sessão que ela substitui (ISO). */
  expiresAt: string;
}

/**
 * Guarda a sessão nova no lugar da antiga, para quem trocou a própria senha seguir logado neste aparelho.
 * O cookie vale até o prazo do token (o mesmo da sessão antiga), nem mais nem menos que o token.
 */
export function storeRenewedSession(session: RenewedSession, now: number = Date.now()): void {
  const maxAge = Math.floor((new Date(session.expiresAt).getTime() - now) / 1000);
  if (!Number.isFinite(maxAge) || maxAge <= 0) return; // prazo inválido ou vencido: deixa a sessão cair pelo fluxo normal
  setCookie('auth_token', session.token, {
    maxAge,
    path: '/',
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
  });
}
