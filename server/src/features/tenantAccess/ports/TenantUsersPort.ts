import type { Prisma } from 'generated/prisma';

/** O que o aceite usa do cadastro; quem atende é o `UserRepository` (composição na factory). */
export interface TenantUsersPort {
  getUserByEmail(email: string): Promise<unknown>;
  getUserByUsername(username: string): Promise<unknown>;
  createUser(data: Prisma.UserCreateInput, tx?: Prisma.TransactionClient): Promise<{ id: string }>;
}
