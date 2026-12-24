import type { IUserRepository, AuthState } from '../repositories/IUserRepository';
import type { IUserPolicy } from '../policies/IUserPolicy';
import type { IChunkVectorRepository } from '../../documents/repositories/IChunkVectorRepository';
import { CreateUserDto, UpdateUserDto } from '../dtos/UserDto';
import bcrypt from 'bcryptjs';
import type { IUser } from '../models/User.model';
import { Role } from '../models/User.model';
import type { UserContext } from '../../../types/UserContext';
import { Prisma } from 'generated/prisma';
import { AppError, ForbiddenError, NotFoundError, UnauthorizedError, ValidationError, ConflictError } from '../../../lib/errors';
import logger from '../../../lib/logger';
import * as storage from '../../../lib/attachmentStorage';
import { DocumentFileStore } from '../../../lib/documentFileStore';
import type { ISecondFactorRepository } from '../repositories/ISecondFactorRepository';
import { SecondFactorRepository } from '../repositories/SecondFactorRepository';

/**
 * Public user profile type - minimal user information for public viewing
 */
export interface PublicUserProfile {
  id: string;
  name: string;
  username: string;
}

/**
 * Safe user profile type - full user information excluding sensitive data
 */
export type SafeUserProfile = Omit<IUser, 'password'>;

export class UserService {
  constructor(
    private userRepository: IUserRepository,
    private userPolicy: IUserPolicy,
    private vectorRepository: IChunkVectorRepository,
    private documentFiles: Pick<DocumentFileStore, 'delete'> = new DocumentFileStore(),
    private trustedDevices: Pick<ISecondFactorRepository, 'revokeTrustedDevices'> = new SecondFactorRepository()
  ) { }

  /**
   * Creates a new user
   * @param data - User creation data
   * @param actor - The user performing the action (null for public signup)
   * @returns Created user profile
   * @throws {ForbiddenError} If actor is not authorized
   * @throws {ConflictError} If username/email exists
   * @throws {ValidationError} If data is invalid
   */
  public async createUser(data: CreateUserDto, actor: UserContext | null = null): Promise<SafeUserProfile> {
    // Input is validated at the boundary (controller via DTO); the service trusts the typed input.

    // Check permissions
    if (actor && !this.userPolicy.canCreate(actor)) {
      throw new ForbiddenError('You are not authorized to create users');
    }
    if (!actor && !this.userPolicy.canCreate(null)) {
      throw new ForbiddenError('Public user creation is not allowed');
    }

    // Check uniqueness
    const existingUsername = await this.userRepository.getUserByUsername(data.username);
    if (existingUsername) {
      throw new ConflictError('Username already exists', 'USERNAME_EXISTS');
    }
    const existingEmail = await this.userRepository.getUserByEmail(data.email);
    if (existingEmail) {
      throw new ConflictError('Email already exists', 'EMAIL_EXISTS');
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(data.password, 10);

    // Determine role
    let roleToSet = data.role || Role.USER;
    if (roleToSet === Role.ADMIN && (!actor || actor.role !== Role.ADMIN)) {
      roleToSet = Role.USER;
    }

    // Create user
    const newUser = await this.userRepository.createUser({
      ...data,
      password: hashedPassword,
      role: roleToSet
    });

    // Return safe profile
    return {
      id: newUser.id,
      name: newUser.name ?? '',
      username: newUser.username,
      email: newUser.email,
      role: newUser.role as Role,
      locale: newUser.locale,
      currency: newUser.currency,
      createdAt: newUser.createdAt,
      updatedAt: newUser.updatedAt,
    };
  }

  /**
   * Verifies login credentials and returns the safe profile (no password) on success.
   * `identifier` is matched against username first, then email. Throws a single generic
   * UnauthorizedError for both "no such user" and "wrong password" to avoid user enumeration.
   * @throws {UnauthorizedError} If the identifier is unknown or the password does not match.
   */
  public async authenticate(identifier: string, password: string): Promise<SafeUserProfile> {
    return (await this.authenticateForSession(identifier, password)).user;
  }

  /**
   * Same check as `authenticate`, plus the token version read in the SAME query that brought the password and the role.
   * A session issued from it can never be newer than the password it checked: if the password changes afterwards, the
   * version in the token is already stale. Reading the version in a later query let a login with the old password cross
   * a password change.
   */
  public async authenticateForSession(
    identifier: string,
    password: string,
  ): Promise<{ user: SafeUserProfile; tokenVersion: number }> {
    const user =
      (await this.userRepository.getUserByUsername(identifier)) ??
      (await this.userRepository.getUserByEmail(identifier));

    if (!user || !(await bcrypt.compare(password, user.password))) {
      throw new UnauthorizedError('Invalid credentials');
    }

    return {
      user: {
        id: user.id,
        name: user.name ?? '',
        username: user.username,
        email: user.email,
        role: user.role as Role,
        locale: user.locale,
        currency: user.currency,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      },
      tokenVersion: user.tokenVersion ?? 0,
    };
  }

  /**
   * Retrieves a paginated list of users
   * @param actor - The user performing the action
   * @param page - Page number (1-based)
   * @param limit - Items per page
   * @returns Paginated list of users
   * @throws {ForbiddenError} If actor is not authorized
   */
  public async getAllUsers(actor: UserContext | null, page?: number, limit?: number) {
    if (!this.userPolicy.canListAll(actor)) {
      throw new ForbiddenError('You are not authorized to list all users');
    }
    return this.userRepository.getAllUsers(page, limit);
  }

  /**
   * Retrieves a user by ID
   * @param id - User ID
   * @param actor - The user performing the action
   * @returns Safe user profile (no password); admins or the user themselves only
   * @throws {ForbiddenError} If actor is not authorized
   * @throws {NotFoundError} If user not found
   */
  public async getUserById(id: string, actor: UserContext | null): Promise<SafeUserProfile> {
    // canView grants access only to admins or the user themselves (tenant isolation).
    if (!this.userPolicy.canView(actor, id)) {
      throw new ForbiddenError('You are not authorized to view this user');
    }

    const user = await this.userRepository.getUserById(id);
    if (!user) {
      throw new NotFoundError('User not found');
    }

    return {
      id: user.id,
      name: user.name ?? '',
      username: user.username,
      email: user.email,
      role: user.role,
      locale: user.locale,
      currency: user.currency,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }

  /**
   * Updates a user
   * @param id - User ID
   * @param data - Update data
   * @param actor - The user performing the action
   * @returns Updated user profile
   * @throws {UnauthorizedError} If not authenticated
   * @throws {ForbiddenError} If not authorized
   * @throws {NotFoundError} If user not found
   * @throws {ValidationError} If data is invalid
   */
  public async updateUser(id: string, data: UpdateUserDto, actor: UserContext | null): Promise<SafeUserProfile> {
    return (await this.updateUserForSession(id, data, actor)).user;
  }

  /**
   * `updateUser` plus the token version produced by that very write (same row, same statement). The caller that hands
   * out a new session must use THIS version, never a later read: another write in between (logout, an administrator's
   * reset) would otherwise make the new session look current. `tokenVersion` is undefined only for a repository that
   * does not report it; the caller then issues no session.
   */
  public async updateUserForSession(
    id: string,
    data: UpdateUserDto,
    actor: UserContext | null,
  ): Promise<{ user: SafeUserProfile; tokenVersion: number | undefined }> {
    if (!actor) {
      throw new UnauthorizedError('Authentication required to update user');
    }

    // Input is validated at the boundary (controller via DTO); the service trusts the typed input.
    // The policy decides with the TARGET's role as stored in the database. A target that does not exist is judged
    // as an ordinary account, so a caller who could never touch it still gets 403 before learning it is missing.
    const existingUser = await this.userRepository.getUserById(id);
    if (!existingUser) {
      if (!this.userPolicy.canUpdate(actor, id, Role.USER)) {
        throw new ForbiddenError('You are not authorized to update this user');
      }
      throw new NotFoundError('User not found');
    }
    if (!this.userPolicy.canUpdate(actor, id, existingUser.role)) {
      throw new ForbiddenError('You are not authorized to update this user');
    }

    // §3.4 #6 — changing one's own password or email requires the current password.
    // An ADMIN editing another user is exempt.
    // 400, not 401: the session is valid — a 401 here made the client treat it as an expired session (H2 21-1).
    const isSelf = actor.userId === id;
    if (isSelf && (data.password || data.email !== undefined)) {
      const withHash = await this.userRepository.getUserByUsername(existingUser.username);
      if (!data.currentPassword) {
        throw new AppError('A senha atual é obrigatória para trocar a senha ou o e-mail.', 400, 'CURRENT_PASSWORD_INVALID');
      }
      if (!withHash || !(await bcrypt.compare(data.currentPassword, withHash.password))) {
        throw new AppError('A senha atual está incorreta.', 400, 'CURRENT_PASSWORD_INVALID');
      }
    }

    const updateData: Prisma.UserUpdateInput = {};

    // Handle name update
    if (data.name !== undefined) {
      updateData.name = data.name;
    }

    // Handle role update
    if (data.role !== undefined) {
      if (this.userPolicy.canChangeRole(actor, existingUser.role, data.role)) {
        // Prevent locking out the system by demoting the last remaining admin.
        // (Mirrors the deleteUser last-admin guard.)
        if (
          existingUser.role === Role.ADMIN &&
          data.role !== Role.ADMIN &&
          (await this.userRepository.countByRole(Role.ADMIN)) <= 1
        ) {
          throw new ValidationError('Cannot demote the last admin user.');
        }
        // Funcionário não ganha papel de plataforma: o acesso dele é só o dos papéis do tenant.
        if (data.role !== Role.USER && (await this.userRepository.getTenantMembershipLinks(id)).asMember) {
          throw new ConflictError('A tenant member cannot hold a platform role.', 'MEMBER_CANNOT_HOLD_PLATFORM_ROLE');
        }
        updateData.role = data.role;
      } else if (existingUser.role !== data.role) {
        throw new ForbiddenError('You are not authorized to change user roles');
      }
    }

    // Handle email update
    if (data.email !== undefined) {
      updateData.email = data.email;
    }

    // Handle username update
    if (data.username !== undefined) {
      updateData.username = data.username;
    }

    // Handle password update
    if (data.password) {
      updateData.password = await bcrypt.hash(data.password, 10);
    }

    // Validate update data
    if (Object.keys(updateData).length === 0) {
      throw new ValidationError('No valid update fields provided');
    }

    // A new password or a role that really changes ends every open session of the account. The version goes up in the
    // SAME write as the password/role, so there is never a new password with an old session still valid (or the reverse)
    // if something fails in between. Sending the same role, or changing only name/username/email, leaves sessions alone.
    const roleChanged = data.role !== undefined && data.role !== existingUser.role;
    if (data.password || roleChanged) {
      updateData.tokenVersion = { increment: 1 };
    }

    // Senha nova também esquece os aparelhos lembrados (SEGUNDO-FATOR item 37), na mesma transação.
    const updatedUser = data.password
      ? await this.userRepository.runTransaction(async (tx) => {
          const written = await this.userRepository.updateUser(id, updateData, tx);
          await this.trustedDevices.revokeTrustedDevices(id, new Date(), tx);
          return written;
        })
      : await this.userRepository.updateUser(id, updateData);
    return {
      user: {
        id: updatedUser.id,
        name: updatedUser.name ?? '',
        username: updatedUser.username,
        email: updatedUser.email,
        role: updatedUser.role,
        locale: updatedUser.locale,
        currency: updatedUser.currency,
        createdAt: updatedUser.createdAt,
        updatedAt: updatedUser.updatedAt,
      },
      tokenVersion: updatedUser.tokenVersion,
    };
  }

  /**
   * Updates the authenticated user's own preferences (locale/currency).
   * Scoped to self by the caller; no role check required.
   */
  public async updatePreferences(userId: string, prefs: { locale?: string; currency?: string }) {
    const { tokenVersion: _tokenVersion, ...profile } = await this.userRepository.updateUser(userId, prefs);
    return profile; // the token version stays inside the service
  }

  /**
   * Deletes a user
   * @param id - User ID
   * @param actor - The user performing the action
   * @throws {UnauthorizedError} If not authenticated
   * @throws {ForbiddenError} If not authorized
   * @throws {NotFoundError} If user not found
   */
  public async deleteUser(id: string, actor: UserContext | null): Promise<void> {
    if (!actor) {
      throw new UnauthorizedError('Authentication required to delete user');
    }

    // Same order as updateUser: the policy gets the target's stored role; a missing target is judged as an ordinary account.
    const user = await this.userRepository.getUserById(id);
    if (!user) {
      if (!this.userPolicy.canDelete(actor, id, Role.USER)) {
        throw new ForbiddenError('You are not authorized to delete this user');
      }
      throw new NotFoundError('User not found');
    }
    if (!this.userPolicy.canDelete(actor, id, user.role)) {
      throw new ForbiddenError('You are not authorized to delete this user');
    }

    // Prevent locking out the system by deleting the last remaining admin.
    // Checked BEFORE the vector purge so we never erase vectors for a delete we then refuse.
    if (user.role === Role.ADMIN && (await this.userRepository.countByRole(Role.ADMIN)) <= 1) {
      throw new ValidationError('Cannot delete the last admin user.');
    }

    // O vínculo de funcionário fica para a trilha (desligar não apaga o User); também antes do purge, pelo mesmo motivo.
    const links = await this.userRepository.getTenantMembershipLinks(id);
    if (links.asMember || links.asTenant) {
      throw new ConflictError('User has a tenant membership and cannot be deleted', 'USER_HAS_TENANT_MEMBERSHIP');
    }

    // LGPD art.18 VI — right to erasure: purge the vectors BEFORE the SQL
    // delete.  If the vector index fails we abort here and the user record is still intact
    // so the operation can be retried.  True distributed transactions are not
    // available between the vector file and the main DB, so this ordering is the safest choice.
    // §3.4 #1 — a Restrict FK (accounting trail) would fail the SQL delete AFTER the purge.
    if (await this.userRepository.hasRestrictedDependents(id)) {
      throw new ConflictError('User has accounting records and cannot be deleted', 'USER_HAS_DEPENDENTS');
    }

    logger.info('Deleting vectors before user deletion (LGPD art.18 VI)', { userId: id });
    await this.vectorRepository.deleteByUser(id);

    const storageKeys = await this.userRepository.getStorageKeys(id);
    const documentIds = await this.userRepository.getDocumentIds(id);
    await this.userRepository.deleteUser(id);
    // Upload ainda na fila: o arquivo em DOCUMENTS_DIR não espera o job nem a varredura (best-effort; ela cobre a falha).
    for (const documentId of documentIds) {
      await this.documentFiles.delete(documentId).catch((err) => logger.warn('Uploaded document file left on disk', { userId: id, documentId, err }));
    }
    // §3.4 #12 — the rows are gone; remove their binaries (best-effort).
    for (const key of storageKeys) {
      await storage.deleteFile(key).catch((err) => logger.warn('Orphan attachment binary left on disk', { userId: id, err }));
    }
  }

  /** Current token version for JWT issue/verification; null when the user does not exist (§3.4 #3). */
  public async getTokenVersion(userId: string): Promise<number | null> {
    return this.userRepository.getTokenVersion(userId);
  }

  /** Token version + the user's real createdAt/updatedAt, read once per request by the auth middleware (§3.4 #20). */
  public async getAuthState(userId: string): Promise<AuthState | null> {
    return this.userRepository.getAuthState(userId);
  }

  /** Logout: invalidates every JWT issued to the user so far (§3.4 #3). */
  public async revokeTokens(userId: string): Promise<void> {
    await this.userRepository.incrementTokenVersion(userId);
  }
}
