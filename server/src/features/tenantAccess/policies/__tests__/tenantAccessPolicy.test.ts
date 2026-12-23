import { TenantAccessPolicy } from '../TenantAccessPolicy';
import type { Capability, TenantAccess } from '../../models/TenantAccess.model';

const policy = new TenantAccessPolicy();
const access = (capabilities: string[], unitIds: string[] | null = null): TenantAccess => ({
  membershipId: 'm',
  roleKeys: [],
  capabilities: new Set(capabilities) as TenantAccess['capabilities'],
  tableGrants: new Map(),
  unitIds,
});
const owner = { userId: 'dono', access: null };
const manager = { userId: 'gil', access: access(['members.manage', 'sales.operate'], ['u1']) };
const role = (...capabilities: Capability[]) => ({ capabilities, tableGrants: [] });

describe('TenantAccessPolicy (item 13)', () => {
  it('o dono pode tudo', () => {
    expect(() => policy.assertCanGrant(owner, [role('members.manage', 'finance.payables')])).not.toThrow();
  });

  it('sem members.manage não gerencia', () => {
    expect(() => policy.assertCanManage({ userId: 'ana', access: access(['sales.operate']) })).toThrow();
  });

  it('gerente não passa do que tem nem concede members.manage', () => {
    expect(() => policy.assertCanGrant(manager, [role('sales.operate')])).not.toThrow();
    for (const r of [role('finance.payables'), role('members.manage')]) {
      expect(() => policy.assertCanGrant(manager, [r])).toThrow(expect.objectContaining({ errorCode: 'GRANT_ESCALATION' }));
    }
  });

  it('gerente preso a unidade não abre todas nem outra', () => {
    expect(() => policy.assertUnits(manager, ['u1'])).not.toThrow();
    expect(() => policy.assertUnits(manager, null)).toThrow();
    expect(() => policy.assertUnits(manager, ['u2'])).toThrow();
  });
});
