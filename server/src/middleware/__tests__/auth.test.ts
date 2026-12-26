/**
 * Tests for auth middleware (R15).
 *
 * Covers: valid JWT, expired JWT, missing JWT, public routes, admin-only enforcement,
 * and the deny-by-default guarantees (RISK-SEC-AUTH-001): case-folded matching, ingress
 * stripping of forgeable identity headers, and unlisted routes failing closed.
 */

// Must set JWT_SECRET before any module that reads it at load time is imported.
const TEST_SECRET = 'test-secret-key-at-least-32-characters';
process.env.JWT_SECRET = TEST_SECRET;

import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
// require, não import: imports sobem acima da atribuição do env (semântica ES, que o @swc/jest segue) e
// lib/jwt.ts congelaria o segredo do jest.setupEnv — os tokens assinados com TEST_SECRET dariam inválidos.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { authMiddleware } = require('../auth') as typeof import('../auth');

// §3.4 #3 — the middleware reads User.tokenVersion; null = user not in the DB, which is a 401 (a token
// without a user row is never valid). Default: an existing user at token version 0.
const existingUserState = () => ({ tokenVersion: 0, createdAt: new Date(), updatedAt: new Date(), membership: null });
let mockAuthState: unknown = existingUserState();
let mockAuthStateError: Error | null = null;
jest.mock('@/lib/factory', () => ({
  getFactory: () => ({
    getUserService: () => ({
      getAuthState: async () => {
        if (mockAuthStateError) throw mockAuthStateError;
        return mockAuthState;
      },
    }),
  }),
}));
afterEach(() => {
  mockAuthState = existingUserState();
  mockAuthStateError = null;
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Builds a request stub. `path` is what the middleware routes on (Express strips the
 * query string for it); `headers` may carry attacker-supplied values.
 */
function makeReq(
  path: string,
  method: string = 'GET',
  authHeader?: string,
  extraHeaders: Record<string, string> = {}
): Partial<Request> {
  return {
    // Express derives `req.path` (query-stripped) from the URL; the middleware matches on it.
    path: path.split('?')[0],
    originalUrl: path,
    method,
    headers: { ...(authHeader ? { authorization: authHeader } : {}), ...extraHeaders },
  };
}

function makeCtx() {
  const ctx = { statusCode: undefined as number | undefined, body: undefined as any };
  const res: Partial<Response> = {
    status(code: number) { ctx.statusCode = code; return this as Response; },
    json(data: any) { ctx.body = data; return this as Response; },
  };
  return { ctx, res };
}

function signToken(payload: object, options: jwt.SignOptions = {}): string {
  return jwt.sign(payload, TEST_SECRET, { algorithm: 'HS256', ...options });
}

/** Runs the middleware and returns what happened. */
async function run(req: Partial<Request>) {
  const { ctx, res } = makeCtx();
  const next: NextFunction = jest.fn();
  await authMiddleware(req as Request, res as Response, next);
  return { ctx, next };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('authMiddleware', () => {
  describe('valid JWT on a protected route', () => {
    it('calls next() and sets x-user-id header when Bearer token is valid', async () => {
      const token = signToken({ id: 'user-123', username: 'alice', role: 'USER' });
      const req = makeReq('/api/chat', 'GET', `Bearer ${token}`);

      const { ctx, next } = await run(req);

      expect(next).toHaveBeenCalledTimes(1);
      expect(next).toHaveBeenCalledWith();
      expect(req.headers!['x-user-id']).toBe('user-123');
      expect(ctx.statusCode).toBeUndefined();
    });
  });

  describe('session without a user row (account deleted, DB failure)', () => {
    it('returns 401 when the user no longer exists, even with a valid signature and an ADMIN role claim', async () => {
      mockAuthState = null;
      const token = signToken({ id: 'ghost', username: 'ghost', role: 'ADMIN' });
      const req = makeReq('/api/chat', 'GET', `Bearer ${token}`);

      const { ctx, next } = await run(req);

      expect(next).not.toHaveBeenCalled();
      expect(ctx.statusCode).toBe(401);
      expect(ctx.body).toMatchObject({ code: 'UNAUTHORIZED' });
      expect(req.headers!['x-user-id']).toBeUndefined();
      expect(req.headers!['x-user-role']).toBeUndefined();
    });

    it('answers the same body as any other invalid token (no oracle for "user was deleted")', async () => {
      mockAuthState = null;
      const token = signToken({ id: 'ghost', username: 'ghost', role: 'USER' });
      const ghost = await run(makeReq('/api/chat', 'GET', `Bearer ${token}`));
      const invalid = await run(makeReq('/api/chat', 'GET', 'Bearer lixo'));

      expect(ghost.ctx.statusCode).toBe(401);
      expect(ghost.ctx.body).toEqual(invalid.ctx.body);
    });

    it('fails closed (503, no next, no identity) when reading the user state throws', async () => {
      mockAuthStateError = new Error('db down');
      const token = signToken({ id: 'user-1', username: 'alice', role: 'ADMIN' });
      const req = makeReq('/api/chat', 'GET', `Bearer ${token}`);
      const { ctx, next } = await run(req);

      expect(next).not.toHaveBeenCalled();
      expect(ctx.statusCode).toBe(503);
      expect(ctx.body).toMatchObject({ code: 'SESSION_CHECK_UNAVAILABLE' });
      expect(JSON.stringify(ctx.body)).not.toContain('db down');
      expect(req.headers!['x-user-id']).toBeUndefined();
    });

    it('an invalid token is still 401 while the database is down (it is never read)', async () => {
      mockAuthStateError = new Error('db down');
      const { ctx, next } = await run(makeReq('/api/chat', 'GET', 'Bearer lixo'));

      expect(next).not.toHaveBeenCalled();
      expect(ctx.statusCode).toBe(401);
    });

    it('still lets an existing user through (version match)', async () => {
      mockAuthState = existingUserState();
      const token = signToken({ id: 'user-1', username: 'alice', role: 'USER' });
      const { ctx, next } = await run(makeReq('/api/chat', 'GET', `Bearer ${token}`));

      expect(next).toHaveBeenCalledTimes(1);
      expect(ctx.statusCode).toBeUndefined();
    });
  });

  describe('expired JWT', () => {
    it('returns 401 when the token is expired', async () => {
      const token = signToken({ id: 'user-456', username: 'bob', role: 'USER' }, { expiresIn: -1 });
      const { ctx, next } = await run(makeReq('/api/chat', 'GET', `Bearer ${token}`));

      expect(next).not.toHaveBeenCalled();
      expect(ctx.statusCode).toBe(401);
      expect(ctx.body).toMatchObject({ code: 'UNAUTHORIZED' });
    });
  });

  describe('missing JWT on a protected route', () => {
    it('returns 401 when no Authorization header is present', async () => {
      const { ctx, next } = await run(makeReq('/api/documents', 'GET'));

      expect(next).not.toHaveBeenCalled();
      expect(ctx.statusCode).toBe(401);
      expect(ctx.body).toMatchObject({ code: 'UNAUTHORIZED' });
    });
  });

  // -------------------------------------------------------------------------
  // RISK-SEC-AUTH-001 — deny-by-default
  // -------------------------------------------------------------------------

  describe('case-folded matching (was: case-sensitive prefix bypass)', () => {
    // Express routes case-insensitively, so /api/ACCOUNTING/post reached the accounting
    // router while a case-sensitive startsWith() check declared it unprotected.
    it.each([
      ['/api/ACCOUNTING/post', 'POST'],
      ['/api/Accounting/post', 'POST'],
      ['/API/accounting/post', 'POST'],
      ['/api/DOCUMENTS', 'GET'],
    ])('returns 401 for %s %s with no token', async (path, method) => {
      const { ctx, next } = await run(makeReq(path, method));

      expect(next).not.toHaveBeenCalled();
      expect(ctx.statusCode).toBe(401);
    });
  });

  describe('unlisted routes fail closed', () => {
    it('returns 401 for /api/package-balances, which no allowlist ever named', async () => {
      const { ctx, next } = await run(makeReq('/api/package-balances', 'GET'));

      expect(next).not.toHaveBeenCalled();
      expect(ctx.statusCode).toBe(401);
    });

    it('returns 401 for a route that does not exist yet', async () => {
      const { ctx, next } = await run(makeReq('/api/some-future-module', 'POST'));

      expect(next).not.toHaveBeenCalled();
      expect(ctx.statusCode).toBe(401);
    });

    it('returns 401 despite a trailing slash', async () => {
      const { ctx, next } = await run(makeReq('/api/accounting/', 'POST'));

      expect(next).not.toHaveBeenCalled();
      expect(ctx.statusCode).toBe(401);
    });

    it('returns 401 for a percent-encoded protected path', async () => {
      // Kept from the #118 hardening. Under deny-by-default it passes for a different reason:
      // this guard does NOT decode (Express does not decode when matching a mount path, so
      // /api/%61ccounting/post 404s rather than reaching the router). The encoded path simply
      // matches no public rule and is denied. The property holds either way — pin it.
      const { ctx, next } = await run(makeReq('/api/%61ccounting/post', 'POST'));

      expect(next).not.toHaveBeenCalled();
      expect(ctx.statusCode).toBe(401);
    });

    it('a query string never affects the routing decision', async () => {
      const { ctx, next } = await run(makeReq('/api/accounting/post?unit=1', 'POST'));

      expect(next).not.toHaveBeenCalled();
      expect(ctx.statusCode).toBe(401);
    });
  });

  describe('ingress stripping of forgeable identity headers', () => {
    it('rejects a tokenless request carrying forged identity headers', async () => {
      const req = makeReq('/api/accounting/post', 'POST', undefined, {
        'x-user-id': 'victim-tenant',
        'x-user-role': 'ADMIN',
      });
      const { ctx, next } = await run(req);

      expect(next).not.toHaveBeenCalled();
      expect(ctx.statusCode).toBe(401);
      expect(req.headers!['x-user-id']).toBeUndefined();
      expect(req.headers!['x-user-role']).toBeUndefined();
    });

    it('strips forged identity headers even on a public route', async () => {
      const req = makeReq('/api/auth/login', 'POST', undefined, {
        'x-user-id': 'victim-tenant',
        'x-user-role': 'ADMIN',
      });
      const { next } = await run(req);

      expect(next).toHaveBeenCalledTimes(1); // login stays public
      expect(req.headers!['x-user-id']).toBeUndefined();
      expect(req.headers!['x-user-role']).toBeUndefined();
    });

    it('strips forged identity headers on non-/api routes too', async () => {
      const req = makeReq('/health', 'GET', undefined, { 'x-user-id': 'victim-tenant' });
      const { next } = await run(req);

      expect(next).toHaveBeenCalledTimes(1);
      expect(req.headers!['x-user-id']).toBeUndefined();
    });

    it('a forged identity header cannot survive alongside a valid token', async () => {
      const token = signToken({ id: 'real-user', username: 'alice', role: 'USER' });
      const req = makeReq('/api/chat', 'GET', `Bearer ${token}`, {
        'x-user-id': 'victim-tenant',
        'x-user-role': 'ADMIN',
      });
      const { next } = await run(req);

      expect(next).toHaveBeenCalledTimes(1);
      expect(req.headers!['x-user-id']).toBe('real-user'); // token wins, not the header
      expect(req.headers!['x-user-role']).toBe('USER');
    });

    it('UT-1.2: x-tenant-user-id forjado é apagado, com token válido, sem token e em rota pública', async () => {
      const token = signToken({ id: 'real-user', username: 'alice', role: 'USER' });
      const withToken = makeReq('/api/chat', 'GET', `Bearer ${token}`, { 'x-tenant-user-id': 'victim-tenant' });
      await run(withToken);
      expect(withToken.headers!['x-tenant-user-id']).toBe('real-user'); // o do servidor (dono = o próprio id), nunca o forjado

      const tokenless = makeReq('/api/accounting/post', 'POST', undefined, { 'x-tenant-user-id': 'victim-tenant' });
      const { ctx } = await run(tokenless);
      expect(ctx.statusCode).toBe(401);
      expect(tokenless.headers!['x-tenant-user-id']).toBeUndefined();

      const pub = makeReq('/api/auth/login', 'POST', undefined, { 'x-tenant-user-id': 'victim-tenant' });
      await run(pub);
      expect(pub.headers!['x-tenant-user-id']).toBeUndefined();
    });

    describe('UT-1.2: vínculo de funcionário (item 5)', () => {
      const membership = (status: string) => ({
        id: 'm1',
        tenantUserId: 'dono-1',
        status,
        unitIds: null,
        roles: [
          {
            role: {
              key: 'caixa',
              tenantUserId: 'dono-1',
              capabilities: ['sales.operate'],
              tableGrants: [],
              deletedAt: null,
            },
          },
        ],
      });
      const state = (status: string) => ({
        tokenVersion: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
        membership: membership(status),
      });

      it('ACTIVE: x-tenant-user-id é o dono, x-user-id é a pessoa, e req.tenantAccess é posto', async () => {
        mockAuthState = state('ACTIVE');
        const token = signToken({ id: 'ana', username: 'ana', role: 'USER' });
        const req = makeReq('/api/auth/me', 'GET', `Bearer ${token}`, { 'x-tenant-user-id': 'forjado' });
        const { next } = await run(req);

        expect(next).toHaveBeenCalledTimes(1);
        expect(req.headers!['x-user-id']).toBe('ana');
        expect(req.headers!['x-tenant-user-id']).toBe('dono-1');
        expect(req.tenantAccess).toBeDefined();
      });

      it('REVOKED: 401 com o mesmo corpo do token inválido, sem next()', async () => {
        mockAuthState = state('REVOKED');
        const token = signToken({ id: 'ana', username: 'ana', role: 'USER' });
        const { ctx, next } = await run(makeReq('/api/auth/me', 'GET', `Bearer ${token}`));
        const invalid = await run(makeReq('/api/auth/me', 'GET', 'Bearer lixo'));

        expect(next).not.toHaveBeenCalled();
        expect(ctx.statusCode).toBe(401);
        expect(ctx.body).toEqual(invalid.ctx.body);
      });

      it('dono: sem vínculo, sem req.tenantAccess', async () => {
        mockAuthState = { ...state('ACTIVE'), membership: null };
        const token = signToken({ id: 'dono-1', username: 'dono', role: 'USER' });
        const req = makeReq('/api/chat', 'GET', `Bearer ${token}`);
        await run(req);
        expect(req.headers!['x-tenant-user-id']).toBe('dono-1');
        expect(req.tenantAccess).toBeUndefined();
      });
    });

    it('does NOT strip x-user-timezone — it is client-supplied and carries no authority', async () => {
      const token = signToken({ id: 'user-123', username: 'alice', role: 'USER' });
      const req = makeReq('/api/analytics', 'GET', `Bearer ${token}`, {
        'x-user-timezone': 'America/Sao_Paulo',
      });
      const { next } = await run(req);

      expect(next).toHaveBeenCalledTimes(1);
      expect(req.headers!['x-user-timezone']).toBe('America/Sao_Paulo');
    });
  });

  describe('public routes', () => {
    it.each([
      ['/api', 'GET'],
      ['/api/auth/login', 'POST'],
      ['/api/auth/register', 'POST'],
      ['/api/docs', 'GET'],
      ['/api/docs/openapi.json', 'GET'],
    ])('calls next() without a token for %s %s', async (path, method) => {
      const { ctx, next } = await run(makeReq(path, method));

      expect(next).toHaveBeenCalledTimes(1);
      expect(ctx.statusCode).toBeUndefined();
    });

    it.each([
      ['/api/docs/openapi.json'],
      ['/api'],
    ])('keeps HEAD %s public, because Express serves HEAD from the GET handler', async (path) => {
      const { ctx, next } = await run(makeReq(path, 'HEAD'));

      expect(next).toHaveBeenCalledTimes(1);
      expect(ctx.statusCode).toBeUndefined();
    });

    it('does not let HEAD reach a protected route without a token', async () => {
      const { ctx, next } = await run(makeReq('/api/accounting/post', 'HEAD'));

      expect(next).not.toHaveBeenCalled();
      expect(ctx.statusCode).toBe(401);
    });

    it('POST /api/users exige sessão: o cadastro público é só /api/auth/register', async () => {
      const { ctx, next } = await run(makeReq('/api/users', 'POST'));

      expect(next).not.toHaveBeenCalled();
      expect(ctx.statusCode).toBe(401);
    });

    it('calls next() for non-/api paths such as /health', async () => {
      const { ctx, next } = await run(makeReq('/health', 'GET'));

      expect(next).toHaveBeenCalledTimes(1);
      expect(ctx.statusCode).toBeUndefined();
    });

    it('does not let a public rule leak to a neighbouring segment', async () => {
      // '/api/docs' is public by prefix; '/api/docsomething' must not inherit that.
      const { ctx, next } = await run(makeReq('/api/docsomething', 'GET'));

      expect(next).not.toHaveBeenCalled();
      expect(ctx.statusCode).toBe(401);
    });

    it('keeps public rules method-scoped: GET /api/users still needs a token', async () => {
      const { ctx, next } = await run(makeReq('/api/users', 'GET'));

      expect(next).not.toHaveBeenCalled();
      expect(ctx.statusCode).toBe(401);
    });
  });

  describe('admin-only route with non-admin token', () => {
    it('returns 403 when GET /api/users is accessed with a USER role token', async () => {
      const token = signToken({ id: 'user-789', username: 'carol', role: 'USER' });
      const { ctx, next } = await run(makeReq('/api/users', 'GET', `Bearer ${token}`));

      expect(next).not.toHaveBeenCalled();
      expect(ctx.statusCode).toBe(403);
      expect(ctx.body).toMatchObject({ code: 'FORBIDDEN' });
    });

    it('calls next() when GET /api/users is accessed with an ADMIN role token', async () => {
      const token = signToken({ id: 'admin-001', username: 'admin', role: 'ADMIN' });
      const { ctx, next } = await run(makeReq('/api/users', 'GET', `Bearer ${token}`));

      expect(next).toHaveBeenCalledTimes(1);
      expect(ctx.statusCode).toBeUndefined();
    });

    it('returns 403 for DELETE /api/users/:id with a USER role token', async () => {
      const token = signToken({ id: 'user-789', username: 'carol', role: 'USER' });
      const { ctx, next } = await run(makeReq('/api/users/other-id', 'DELETE', `Bearer ${token}`));

      expect(next).not.toHaveBeenCalled();
      expect(ctx.statusCode).toBe(403);
    });

    it.each([
      ['/api/users'],
      ['/api/users/other-id'],
    ])('returns 403 for HEAD %s with a USER token — HEAD must not skip the admin gate', async (path) => {
      // Express serves HEAD from the GET handler, so a raw `rule.method === method` check let
      // HEAD sail past isAdminOnly and run the ADMIN-only handler for a non-admin (content-length
      // then leaks as a user-enumeration oracle). isAdminOnly folds HEAD→GET like isPublic does.
      const token = signToken({ id: 'user-789', username: 'carol', role: 'USER' });
      const { ctx, next } = await run(makeReq(path, 'HEAD', `Bearer ${token}`));

      expect(next).not.toHaveBeenCalled();
      expect(ctx.statusCode).toBe(403);
    });

    it('allows HEAD /api/users with an ADMIN token', async () => {
      const token = signToken({ id: 'admin-001', username: 'admin', role: 'ADMIN' });
      const { ctx, next } = await run(makeReq('/api/users', 'HEAD', `Bearer ${token}`));

      expect(next).toHaveBeenCalledTimes(1);
      expect(ctx.statusCode).toBeUndefined();
    });

    it('admin-only matching is case-folded too', async () => {
      const token = signToken({ id: 'user-789', username: 'carol', role: 'USER' });
      const { ctx, next } = await run(makeReq('/api/USERS', 'GET', `Bearer ${token}`));

      expect(next).not.toHaveBeenCalled();
      expect(ctx.statusCode).toBe(403);
    });
  });

  describe('self-update rule', () => {
    it('allows a user to update their own profile', async () => {
      const token = signToken({ id: 'user-abc', username: 'alice', role: 'USER' });
      const { ctx, next } = await run(makeReq('/api/users/user-abc', 'PUT', `Bearer ${token}`));

      expect(next).toHaveBeenCalledTimes(1);
      expect(ctx.statusCode).toBeUndefined();
    });

    it('returns 403 when a user targets someone else', async () => {
      const token = signToken({ id: 'user-abc', username: 'alice', role: 'USER' });
      const { ctx, next } = await run(makeReq('/api/users/user-xyz', 'PUT', `Bearer ${token}`));

      expect(next).not.toHaveBeenCalled();
      expect(ctx.statusCode).toBe(403);
    });

    it('compares the user id byte-for-byte, not case-folded', async () => {
      // Routing folds case; identity must not. A mixed-case id has to still match itself.
      const token = signToken({ id: 'User-AbC', username: 'alice', role: 'USER' });
      const { ctx, next } = await run(makeReq('/api/users/User-AbC', 'PUT', `Bearer ${token}`));

      expect(next).toHaveBeenCalledTimes(1);
      expect(ctx.statusCode).toBeUndefined();
    });

    it.each([
      ['/api/users/me/preferences'],
      ['/api/users/ME/preferences'],
      ['/api/USERS/me/preferences'],
    ])('allows PATCH %s — Express routes them all to the same handler', async (path) => {
      const token = signToken({ id: 'user-abc', username: 'alice', role: 'USER' });
      const { ctx, next } = await run(makeReq(path, 'PATCH', `Bearer ${token}`));

      expect(next).toHaveBeenCalledTimes(1);
      expect(ctx.statusCode).toBeUndefined();
    });

    it('a mixed-case id still cannot target someone else via the me-route check', async () => {
      // The `me` segment check folds case; the id comparison must not — otherwise
      // `PUT /api/users/User-AbC` by `user-abc` would escalate (the latent bug in #118).
      const token = signToken({ id: 'user-abc', username: 'alice', role: 'USER' });
      const { ctx, next } = await run(makeReq('/api/users/User-AbC', 'PUT', `Bearer ${token}`));

      expect(next).not.toHaveBeenCalled();
      expect(ctx.statusCode).toBe(403);
    });
  });
});
