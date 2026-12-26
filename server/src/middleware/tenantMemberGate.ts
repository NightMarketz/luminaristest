import type { Request, Response, NextFunction } from 'express';
import { logger } from '@/lib/logger';
import type { TenantAccess } from '@/features/tenantAccess/public';
import { isApiPath, matchesSegmentPrefix, normalizeForMatch, routedMethod } from './requestRouting';

/**
 * USUARIOS-DO-TENANT UT-1.2 (item 7; F-UT-3 b, I4) — gate do funcionário, logo depois do `authMiddleware`.
 *
 * Negação por padrão: o funcionário (`req.tenantAccess` posto pelo `auth.ts`) só alcança família listada como `aberta`
 * e só nas aberturas dela; o resto responde 403 `MEMBER_ROUTE_NOT_ENABLED`. Quem não é funcionário (dono, `ADMIN`,
 * rota pública) passa como hoje, sem leitura de tabela. Família nova montada em `routes/index.ts` nasce fechada: o
 * teste de inventário (`tenantMemberGate.inventory.test.ts`) falha se ela não tiver entrada aqui.
 */

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      /** Acesso do funcionário, posto só pelo `authMiddleware` (UT-1.2c). Ausente para o dono. */
      tenantAccess?: TenantAccess;
    }
  }
}

type Opening = { method: string; path: string; match: 'exact' | 'prefix' };

export type GateEntry =
  | { family: string; kind: 'só dono' }
  | { family: string; kind: 'aberta'; fase: string; openings: readonly Opening[] };

const dono = (family: string): GateEntry => ({ family, kind: 'só dono' });

/** Uma entrada por família do primeiro segmento sob `/api` (as de `routes/index.ts` e as que ainda vão nascer). */
export const MEMBER_GATE_TABLE: readonly GateEntry[] = [
  {
    family: 'auth',
    kind: 'aberta',
    fase: 'UT-1.2',
    openings: [
      { method: 'GET', path: '/api/auth/me', match: 'exact' },
      { method: 'POST', path: '/api/auth/logout', match: 'exact' },
      // Segundo fator do próprio funcionário (BRIEF item 19). Nada sob este prefixo aceita id de outra conta.
      // `POST /api/auth/recovery-phone` e `…/first` ficam fora de propósito; do telefone o funcionário só lê o estado.
      { method: 'GET', path: '/api/auth/recovery-state', match: 'exact' },
      { method: 'GET', path: '/api/auth/second-factor', match: 'prefix' },
      { method: 'POST', path: '/api/auth/second-factor', match: 'prefix' },
    ],
  },
  {
    // BRIEF §3 item 7: `GET|PUT /api/users/me…`. Perfil e senha do funcionário são `PUT /api/users/me`, só para a
    // própria pessoa (decisão do dono, 18/12/2026), junto de `PATCH /api/users/me/preferences`. O `GET` continua 403 no
    // `auth.ts` (`GET /api/users` é só `ADMIN`): a leitura do perfil é `GET /api/auth/me`.
    // Sem exceção de comparação de id aqui: `PUT /api/users/<id>` continua fechado ao funcionário.
    family: 'users',
    kind: 'aberta',
    fase: 'UT-1.2',
    openings: ['GET', 'PUT', 'PATCH'].map((method) => ({ method, path: '/api/users/me', match: 'prefix' as const })),
  },
  // UT-2 (BRIEF item 17): `/api/tenant/**` aberto; quem decide por método é a `TenantAccessPolicy`, dentro dos serviços.
  {
    family: 'tenant',
    kind: 'aberta',
    fase: 'UT-2.2',
    openings: ['GET', 'PUT', 'PATCH', 'POST', 'DELETE'].map((method) => ({ method, path: '/api/tenant', match: 'prefix' as const })),
  },
  ...[
    'accounting',
    'accounting-binding',
    'accounting-kit',
    'analytics',
    'bank-settlements',
    'cadastro-imports', // importação por planilha: só o dono (BRIEF IP-7)
    'chat',
    'chat-instances',
    'chat-messages',
    'collection-charges',
    'counterparties',
    'crm',
    'dashboard',
    'dashboard-layout',
    'dfe-assinador',
    'dimensions',
    'docs',
    'documents',
    'dp',
    'dynamic-tables',
    'entry-approvals',
    'lalur',
    'legal-parameters',
    'nfe',
    'package-acceptances',
    'package-balances',
    'payables',
    'payment-accounts',
    'payment-collection',
    'product-catalog',
    'proposals',
    'receivables',
    'reconcile-pending',
    'sales',
    'saved-views',
    'scheduling',
    'service-fiscal-suggestions',
    'teammates',
    'tenant-invites',
  ].map(dono),
];

const BY_FAMILY: ReadonlyMap<string, GateEntry> = new Map(MEMBER_GATE_TABLE.map((e) => [e.family, e]));

/** `/api/users/me` → `users`. Caminho já normalizado (`normalizeForMatch`). */
function familyOf(pathname: string): string {
  return pathname.split('/')[2] ?? '';
}

/** O funcionário alcança este caminho e método? Família fora da tabela e família `só dono` respondem não. */
export function memberMayReach(pathname: string, method: string): boolean {
  const entry = BY_FAMILY.get(familyOf(pathname));
  if (!entry || entry.kind !== 'aberta') return false;
  const effectiveMethod = routedMethod(method);
  return entry.openings.some(
    (o) =>
      o.method === effectiveMethod &&
      (o.match === 'exact' ? pathname === o.path : matchesSegmentPrefix(pathname, o.path))
  );
}

export function tenantMemberGate(req: Request, res: Response, next: NextFunction): void {
  if (!req.tenantAccess) return next();

  const pathname = normalizeForMatch(req.path);
  if (!isApiPath(pathname) || memberMayReach(pathname, req.method)) return next();

  logger.event('warn', 'auth.denied', '[tenantMemberGate] 403: route not enabled for members', {
    method: req.method,
    route: pathname,
  });
  res.status(403).json({ code: 'MEMBER_ROUTE_NOT_ENABLED', message: 'This route is not enabled for tenant members' });
}
