/**
 * Unit tests for UserPolicy — the authorization matrix (pure, no I/O).
 *
 * This is the cheapest, highest-value layer to cover exhaustively: authorization is a boolean
 * decision with no DB, so every (role × target) combination is locked here. Reference example for
 * the `*.spec.ts` (unit) project.
 */
import { UserPolicy } from '../UserPolicy';
import { Role } from '../../models/User.model';
import type { UserContext } from '@/types/UserContext';

const policy = new UserPolicy();

const actor = (role: Role, userId = 'self'): UserContext => ({
  id: userId,
  userId,
  tenantUserId: userId, actorKind: 'OWNER', access: null,
  name: 'n',
  username: 'u',
  email: 'u@test.co',
  userEmail: 'u@test.co',
  role,
  userRole: role,
  createdAt: new Date(),
  updatedAt: new Date(),
});

const admin = actor(Role.ADMIN, 'admin-1');
const user = actor(Role.USER, 'user-1');
// PLATFORM_ADMIN is not in the domain enum on purpose (granted only by the CLI); it reaches the policy
// as a runtime string, from the JWT (actor) or from the database (target).
const PLATFORM = 'PLATFORM_ADMIN';
const platformAdmin = actor(PLATFORM as unknown as Role, 'platform-1');

describe('UserPolicy.canListAll', () => {
  it('allows ADMIN', () => expect(policy.canListAll(admin)).toBe(true));
  it('denies USER', () => expect(policy.canListAll(user)).toBe(false));
  it('denies unauthenticated (null)', () => expect(policy.canListAll(null)).toBe(false));
});

describe('UserPolicy.canView', () => {
  it('lets ADMIN view anyone', () => expect(policy.canView(admin, 'someone-else')).toBe(true));
  it('lets a USER view their own profile', () => expect(policy.canView(user, 'user-1')).toBe(true));
  it('forbids a USER from viewing another user (tenant isolation)', () =>
    expect(policy.canView(user, 'user-2')).toBe(false));
  it('denies unauthenticated', () => expect(policy.canView(null, 'user-1')).toBe(false));
});

describe('UserPolicy.canCreate', () => {
  it('allows public signup (null actor)', () => expect(policy.canCreate(null)).toBe(true));
  it('allows ADMIN', () => expect(policy.canCreate(admin)).toBe(true));
  it('forbids a logged-in USER from creating other users', () =>
    expect(policy.canCreate(user)).toBe(false));
});

describe('UserPolicy.canUpdate (owner-or-admin)', () => {
  it('ADMIN can update a USER or another ADMIN', () => {
    expect(policy.canUpdate(admin, 'user-2', Role.USER)).toBe(true);
    expect(policy.canUpdate(admin, 'admin-2', Role.ADMIN)).toBe(true);
  });
  it('USER can update only themselves', () => {
    expect(policy.canUpdate(user, 'user-1', Role.USER)).toBe(true);
    expect(policy.canUpdate(user, 'user-2', Role.USER)).toBe(false);
  });
  it('unauthenticated cannot update', () => expect(policy.canUpdate(null, 'user-1', Role.USER)).toBe(false));
  it('ADMIN cannot update a PLATFORM_ADMIN', () => expect(policy.canUpdate(admin, 'platform-1', PLATFORM)).toBe(false));
  it('PLATFORM_ADMIN can update only themselves', () => {
    expect(policy.canUpdate(platformAdmin, 'platform-1', PLATFORM)).toBe(true);
    expect(policy.canUpdate(platformAdmin, 'user-2', Role.USER)).toBe(false);
  });
  it('a stale ADMIN token of someone who is now PLATFORM_ADMIN still edits only themselves', () => {
    expect(policy.canUpdate(actor(Role.ADMIN, 'platform-1'), 'platform-1', PLATFORM)).toBe(true);
    expect(policy.canUpdate(actor(Role.ADMIN, 'platform-1'), 'platform-9', PLATFORM)).toBe(false);
  });
  it('fails closed when the target role is missing', () => {
    expect(policy.canUpdate(admin, 'user-2', undefined as unknown as string)).toBe(false);
  });
});

describe('UserPolicy.canDelete (admin-only)', () => {
  // Deleting a User cascade-deletes its business data, so self-service delete is disallowed.
  it('ADMIN can delete a USER or another ADMIN', () => {
    expect(policy.canDelete(admin, 'user-2', Role.USER)).toBe(true);
    expect(policy.canDelete(admin, 'admin-2', Role.ADMIN)).toBe(true);
  });
  it('USER cannot delete — not even themselves', () => {
    expect(policy.canDelete(user, 'user-1', Role.USER)).toBe(false);
    expect(policy.canDelete(user, 'user-2', Role.USER)).toBe(false);
  });
  it('unauthenticated cannot delete', () => expect(policy.canDelete(null, 'user-1', Role.USER)).toBe(false));
  it('nobody deletes a PLATFORM_ADMIN through the API (ADMIN or the PLATFORM_ADMIN itself)', () => {
    expect(policy.canDelete(admin, 'platform-1', PLATFORM)).toBe(false);
    expect(policy.canDelete(platformAdmin, 'platform-1', PLATFORM)).toBe(false);
  });
  it('fails closed when the target role is missing', () => {
    expect(policy.canDelete(admin, 'user-2', undefined as unknown as string)).toBe(false);
  });
});

describe('UserPolicy.canChangeRole', () => {
  it('only ADMIN can change roles of a USER or an ADMIN (USER <-> ADMIN)', () => {
    expect(policy.canChangeRole(admin, Role.USER, Role.ADMIN)).toBe(true);
    expect(policy.canChangeRole(admin, Role.ADMIN, Role.USER)).toBe(true);
    expect(policy.canChangeRole(user, Role.USER, Role.ADMIN)).toBe(false);
    expect(policy.canChangeRole(null, Role.USER, Role.ADMIN)).toBe(false);
  });
  it('nobody promotes to PLATFORM_ADMIN through the API — not a USER, not an ADMIN, not the actor themselves', () => {
    expect(policy.canChangeRole(admin, Role.USER, PLATFORM)).toBe(false);
    expect(policy.canChangeRole(admin, Role.ADMIN, PLATFORM)).toBe(false);
    expect(policy.canChangeRole(platformAdmin, Role.USER, PLATFORM)).toBe(false);
  });
  it('nobody changes (demotes) the role of a PLATFORM_ADMIN through the API', () => {
    expect(policy.canChangeRole(admin, PLATFORM, Role.USER)).toBe(false);
    expect(policy.canChangeRole(admin, PLATFORM, Role.ADMIN)).toBe(false);
    expect(policy.canChangeRole(platformAdmin, PLATFORM, Role.USER)).toBe(false);
  });
  it('fails closed when the target role is missing', () => {
    expect(policy.canChangeRole(admin, undefined as unknown as string, Role.ADMIN)).toBe(false);
  });
});
