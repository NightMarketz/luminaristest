import type { Capability, GrantAccess } from './TenantAccess.model';

export interface StoredTableGrant {
  tableId: string;
  access: GrantAccess;
  origin: 'OWNER' | 'SUGGESTED';
  screenKey?: string;
}

export interface DismissedGrant {
  tableId: string;
  screenKey: string;
}

export interface TenantRoleRecord {
  id: string;
  key: string;
  label: string;
  capabilities: Capability[];
  tableGrants: StoredTableGrant[];
  dismissedGrants: DismissedGrant[];
  version: number;
  memberCount: number;
  deletedAt: Date | null;
}

export interface TenantInviteRecord {
  id: string;
  tenantUserId: string;
  roleIds: string[];
  unitIds: string[] | null;
  label: string | null;
  status: string;
  expiresAt: Date;
  createdById: string;
}

export interface TenantMemberRecord {
  id: string;
  tenantUserId: string;
  memberUserId: string;
  name: string;
  username: string;
  status: 'ACTIVE' | 'REVOKED';
  unitIds: string[] | null;
  version: number;
  createdAt: Date;
  revokedAt: Date | null;
  roleIds: string[];
}
