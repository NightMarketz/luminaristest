import type { Request, Response, NextFunction } from 'express';
import { verifyToken, getAuthToken } from '@/lib/jwt';
import { getFactory } from '@/lib/factory';
import { logger } from '@/lib/logger';
import { requestContext } from '@/lib/requestContext';
import { accessFromMembership } from '@/features/tenantAccess/public';
import { clearSessionCookie, setSessionCookie } from '@/lib/sessionCookie';
import { rejectForeignOrigin } from './originGuard';
import { isApiPath, matchesSegmentPrefix, normalizeForMatch, routedMethod } from './requestRouting';

/**
 * Identity headers this middleware injects for downstream handlers (getUserContext,
 * authUtils, AnalyticsResolver). They carry authority, so any copy arriving on the inbound
 * request is a client-supplied spoof and is dropped before routing (RISK-SEC-AUTH-001).
 *
 * `x-user-timezone` is deliberately NOT in this list: it is legitimately sent by the
 * frontend (my-app/lib/api/api-client.ts), is never injected here, and grants no authority.
 */
const INBOUND_IDENTITY_HEADERS = [
  'x-user-id',
  'x-user-username',
  'x-user-role',
  'x-user-email',
  'x-user-name',
  'x-user-created-at',
  'x-user-updated-at',
  // USUARIOS-DO-TENANT UT-1.2 (I5): o dono dos dados. Só este middleware o escreve.
  'x-tenant-user-id',
] as const;

/**
 * Deny-by-default: every path under /api requires a valid JWT unless it is listed here.
 * Mounting a route grants no access — forgetting to list it fails closed (401), never open.
 *
 * Matching mirrors how Express matches: case-insensitive, trailing slash ignored, whole
 * segments, and NOT percent-decoded. That last one is deliberate — Express does not decode
 * when matching a mount path (verified against a live Express router: POST /api/ACCOUNTING/post
 * reaches the accounting router, while POST /api/%61ccounting/post 404s and never reaches it).
 * Decoding here would make this guard see a different path than the router does, and exactly
 * that kind of divergence produced RISK-SEC-AUTH-001. An encoded path matches no public rule
 * and is therefore denied.
 */
type PublicRule = { path: string; method: string; match: 'exact' | 'prefix' };

const publicApiRoutes: PublicRule[] = [
  { path: '/api', method: 'GET', match: 'exact' }, // API info banner
  { path: '/api/auth/login', method: 'POST', match: 'exact' },
  { path: '/api/auth/login/second-factor', method: 'POST', match: 'exact' }, // prova: o cookie de desafio
  { path: '/api/auth/register', method: 'POST', match: 'exact' },
  // BE-INCR-RECUPERAR-SENHA item 22 — quem esqueceu a senha não tem sessão; a prova é o segredo do link. Nunca `prefix`:
  // debaixo do mesmo caminho nasce rota que exige sessão.
  { path: '/api/auth/password-reset/request', method: 'POST', match: 'exact' },
  { path: '/api/auth/password-reset/confirm', method: 'POST', match: 'exact' },
  { path: '/api/users', method: 'POST', match: 'exact' }, // public user registration
  { path: '/api/docs', method: 'GET', match: 'prefix' }, // swagger UI + openapi.json + static
  // BE-INCR-DFE (nó X10b, item 28, F-DFE-12) — o parceiro não tem credencial de sessão; a
  // verificação é `porta.verifyWebhook` (assinatura), não JWT. POST apenas — HEAD deriva de GET
  // no Express (routedMethod acima), então nunca cai aqui por acidente.
  { path: '/api/nfe/dfe/webhook', method: 'POST', match: 'prefix' },
  // BE-INCR-PAYMENT-PROVIDER PR-2 (P2-5, PP-D4) — webhook do provedor de cobrança: sem sessão; a prova é a
  // assinatura `x-signature` com o segredo da conta do `:accountId`. POST apenas (GET/HEAD continuam 401).
  { path: '/api/payment-collection/webhook', method: 'POST', match: 'prefix' },
  // X10a PR-7 (EMENDA-PSC E-4) — retorno OAuth do PSC: quem chega é o navegador do titular, sem JWT. A prova é o
  // `state` (HMAC do keyring DFE_PSC) + a autorização pendente não expirada e não usada. GET exato.
  { path: '/api/accounting/psc-credentials/callback', method: 'GET', match: 'exact' },
  // X10a EMENDA-4 AL-5 — rotas do assinador local do caixa: não há sessão de usuário. A prova é o código de pareamento
  // ou o `Authorization: Bearer <token de dispositivo>` (middleware `dfeSignerDeviceAuth`, montado no próprio router).
  // GET (tarefas, AL-PR-3) e POST (pareamento, resultado).
  { path: '/api/dfe-assinador/v1', method: 'GET', match: 'prefix' },
  { path: '/api/dfe-assinador/v1', method: 'POST', match: 'prefix' },
  // USUARIOS-DO-TENANT — quem aceita um convite ainda não tem conta nem sessão. A prova é o token do convite
  // (256 bits, só o SHA-256 é gravado, vale 7 dias, uso único). Só o GET de prévia e o POST de aceite, caminho exato.
  { path: '/api/tenant-invites/preview', method: 'GET', match: 'exact' },
  { path: '/api/tenant-invites/accept', method: 'POST', match: 'exact' },
];

// Admin-only API paths with method checks (prefix match covers /api/users/:id).
const adminOnlyApiPaths: { path: string; method: string }[] = [
  { path: '/api/users', method: 'GET' },
  { path: '/api/users', method: 'DELETE' },
];

function isPublic(pathname: string, method: string): boolean {
  const effectiveMethod = routedMethod(method);
  return publicApiRoutes.some(
    (rule) =>
      rule.method === effectiveMethod &&
      (rule.match === 'exact' ? pathname === rule.path : matchesSegmentPrefix(pathname, rule.path))
  );
}

/** As rotas que abrem sessão sem ter uma, e as que trocam a senha sem ela. */
const SESSIONLESS_ACCOUNT_ROUTES = new Set([
  '/api/auth/login',
  '/api/auth/login/second-factor',
  '/api/auth/register',
  '/api/auth/password-reset/request',
  '/api/auth/password-reset/confirm',
]);

function isSessionEntry(pathname: string, method: string): boolean {
  return routedMethod(method) === 'POST' && SESSIONLESS_ACCOUNT_ROUTES.has(pathname);
}

function isAdminOnly(pathname: string, method: string): boolean {
  // Folded for the same reason as isPublic: without it, `HEAD /api/users` skipped this gate
  // entirely and the ADMIN-only handler ran for a USER token (200, with content-length as an
  // enumeration oracle). Same rule, both matchers — that symmetry is the invariant.
  const effectiveMethod = routedMethod(method);
  return adminOnlyApiPaths.some(
    (rule) => rule.method === effectiveMethod && matchesSegmentPrefix(pathname, rule.path)
  );
}

export async function authMiddleware(req: Request, res: Response, next: NextFunction): Promise<void> {
  // Strip spoofable identity headers up front, before any routing decision. Runs for every
  // request, including public and non-/api ones — nothing downstream may trust a header this
  // middleware did not itself set.
  for (const header of INBOUND_IDENTITY_HEADERS) {
    delete req.headers[header];
  }
  delete req.tenantAccess; // nunca herda acesso de funcionário posto fora deste middleware

  const method = req.method;
  // Routing decisions use the folded path; the raw path is kept for the self-update
  // check, where a user id must be compared byte-for-byte (folding would corrupt it).
  const rawPath = req.path.replace(/\/+$/, '') || '/';
  const pathname = normalizeForMatch(req.path);

  // Entrar e cadastrar gravam o cookie de sessão; pedir e confirmar a troca mexem na senha: de outro endereço, não passam. Sem `Origin` é cliente que não é
  // navegador. Aqui, antes da rota, a recusa não consome o limite de tentativas do login.
  if (isSessionEntry(pathname, method) && rejectForeignOrigin(req, res, pathname, { originRequired: false })) return;

  if (!isApiPath(pathname) || isPublic(pathname, method)) {
    return next();
  }

  const credential = getAuthToken(req);
  if (!credential) {
    res.status(401).json({ code: 'UNAUTHORIZED', message: 'Authentication required' });
    return;
  }
  const { token, transport } = credential;
  const fromCookie = transport !== 'bearer';
  // Sessão recusada que veio por cookie: o navegador não a apaga sozinho (o script não a alcança).
  const rejectSession = (): void => {
    if (fromCookie) clearSessionCookie(res);
    res.status(401).json({ code: 'UNAUTHORIZED', message: 'Invalid or expired token' });
  };
  // Depois de o token ser aceito, exceção é falha do servidor (a leitura no banco), não sessão recusada.
  let tokenRead = false;

  try {
    const payload = verifyToken(token);
    tokenRead = true;

    // §3.4 #3 — a token issued before the last logout, password change or role change carries an older version. A user that no
    // longer exists has no valid session either: every token this API issues (login, register) belongs to
    // an existing user row, so `null` answers like any other invalid token (same 401 body, no oracle).
    // A failed read throws into the catch below and ends in 503 — never in a pass-through.
    // §3.4 #20 — the same read carries the user's real createdAt/updatedAt (no second query).
    const authState = await getFactory().getUserService().getAuthState(String(payload.id || payload.userId || ''));
    if (authState === null) {
      rejectSession();
      return;
    }
    // Versão antiga responde 401 sem apagar o cookie: num pedido que ficou em voo durante a troca da própria senha, o
    // navegador já pode ter o cookie novo, com o mesmo nome. O velho é sobrescrito no próximo login.
    if ((payload.tokenVersion ?? 0) !== authState.tokenVersion) {
      res.status(401).json({ code: 'UNAUTHORIZED', message: 'Invalid or expired token' });
      return;
    }

    // USUARIOS-DO-TENANT UT-1.2 (item 5) — funcionário: o acesso vem na mesma leitura do `tokenVersion`, sem cache, então
    // papel trocado e desligamento valem na próxima requisição. Vínculo `REVOKED` responde igual ao token inválido.
    const member = authState?.membership
      ? accessFromMembership(authState.membership, {
          onUnknownCapability: (capability, roleKey) =>
            logger.warn('tenant.access.unknown_capability', {
              capability,
              roleKey,
              tenantUserId: authState.membership?.tenantUserId,
            }),
        })
      : null;
    if (member && member.status !== 'ACTIVE') {
      rejectSession();
      return;
    }

    // Inject user context headers for downstream handlers
    req.headers['x-user-id'] = String(payload.id || payload.userId || '');
    // I5: `x-user-id` é a pessoa (autoria); `x-tenant-user-id` é o dono dos dados (posse). Dono: os dois são iguais.
    req.headers['x-tenant-user-id'] = member ? member.tenantUserId : req.headers['x-user-id'];
    req.tenantAccess = member?.access;
    // Nó OBS, item 3: every later log line carries the user id. Only the id — never email or name.
    const ctx = requestContext.get();
    if (ctx) {
      ctx.userId = req.headers['x-user-id'];
      ctx.transport = transport;
    }
    // Escrita com a sessão no cookie só vale se saiu da tela: o navegador manda o cookie sozinho, o `Origin` não mente.
    if (fromCookie && rejectForeignOrigin(req, res, pathname, { originRequired: true })) return;
    // Quem ainda está no cookie antigo recebe o novo com o mesmo token: ninguém é deslogado, nenhuma versão muda.
    if (transport === 'legacy-cookie' && payload.exp !== undefined) setSessionCookie(res, token, payload.exp);
    req.headers['x-user-role'] = String(payload.role || '');
    if (payload.email) req.headers['x-user-email'] = String(payload.email);
    if (payload.name) req.headers['x-user-name'] = String(payload.name);
    if (payload.username) req.headers['x-user-username'] = String(payload.username);
    if (authState) {
      req.headers['x-user-created-at'] = authState.createdAt.toISOString();
      req.headers['x-user-updated-at'] = authState.updatedAt.toISOString();
    }

    // Admin-only enforcement
    if (isAdminOnly(pathname, method) && payload.role !== 'ADMIN') {
      logger.event('warn', 'auth.denied', '[authMiddleware] 403: Admin access required', { method, route: pathname });
      res.status(403).json({ code: 'FORBIDDEN', message: 'Admin access required' });
      return;
    }

    // User update rule: only self can update when not admin
    const isUserUpdateOperation =
      matchesSegmentPrefix(pathname, '/api/users') && (method === 'PUT' || method === 'PATCH');
    if (isUserUpdateOperation && payload.role !== 'ADMIN') {
      const pathParts = rawPath.split('/');
      // If the route is /api/users/me/..., it's intrinsically a self-update. Folded, because
      // Express routes /api/users/ME/preferences to the same handler — the id comparison below
      // is what must stay byte-exact, not this segment check.
      const isMeRoute = pathParts.some((p) => p.toLowerCase() === 'me');

      if (!isMeRoute) {
        const targetUserId = pathParts.pop();
        const currentUserId = String(payload.id || payload.userId || '');
        if (targetUserId !== currentUserId) {
          logger.event('warn', 'auth.denied', '[authMiddleware] 403: Self-update only', { method, route: pathname });
          res.status(403).json({ code: 'FORBIDDEN', message: 'You can only update your own profile' });
          return;
        }
      }
    }

    next();
  } catch (error) {
    if (tokenRead) {
      // 503, não 401: a sessão pode continuar válida, e a tela trata 401 como sessão encerrada. Nega sem apagar o cookie.
      logger.event('error', 'api.error', '[authMiddleware] 503: session state unavailable', {
        method, route: pathname, statusCode: 503, code: 'SESSION_CHECK_UNAVAILABLE', error,
      });
      res.status(503).json({
        code: 'SESSION_CHECK_UNAVAILABLE',
        message: 'Não foi possível confirmar sua sessão agora. Tente de novo em instantes.',
      });
      return;
    }
    // warn, not error: a bad token is a client condition (F-OBS-2). The raw JWT error message is left
    // out on purpose (item 8) — the route is enough to investigate.
    logger.event('warn', 'auth.denied', '[authMiddleware] 401: Invalid or expired token', { method, route: pathname });
    rejectSession();
  }
}
