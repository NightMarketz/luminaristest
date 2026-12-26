import { Prisma } from 'generated/prisma';
import { Role } from '../models/User.model';

/**
 * Vínculo de funcionário lido junto do estado de autenticação (UT-1.2, item 5): forma estrutural, sem importar a feature
 * `tenantAccess`. Quem calcula o acesso é a pura `accessFromMembership` (chamada pelo `auth.ts`).
 */
export interface AuthStateMembership {
  id: string;
  tenantUserId: string;
  status: string;
  unitIds: unknown;
  roles: {
    role: { key: string; tenantUserId: string; capabilities: unknown; tableGrants: unknown; deletedAt: Date | null };
  }[];
}

/** Estado lido por requisição pelo `authMiddleware`: versão do token, datas reais e, se houver, o vínculo de funcionário. */
export interface AuthState {
  tokenVersion: number;
  createdAt: Date;
  updatedAt: Date;
  membership: AuthStateMembership | null;
}

/** O que a troca de senha por link lê da conta: a marca sai de `password` + `email`. */
export interface AccountSecurity {
  id: string;
  email: string;
  password: string;
  locale: string;
  membership: { tenantUserId: string; status: string } | null;
}

/**
 * Interface defining the contract for User data access operations.
 * All methods should handle data access and transformation consistently.
 */
export interface IUserRepository {
  /**
   * Creates a new user in the database.
   * @param data - User creation data
   * @returns The created user with all fields
   */
  createUser(data: Prisma.UserCreateInput, tx?: Prisma.TransactionClient): Promise<Prisma.UserGetPayload<{}>>;

  /** Has the user a tenant membership, as member or as tenant owner? */
  getTenantMembershipLinks(id: string): Promise<{ asMember: boolean; asTenant: boolean }>;

  /**
   * Retrieves a paginated list of users.
   * @param page - Page number (1-based)
   * @param limit - Number of items per page
   * @returns Object containing users array and total count
   */
  getAllUsers(page?: number, limit?: number): Promise<{
    users: Array<{
      id: string;
      name: string | null;
      username: string;
      email: string;
      role: Role;
      locale: string;
      currency: string;
      createdAt: Date;
      updatedAt: Date;
    }>;
    totalCount: number;
  }>;

  /**
   * Retrieves a user by their ID.
   * @param id - User ID
   * @returns User without sensitive data or null if not found
   */
  getUserById(id: string): Promise<{
    id: string;
    name: string | null;
    username: string;
    email: string;
    role: Role;
    locale: string;
    currency: string;
    createdAt: Date;
    updatedAt: Date;
  } | null>;

  /**
   * Retrieves a user by their username.
   * @param username - Username to search for
   * @returns User with all fields including password or null if not found
   */
  getUserByUsername(username: string): Promise<{
    id: string;
    name: string | null;
    username: string;
    email: string;
    password: string;
    role: Role;
    locale: string;
    currency: string;
    createdAt: Date;
    updatedAt: Date;
    /** Token version in the same read as the password. Never put it in an API response. */
    tokenVersion?: number;
  } | null>;

  /**
   * Retrieves a user by their email.
   * @param email - Email to search for
   * @returns User with all fields including password or null if not found
   */
  getUserByEmail(email: string): Promise<{
    id: string;
    name: string | null;
    username: string;
    email: string;
    password: string;
    role: Role;
    locale: string;
    currency: string;
    createdAt: Date;
    updatedAt: Date;
    /** Token version in the same read as the password. Never put it in an API response. */
    tokenVersion?: number;
  } | null>;

  /**
   * Updates a user's information.
   * @param id - User ID
   * @param data - Update data
   * @param inSameTransaction - Writes that must commit or fail together with this one
   * @returns Updated user without sensitive data
   */
  updateUser(id: string, data: Prisma.UserUpdateInput, inSameTransaction?: (tx: Prisma.TransactionClient) => Promise<unknown>): Promise<{
    id: string;
    name: string | null;
    username: string;
    email: string;
    role: Role;
    locale: string;
    currency: string;
    createdAt: Date;
    updatedAt: Date;
    /** Token version produced by this very write. Never put it in an API response. */
    tokenVersion?: number;
  }>;

  /**
   * Deletes a user from the database.
   * @param id - User ID
   * @returns The deleted user
   */
  deleteUser(id: string): Promise<Prisma.UserGetPayload<{}>>;

  /**
   * Storage keys of what `deleteUser` leaves on disk: every CRM attachment (active or soft-deleted) and every
   * accounting import/export file (ECD, ECF, spreadsheets). The caller removes the binaries (§3.4 #12).
   * @param id - User ID
   */
  getStorageKeys(id: string): Promise<string[]>;
  /** Documentos do usuário: os arquivos de upload em disco saem junto com a conta. */
  getDocumentIds(id: string): Promise<string[]>;

  /**
   * Counts users with the given role.
   * @param role - Role to count
   * @returns Number of users holding that role
   */
  countByRole(role: Role): Promise<number>;

  /**
   * Whether any `onDelete: Restrict` dependent (accounting trail) references the user.
   * @param id - User ID
   */
  hasRestrictedDependents(id: string): Promise<boolean>;

  /** Current token version, or null when the user does not exist. */
  getTokenVersion(id: string, tx?: Prisma.TransactionClient): Promise<number | null>;

  /** Token version plus the row's timestamps, for the auth middleware (§3.4 #20); null when the user does not exist. */
  getAuthState(id: string): Promise<AuthState | null>;

  /** Bumps the token version, invalidating every previously issued JWT; returns the version this write produced. */
  incrementTokenVersion(id: string, tx?: Prisma.TransactionClient): Promise<number>;

  /** Só o hash da senha, para reconfirmar a identidade de quem já tem sessão; `null` = conta inexistente. */
  getPasswordHash(id: string): Promise<string | null>;

  findAccountSecurity(id: string, tx?: Prisma.TransactionClient): Promise<AccountSecurity | null>;

  /**
   * Grava a senha nova e sobe o `tokenVersion` numa escrita só, se senha e e-mail ainda forem os lidos.
   * `false`: a conta mudou nesse intervalo e nada foi gravado.
   */
  replacePasswordIfUnchanged(
    id: string,
    read: { password: string; email: string },
    newPasswordHash: string,
    tx: Prisma.TransactionClient,
  ): Promise<boolean>;

  runTransaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T>;
}
