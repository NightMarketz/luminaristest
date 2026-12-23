/**
 * O ponto de saída para a API com a sessão em cookie `httpOnly` (BE-INCR-FIX-AUTH-CONTA-19, item 8): resolve a base,
 * manda o cookie (`credentials: 'include'`) e nunca põe `Authorization`. O `apiClient` força JSON e lê a resposta como
 * texto, então envio multipart e download de binário chamam daqui.
 */

/** Base da API vista pelo navegador. */
export function apiBaseUrl(): string {
  return process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:3001/api';
}

/** No servidor do Next, base relativa (`/api`) não resolve: vale a interna, ou a pública quando absoluta. */
function serverBaseUrl(): string {
  const internal = process.env.API_INTERNAL_BASE_URL;
  if (internal) return internal;
  const base = apiBaseUrl();
  if (/^https?:\/\//.test(base)) return base;
  throw new Error('API_INTERNAL_BASE_URL não definida e NEXT_PUBLIC_API_BASE_URL é relativa: o servidor não alcança a API.');
}

/** `cookie` é o cabeçalho `Cookie` do pedido em SSR; no navegador é ignorado, porque quem manda o cookie é ele. */
export async function apiFetch(path: string, init: RequestInit & { cookie?: string } = {}): Promise<Response> {
  const { cookie, ...request } = init;
  const onServer = typeof window === 'undefined';
  if (onServer && cookie) {
    const headers = new Headers(request.headers);
    headers.set('cookie', cookie);
    request.headers = headers;
  }
  return fetch(`${onServer ? serverBaseUrl() : apiBaseUrl()}${path}`, { ...request, credentials: 'include' });
}
