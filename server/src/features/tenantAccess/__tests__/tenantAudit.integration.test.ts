/** USUARIOS-DO-TENANT UT-2.2 — trilha (F-UT-8 a; I9): os 7 eventos, sem dado pessoal, cadeia íntegra. */
import request from 'supertest';
import prisma from '@/lib/prisma';
import { getFactory } from '@/lib/factory';
import { pushTestSchema, resetDb, disconnectDb, seedUser } from '@test/helpers';
import { acceptBody, app, as, createInvite, createRole, publicApp } from './tenantHttp';

beforeAll(() => {
  process.env.TENANT_MEMBERS_ENABLED = 'true';
  return pushTestSchema();
}, 120000);
afterAll(async () => {
  delete process.env.TENANT_MEMBERS_ENABLED;
  await resetDb();
  await disconnectDb();
});

it('os 7 eventos na cadeia do dono, ator = a pessoa, sem nome, e-mail, usuário nem motivo', async () => {
  const owner = await seedUser({ username: 'dono' });
  const role = await createRole(owner, 'caixa');
  await createRole(owner, 'vago');
  await request(app).delete('/api/tenant/roles/vago').set(as(owner)).expect(200);
  const canceled = await createInvite(owner, role.id);
  await request(app).post(`/api/tenant/invites/${canceled.id}/cancel`).set(as(owner)).expect(200);
  const { token } = await createInvite(owner, role.id);
  await request(publicApp).post('/api/tenant-invites/accept').send(acceptBody(token, 'anapessoal')).expect(201);
  const member = await prisma.tenantMembership.findFirstOrThrow();
  await request(app).patch(`/api/tenant/members/${member.id}`).set(as(owner)).send({ unitIds: null, version: 0 }).expect(200);
  await request(app)
    .post(`/api/tenant/members/${member.id}/revoke`)
    .set(as(owner))
    .send({ version: 1, reason: 'motivo-reservado' })
    .expect(200);

  const events = await prisma.auditEvent.findMany({ where: { scopeUserId: owner.id, unitId: '*' }, orderBy: { seq: 'asc' } });
  expect(new Set(events.map((e) => e.eventType))).toEqual(
    new Set([
      'tenant.role.upserted',
      'tenant.role.deleted',
      'tenant.invite.created',
      'tenant.invite.canceled',
      'tenant.member.joined',
      'tenant.member.updated',
      'tenant.member.revoked',
    ]),
  );
  expect(events.find((e) => e.eventType === 'tenant.member.joined')?.actorUserId).toBe(member.memberUserId);
  const text = events.map((e) => JSON.stringify(e, (_k, v) => (typeof v === 'bigint' ? String(v) : v))).join('\n');
  for (const secret of ['anapessoal', 'Pessoa ', '@exemplo.test', 'motivo-reservado', token]) expect(text).not.toContain(secret);

  const verified = await getFactory()
    .getAuditService()
    .verifyAuditChain({
      ownerUserId: owner.id,
      actorUserId: owner.id,
      unitId: '*',
      ledgerCode: 'DEFAULT',
      baseCurrencyCode: 'BRL',
      timeZone: 'America/Sao_Paulo',
    });
  expect(verified).toMatchObject({ ok: true });
});
