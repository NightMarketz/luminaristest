/**
 * Como o Express casa um caminho e um método. Compartilhado por `auth.ts` e `tenantMemberGate.ts`: o gate do
 * funcionário tem de decidir sobre o mesmo caminho que o roteador vê. Divergir do roteador é o que foi o
 * RISK-SEC-AUTH-001.
 */

/** Whole-segment prefix match: '/api/users' matches '/api/users/1' but never '/api/usersx'. */
export function matchesSegmentPrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(prefix + '/');
}

/**
 * Normalizes a request path for routing decisions the same way Express matches it:
 * query string dropped, case folded, trailing slashes removed.
 */
export function normalizeForMatch(rawPath: string): string {
  const trimmed = rawPath.replace(/\/+$/, '');
  return (trimmed === '' ? '/' : trimmed).toLowerCase();
}

export function isApiPath(pathname: string): boolean {
  return matchesSegmentPrefix(pathname, '/api');
}

/**
 * The method the router will actually dispatch on. Express serves HEAD from a GET handler
 * (verified: HEAD on a GET-only route returns 200; no other verb is derived), so every rule
 * keyed by method must fold it — a rule that reads the raw method sees `HEAD !== 'GET'` and
 * silently stops applying. Mirroring the router is the rule, and each function that matches a
 * method must use this: divergence from the router is what RISK-SEC-AUTH-001 was made of.
 */
export function routedMethod(method: string): string {
  return method === 'HEAD' ? 'GET' : method;
}
