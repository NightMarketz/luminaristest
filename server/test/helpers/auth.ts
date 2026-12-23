/**
 * Auth helpers for tests.
 *
 * Mints real JWTs with the same secret the production authMiddleware verifies (lib/jwt) and sends them the way the
 * browser does: session cookie + `Origin`. The token payload mirrors what lib/jwt.generateToken signs ({ id, username, role }),
 * plus optional email/name so the downstream `x-user-*` context is fully populated.
 */
import jwt from 'jsonwebtoken';
import { Role } from '@/features/users/models/User.model';
import type { UserContext } from '@/types/UserContext';
import { SESSION_COOKIE } from '@/lib/sessionCookie';

// Mirror lib/jwt's secret resolution (jest.setupEnv sets a 32+ char JWT_SECRET — lib/jwt fail-closes on shorter).
// Read LAZILY at sign time, not at module load: config/env.ts runs dotenv with override:true when the
// app module graph loads, replacing the setupEnv dummy with the real .env value — capturing the secret
// here at import time can race that and sign with a different secret than lib/jwt verifies with.
function jwtSecret(): string {
  return process.env.JWT_SECRET || 'test-secret-0123456789abcdef0123456789';
}

export interface TestActor {
  id: string;
  username: string;
  role?: Role;
  email?: string;
  name?: string;
}

/** Signs a session JWT for the given actor. */
export function signToken(actor: TestActor): string {
  return jwt.sign(
    {
      id: actor.id,
      username: actor.username,
      role: actor.role ?? Role.USER,
      email: actor.email,
      name: actor.name,
    },
    jwtSecret(),
    { expiresIn: '1h' }
  );
}

/** `{ Cookie, Origin }` a partir de um token pronto (o do login ou o da troca de senha, com o prazo e a versão dele). */
export function sessionHeader(token: string): { Cookie: string; Origin: string } {
  // Lido na hora, como o segredo acima: é o mesmo valor que a guarda de origem compara.
  return { Cookie: `${SESSION_COOKIE}=${token}`, Origin: process.env.ALLOWED_ORIGIN || 'http://localhost:3000' };
}

/** O token do cookie de sessão que uma resposta gravou (o último `Set-Cookie` vence, como no navegador). */
export function sessionFrom(res: { headers: Record<string, unknown> }): string {
  const lines = ([] as string[]).concat((res.headers['set-cookie'] as string[] | string | undefined) ?? []);
  const token = lines.filter((l) => l.startsWith(`${SESSION_COOKIE}=`)).at(-1)?.split(';')[0].split('=')[1];
  if (!token) throw new Error('resposta sem cookie de sessão');
  return token;
}

/** `{ Authorization: 'Bearer <jwt>' }`, só para testar o transporte antigo. */
export function bearerHeader(token: string): { Authorization: string } {
  return { Authorization: `Bearer ${token}` };
}

/** `{ Cookie, Origin }` da sessão do ator, para `.set(...)` em pedidos do supertest. */
export function authHeader(actor: TestActor): { Cookie: string; Origin: string } {
  return sessionHeader(signToken(actor));
}

/** Builds a UserContext as the controller would resolve it — for direct service unit tests. */
export function ctxFor(actor: TestActor): UserContext {
  const email = actor.email ?? `${actor.username}@test.co`;
  const role = actor.role ?? Role.USER;
  return {
    id: actor.id,
    userId: actor.id,
    tenantUserId: actor.id, actorKind: 'OWNER', access: null,
    name: actor.name ?? actor.username,
    username: actor.username,
    email,
    role,
    userRole: role,
    userEmail: email,
    userName: actor.name ?? undefined,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}
