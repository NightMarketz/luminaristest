/**
 * USUARIOS-DO-TENANT UT-1.2 (item 7; BRIEF §3 e aceite UT-1.1/4) — gate do funcionário.
 *
 * App mínimo e real do Express (supertest): um middleware de teste põe `req.tenantAccess` no lugar do `authMiddleware`
 * (quem escreve é ele, na UT-1.2c), e o gate decide sobre a mesma normalização de caminho e de método do `auth.ts`.
 *
 * O handler final aqui é um curinga (`app.all`): "alcança o handler" prova só que o GATE deixou passar, não que a rota
 * exista. Rota real e o que ela responde ficam em `tenantMemberGate.integration.test.ts` (app completo).
 */
import express from 'express';
import request from 'supertest';
import type { TenantAccess } from '@/features/tenantAccess/public';
import { MEMBER_GATE_TABLE, memberMayReach, tenantMemberGate } from '../tenantMemberGate';

const MEMBER: TenantAccess = {
  membershipId: 'm1',
  roleKeys: [],
  capabilities: new Set(),
  tableGrants: new Map(),
  unitIds: null,
};

/** `x-test-member: 1` simula o que o `authMiddleware` fará com um vínculo ativo. */
function buildApp() {
  const app = express();
  app.use((req, _res, next) => {
    if (req.headers['x-test-member']) req.tenantAccess = MEMBER;
    next();
  });
  app.use(tenantMemberGate);
  app.all(/.*/, (_req, res) => {
    res.status(200).json({ reached: true });
  });
  return app;
}

const app = buildApp();
const asMember = (r: request.Test) => r.set('x-test-member', '1');

describe('tenantMemberGate', () => {
  describe('funcionário em família fechada', () => {
    it.each([
      ['GET', '/api/dynamic-tables'],
      ['GET', '/api/accounting/entries'],
      ['POST', '/api/accounting/tax-assessments'],
      ['GET', '/api/users'], // listar usuários não é a abertura `/api/users/me`
      ['DELETE', '/api/users/abc'],
      ['GET', '/api/teammates'],
      ['GET', '/api/familia-que-nao-existe'], // família fora da tabela nasce fechada
    ])('%s %s → 403 MEMBER_ROUTE_NOT_ENABLED', async (method, path) => {
      const res = await asMember(request(app)[method.toLowerCase() as 'get'](path));
      expect(res.status).toBe(403);
      expect(res.body).toEqual({
        code: 'MEMBER_ROUTE_NOT_ENABLED',
        message: 'This route is not enabled for tenant members',
      });
    });

    it('HEAD numa rota fechada recusa como o GET (routedMethod)', async () => {
      const res = await asMember(request(app).head('/api/dynamic-tables'));
      expect(res.status).toBe(403);
    });

    it('a mesma normalização do auth.ts: caixa, barra final e prefixo de segmento inteiro', async () => {
      expect((await asMember(request(app).get('/API/Accounting/'))).status).toBe(403);
      expect((await asMember(request(app).get('/api/users/mex'))).status).toBe(403); // `me` não é prefixo de `mex`
      expect((await asMember(request(app).get('/api/authx/me'))).status).toBe(403);
    });

    it('rota aberta não vale para outro método: POST /api/auth/me recusa', async () => {
      expect((await asMember(request(app).post('/api/auth/me'))).status).toBe(403);
    });
  });

  describe('funcionário em rota aberta (o gate deixa passar; a existência da rota não é testada aqui)', () => {
    it.each([
      ['GET', '/api/auth/me'],
      ['POST', '/api/auth/logout'],
      ['GET', '/api/users/me'],
      ['PUT', '/api/users/me'],
      ['PATCH', '/api/users/me/preferences'],
      ['GET', '/api/tenant/me'],
      ['GET', '/api/auth/second-factor'],
      ['POST', '/api/auth/second-factor/setup'],
      ['POST', '/api/auth/second-factor/recovery-phrase/confirm'],
      // PR-6 (item 38): os aparelhos lembrados do próprio funcionário.
      ['GET', '/api/auth/second-factor/devices'],
      ['POST', '/api/auth/second-factor/devices/abc/revoke'],
      ['POST', '/api/auth/second-factor/devices/revoke-all'],
    ])('%s %s → passa pelo gate', async (method, path) => {
      const res = await asMember(request(app)[method.toLowerCase() as 'get'](path));
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ reached: true });
    });

    it('HEAD dobra para GET também nas rotas abertas', async () => {
      expect((await asMember(request(app).head('/api/auth/me'))).status).toBe(200);
    });
  });

  describe('segundo fator (BRIEF item 19): o prefixo abre GET e POST, nada mais', () => {
    it.each([
      ['POST', '/api/auth/recovery-phone'],
      ['POST', '/api/auth/recovery-phone/first'],
      ['POST', '/api/auth/recovery-state'],
      ['GET', '/api/auth/recovery-state/x'],
      ['GET', '/api/auth/recovery-statex'],
      ['GET', '/api/auth/second-factorx'],
      ['DELETE', '/api/auth/second-factor/trusted-devices/x'],
      ['PUT', '/api/auth/second-factor'],
    ])('%s %s → 403', async (method, path) => {
      const res = await asMember(request(app)[method.toLowerCase() as 'get'](path));
      expect([res.status, res.body.code]).toEqual([403, 'MEMBER_ROUTE_NOT_ENABLED']);
    });
  });

  it('BE-INCR-RECUPERAR-SENHA item 33: o estado da recuperação abre ao funcionário', async () => {
    const res = await asMember(request(app).get('/api/auth/recovery-state'));
    expect(res.status).toBe(200);
  });

  describe('quem não é funcionário', () => {
    it('o dono (sem tenantAccess) passa em família fechada, como hoje', async () => {
      const res = await request(app).get('/api/dynamic-tables');
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ reached: true });
    });

    it('rota fora de /api passa mesmo com funcionário', async () => {
      expect((await asMember(request(app).get('/health/live'))).status).toBe(200);
    });
  });

  describe('memberMayReach', () => {
    it('recusa caminho sem família e família fora da tabela', () => {
      expect(memberMayReach('/api', 'GET')).toBe(false);
      expect(memberMayReach('/api/zzz', 'GET')).toBe(false);
    });

    it('a tabela não repete família', () => {
      const families = MEMBER_GATE_TABLE.map((e) => e.family);
      expect(new Set(families).size).toBe(families.length);
    });
  });
});
