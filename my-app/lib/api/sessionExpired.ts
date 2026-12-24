/**
 * 401 numa chamada do apiClient fora das rotas de entrada = sessão possivelmente expirada (não há rota de refresh no
 * servidor). O client avisa por este evento de `window`; o AuthProvider confirma uma vez no `/auth/me` e encerra a sessão
 * na hora, sem esperar a próxima navegação (ACHADOS-2026-10-19 §3.5 item 4). Fora do módulo do client para o AuthContext poder importar.
 */
export const SESSION_EXPIRED_EVENT = 'luminaris:session-expired';

export function emitSessionExpired(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
}

let renewal: Promise<unknown> = Promise.resolve();

/**
 * Pedido que troca o cookie de sessão (a troca da própria senha). Um 401 de pedido em voo pode chegar antes da resposta
 * que traz o cookie novo: quem vai confirmar a sessão espera este pedido terminar.
 */
export function trackSessionRenewal<T>(request: Promise<T>): Promise<T> {
  renewal = request.catch(() => undefined);
  return request;
}

export function sessionRenewalSettled(): Promise<unknown> {
  return renewal;
}
