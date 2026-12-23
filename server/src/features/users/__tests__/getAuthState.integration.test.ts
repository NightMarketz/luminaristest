/**
 * USUARIOS-DO-TENANT UT-1.2b (item 5; aceite não funcional da UT-1) — `getAuthState` devolve o vínculo de funcionário
 * com papéis na MESMA chamada ao Prisma (1 consulta contada), sem mudar o que o dono recebe. SQLite real.
 */
import prisma from '@/lib/prisma';
import { pushTestSchema, resetDb, disconnectDb, seedUser } from '@test/helpers';
import { UserRepository } from '../repositories/UserRepository';

const repo = new UserRepository();

beforeAll(() => pushTestSchema(), 120000);
afterEach(async () => {
  jest.restoreAllMocks();
  await resetDb();
});
afterAll(async () => {
  await disconnectDb();
});

async function seedMember(status: string) {
  const dono = await seedUser({ username: 'dono' });
  const ana = await seedUser({ username: 'ana' });
  const role = await prisma.tenantRole.create({
    data: {
      tenantUserId: dono.id,
      key: 'caixa',
      label: 'Caixa',
      capabilities: ['sales.operate'],
      tableGrants: [{ tableId: 't1', access: 'WRITE', origin: 'OWNER' }],
    },
  });
  await prisma.tenantMembership.create({
    data: {
      tenantUserId: dono.id,
      memberUserId: ana.id,
      status,
      invitedById: dono.id,
      roles: { create: [{ roleId: role.id, assignedById: dono.id }] },
    },
  });
  return { dono, ana, role };
}

describe('UserRepository.getAuthState', () => {
  it('usuário inexistente → null', async () => {
    expect(await repo.getAuthState('nao-existe')).toBeNull();
  });

  it('dono (sem vínculo): o mesmo estado de antes, com membership null', async () => {
    const dono = await seedUser({ username: 'solo' });
    const state = await repo.getAuthState(dono.id);
    expect(state).toEqual({
      tokenVersion: expect.any(Number),
      createdAt: expect.any(Date),
      updatedAt: expect.any(Date),
      membership: null,
    });
  });

  it('funcionário: vínculo e papéis vêm na mesma chamada ao Prisma (1 consulta contada)', async () => {
    const { dono, ana } = await seedMember('ACTIVE');
    const spy = jest.spyOn(prisma.user, 'findUnique');

    const state = await repo.getAuthState(ana.id);

    expect(spy).toHaveBeenCalledTimes(1);
    expect(state?.membership).toMatchObject({
      tenantUserId: dono.id,
      status: 'ACTIVE',
      unitIds: null,
      roles: [{ role: { key: 'caixa', tenantUserId: dono.id, deletedAt: null, capabilities: ['sales.operate'] } }],
    });
  });

  it('vínculo desligado também volta (o auth.ts é quem responde 401)', async () => {
    const { ana } = await seedMember('REVOKED');
    expect((await repo.getAuthState(ana.id))?.membership?.status).toBe('REVOKED');
  });

  it('o dono de um tenant com funcionário não ganha vínculo', async () => {
    const { dono } = await seedMember('ACTIVE');
    expect((await repo.getAuthState(dono.id))?.membership).toBeNull();
  });
});
