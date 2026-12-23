/** Apoio das suítes HTTP da UT-2: app completo para as rotas com sessão e app mínimo para as públicas. */
import express from 'express';
import request from 'supertest';
import prisma from '@/lib/prisma';
import type { Role } from '@/features/users/models/User.model';
import tenantInvitesRoutes from '@/routes/tenant-invites';
import { seedUser, authHeader, makeApp } from '@test/helpers';

export const app = makeApp();

/**
 * As rotas públicas do convite num app só delas: cada chamada devolve um app novo, mas o limitador é do módulo.
 * Testa o router sozinho; a passagem sem sessão pelo app completo está em `tenantInvite.publicApp.integration.test.ts`.
 */
export const publicApp = express();
publicApp.use(express.json());
publicApp.use('/api/tenant-invites', tenantInvitesRoutes);

export type Person = { id: string; username: string; role?: string };


export const as = (p: Person) => authHeader({ id: p.id, username: p.username, role: p.role as Role | undefined });

export async function createRole(owner: Person, key: string, capabilities: string[] = ['sales.operate']) {
  const res = await request(app).put(`/api/tenant/roles/${key}`).set(as(owner)).send({ label: key, capabilities, tableGrants: [] });
  expect(res.status).toBe(200);
  return res.body.data as { id: string; version: number };
}

export async function createInvite(by: Person, roleId: string): Promise<{ id: string; token: string }> {
  const res = await request(app).post('/api/tenant/invites').set(as(by)).send({ roleIds: [roleId], unitIds: null });
  expect(res.status).toBe(201);
  return { id: res.body.data.id, token: res.body.data.url.split('/convite/')[1] };
}

export const acceptBody = (token: string, username: string) => ({
  token,
  name: `Pessoa ${username}`,
  email: `${username}@exemplo.test`,
  username,
  password: 'Senha-forte-123!',
});

/** Funcionário semeado direto no banco (não passa pelo aceite nem pelo limitador). */
export async function seedMember(owner: Person, username: string, roleId: string) {
  const user = await seedUser({ username });
  const membership = await prisma.tenantMembership.create({
    data: {
      tenantUserId: owner.id,
      memberUserId: user.id,
      status: 'ACTIVE',
      invitedById: owner.id,
      roles: { create: [{ roleId, assignedById: owner.id }] },
    },
  });
  return { user, membership };
}
