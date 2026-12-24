import prisma from '../../../lib/prisma';
import { Prisma } from 'generated/prisma';
import { Role } from '../models/User.model';
import { IUserRepository, type AccountSecurity, type AuthState } from './IUserRepository';

/**
 * Repository implementation for User data access operations.
 * Handles all database interactions for the User entity.
 */
export class UserRepository implements IUserRepository {
  /**
   * Converts Prisma Role to domain Role
   */
  private convertRole(prismaRole: string): Role {
    return prismaRole as Role;
  }

  /**
   * Creates a new user in the database.
   * @param data - User creation data
   * @returns The created user with all fields
   */
  public async createUser(data: Prisma.UserCreateInput, tx: Prisma.TransactionClient = prisma) {
    return tx.user.create({
      data,
    });
  }

  /**
   * Retrieves a paginated list of users.
   * @param page - Page number (1-based)
   * @param limit - Number of items per page
   * @returns Object containing users array and total count
   */
  public async getAllUsers(page: number = 1, limit: number = 10) {
    const skip = (page - 1) * limit;
    const take = limit;

    const [users, totalCount] = await prisma.$transaction([
      prisma.user.findMany({
        skip,
        take,
        // Exclude password from the result
        select: {
          id: true,
          name: true,
          username: true,
          email: true,
          role: true,
          locale: true,
          currency: true,
          createdAt: true,
          updatedAt: true,
        },
        orderBy: {
          createdAt: 'desc', // Default ordering
        },
      }),
      prisma.user.count(),
    ]);

    return {
      users: users.map(user => ({
        ...user,
        role: this.convertRole(user.role),
      })),
      totalCount,
    };
  }

  /**
   * Retrieves a user by their ID.
   * @param id - User ID
   * @returns User without sensitive data or null if not found
   */
  public async getUserById(id: string) {
    const user = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        username: true,
        email: true,
        role: true,
        locale: true,
        currency: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!user) return null;

    return {
      ...user,
      role: this.convertRole(user.role),
    };
  }

  /**
   * Retrieves a user by their username.
   * @param username - Username to search for
   * @returns User with all fields including password or null if not found
   */
  public async getUserByUsername(username: string) {
    const user = await prisma.user.findUnique({
      where: { username },
      select: {
        id: true,
        name: true,
        username: true,
        email: true,
        password: true, // Password needed for auth
        role: true,
        locale: true,
        currency: true,
        createdAt: true,
        updatedAt: true,
        tokenVersion: true, // read with the password, so a token never carries a version newer than the password it checked
      }
    });

    if (!user) return null;

    return {
      ...user,
      role: this.convertRole(user.role),
    };
  }

  /**
   * Retrieves a user by their email.
   * @param email - Email to search for
   * @returns User with all fields including password or null if not found
   */
  public async getUserByEmail(email: string) {
    const user = await prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        name: true,
        username: true,
        email: true,
        password: true, // Password needed for auth
        role: true,
        locale: true,
        currency: true,
        createdAt: true,
        updatedAt: true,
        tokenVersion: true, // read with the password, so a token never carries a version newer than the password it checked
      }
    });

    if (!user) return null;

    return {
      ...user,
      role: this.convertRole(user.role),
    };
  }

  /**
   * Updates a user's information.
   * @param id - User ID
   * @param data - Update data
   * @returns Updated user without sensitive data
   */
  public async updateUser(
    id: string,
    data: Prisma.UserUpdateInput,
    inSameTransaction?: (tx: Prisma.TransactionClient) => Promise<unknown>,
  ) {
    const args = {
      where: { id },
      data,
      select: { // Return updated user without password
        id: true,
        name: true,
        username: true,
        email: true,
        role: true,
        locale: true,
        currency: true,
        createdAt: true,
        updatedAt: true,
        tokenVersion: true, // the version this very write produced (see UserService.updateUserForSession)
      },
    } satisfies Prisma.UserUpdateArgs;
    const user = inSameTransaction
      ? await prisma.$transaction(async (tx) => {
          const written = await tx.user.update(args);
          await inSameTransaction(tx);
          return written;
        })
      : await prisma.user.update(args);

    return {
      ...user,
      role: this.convertRole(user.role),
    };
  }

  /**
   * Deletes a user from the database.
   * @param id - User ID
   * @returns The deleted user
   */
  public async deleteUser(id: string) {
    // Papéis, convites e trabalhos de importação/exportação não têm FK para `users`: saem na mesma transação do dono.
    // As entregas ao contador vão antes: apontam para os trabalhos com Restrict.
    const [, , , , , user] = await prisma.$transaction([
      prisma.accountingDeliveryItem.deleteMany({ where: { delivery: { userId: id } } }),
      prisma.accountingDeliveryLog.deleteMany({ where: { userId: id } }),
      prisma.accountingDataExchangeJob.deleteMany({ where: { userId: id } }),
      prisma.tenantInvite.deleteMany({ where: { tenantUserId: id } }),
      prisma.tenantRole.deleteMany({ where: { tenantUserId: id } }),
      prisma.user.delete({ where: { id } }),
    ]);
    return user;
  }

  public async getDocumentIds(id: string): Promise<string[]> {
    const rows = await prisma.document.findMany({ where: { userId: id }, select: { id: true } });
    return rows.map((d) => d.id);
  }

  public async getStorageKeys(id: string): Promise<string[]> {
    const [attachments, jobs] = await Promise.all([
      prisma.crmAttachment.findMany({ where: { userId: id }, select: { storageKey: true } }),
      prisma.accountingDataExchangeJob.findMany({ where: { userId: id }, select: { storageKey: true, verificationTermStorageKey: true } }),
    ]);
    return [...attachments.map((a) => a.storageKey), ...jobs.flatMap((j) => [j.storageKey, j.verificationTermStorageKey])].filter((key) => key !== null);
  }

  public async countByRole(role: Role): Promise<number> {
    return prisma.user.count({ where: { role } });
  }

  /** True when a row with an `onDelete: Restrict` FK to the user would block its delete (§3.4 #1). */
  public async hasRestrictedDependents(id: string): Promise<boolean> {
    const [reviews, assignments, policyVersions] = await Promise.all([
      prisma.accountingReview.count({ where: { userId: id } }),
      prisma.accountantAssignment.count({ where: { OR: [{ userId: id }, { accountantUserId: id }] } }),
      prisma.accountingPolicyVersion.count({ where: { userId: id } }),
    ]);
    return reviews + assignments + policyVersions > 0;
  }

  /** Vínculos de funcionário do usuário: como funcionário e como dono do tenant (USUARIOS-DO-TENANT item 14). */
  public async getTenantMembershipLinks(id: string): Promise<{ asMember: boolean; asTenant: boolean }> {
    const [asMember, asTenant] = await Promise.all([
      prisma.tenantMembership.count({ where: { memberUserId: id } }),
      prisma.tenantMembership.count({ where: { tenantUserId: id } }),
    ]);
    return { asMember: asMember > 0, asTenant: asTenant > 0 };
  }

  /** Current token version, or null when the user does not exist (§3.4 #3). */
  public async getTokenVersion(id: string, tx?: Prisma.TransactionClient): Promise<number | null> {
    const row = await (tx ?? prisma).user.findUnique({ where: { id }, select: { tokenVersion: true } });
    return row ? row.tokenVersion : null;
  }

  /** Token version + timestamps in one read, for the auth middleware (§3.4 #20). */
  public async getAuthState(id: string): Promise<AuthState | null> {
    // USUARIOS-DO-TENANT UT-1.2 (item 5): a membership e os papéis vêm na mesma chamada (sem segunda ida do middleware).
    return prisma.user.findUnique({
      where: { id },
      select: {
        tokenVersion: true,
        createdAt: true,
        updatedAt: true,
        tenantMembership: {
          select: {
            id: true,
            tenantUserId: true,
            status: true,
            unitIds: true,
            roles: {
              select: {
                role: {
                  select: { key: true, tenantUserId: true, capabilities: true, tableGrants: true, deletedAt: true },
                },
              },
            },
          },
        },
      },
    }).then((row) => {
      if (!row) return null;
      const { tenantMembership, ...state } = row;
      return { ...state, membership: tenantMembership };
    });
  }

  /** Bumps the token version, invalidating every JWT issued before (§3.4 #3). */
  public async incrementTokenVersion(id: string, tx?: Prisma.TransactionClient): Promise<number> {
    const row = await (tx ?? prisma).user.update({
      where: { id },
      data: { tokenVersion: { increment: 1 } },
      select: { tokenVersion: true },
    });
    return row.tokenVersion;
  }

  public async getPasswordHash(id: string): Promise<string | null> {
    const row = await prisma.user.findUnique({ where: { id }, select: { password: true } });
    return row ? row.password : null;
  }

  public async findAccountSecurity(id: string, tx: Prisma.TransactionClient = prisma): Promise<AccountSecurity | null> {
    const row = await tx.user.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        password: true,
        locale: true,
        tenantMembership: { select: { tenantUserId: true, status: true } },
      },
    });
    if (!row) return null;
    const { tenantMembership, ...account } = row;
    return { ...account, membership: tenantMembership };
  }

  public async replacePasswordIfUnchanged(
    id: string,
    read: { password: string; email: string },
    newPasswordHash: string,
    tx: Prisma.TransactionClient,
  ): Promise<boolean> {
    const { count } = await tx.user.updateMany({
      where: { id, password: read.password, email: read.email },
      data: { password: newPasswordHash, tokenVersion: { increment: 1 } },
    });
    return count === 1;
  }

  public runTransaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return prisma.$transaction(fn);
  }
}
