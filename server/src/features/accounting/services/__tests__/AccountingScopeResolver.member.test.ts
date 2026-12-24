/** USUARIOS-DO-TENANT UT-3.1 (item 18): funcionário opera os livros do dono, só nas unidades dele. */
import { UnitDeletedError, UnitNotFoundError } from '../../../../lib/errors';
import type { TenantAccess } from '../../../tenantAccess/public/tenantAccess.types';
import { resolveAccountingScopeInternal } from '../../../platform/public/resolveAccountingScopeInternal';
import { AccountingScopeResolver } from '../AccountingScopeResolver';

type RowState = 'live' | 'deleted' | null;

function build(state: RowState = 'live') {
  const unitRows = { findUnitRowState: jest.fn(async (): Promise<RowState> => state) };
  const assignments = {
    resolveGovernanceScope: jest.fn(async () => ({ ...resolveAccountingScopeInternal({ userId: 'dono' }, 'A'), actorUserId: 'contador' })),
  };
  return { unitRows, assignments, resolver: new AccountingScopeResolver(unitRows as never, assignments as never) };
}

const access = (unitIds: string[] | null): TenantAccess => ({
  membershipId: 'm1',
  roleKeys: ['caixa'],
  capabilities: new Set(['accounting.read']),
  tableGrants: new Map(),
  unitIds,
});
const member = (unitIds: string[] | null) => ({ userId: 'ana', tenantUserId: 'dono', access: access(unitIds) });

it('dono: o mesmo escopo de sempre, sem o campo access', async () => {
  const { resolver } = build();
  const scope = await resolver.resolve({ userId: 'dono', tenantUserId: 'dono', access: null }, 'A', { access: 'write' });
  expect(scope).toStrictEqual(resolveAccountingScopeInternal({ userId: 'dono' }, 'A'));
});

it.each([[['A']], [null]])('funcionário (unidades %j): dono na posse, ele na autoria; a unidade é conferida no dono', async (units) => {
  const { resolver, unitRows } = build();
  const scope = await resolver.resolve(member(units), 'A', { access: 'write' });
  expect(scope).toMatchObject({ ownerUserId: 'dono', actorUserId: 'ana', unitId: 'A', access: access(units) });
  expect(unitRows.findUnitRowState).toHaveBeenCalledWith('dono', 'A');
});

it.each([[['A']], [[]]])('unidade fora da lista %j: o mesmo 404 da inexistente, sem consultar units', async (units) => {
  const outside = build('live');
  const refused = await outside.resolver.resolve(member(units), 'B', { access: 'read' }).catch((e) => e);
  expect(outside.unitRows.findUnitRowState).not.toHaveBeenCalled();
  const missing = await build(null).resolver.resolve(member(null), 'B', { access: 'read' }).catch((e) => e);
  expect(refused).toBeInstanceOf(UnitNotFoundError);
  expect([refused.statusCode, refused.code, refused.message]).toEqual([missing.statusCode, missing.code, missing.message]);
});

it('unidade apagada: o funcionário segue a mesma tabela read/write', async () => {
  const { resolver } = build('deleted');
  await expect(resolver.resolve(member(['A']), 'A', { access: 'read' })).resolves.toMatchObject({ unitDeleted: true });
  await expect(resolver.resolve(member(['A']), 'A', { access: 'write' })).rejects.toBeInstanceOf(UnitDeletedError);
});

it('funcionário sem dono no contexto: recusa, nunca cai nos próprios livros', async () => {
  const { resolver, unitRows } = build();
  await expect(resolver.resolve({ userId: 'ana', access: access(null) }, 'A', { access: 'read' })).rejects.toBeInstanceOf(UnitNotFoundError);
  expect(unitRows.findUnitRowState).not.toHaveBeenCalled();
});

it('contador e chamador interno seguem sem access', async () => {
  const { resolver } = build();
  const governance = await resolver.resolveGovernance({ userId: 'contador' }, 'A', 'dono', { access: 'read' });
  expect(governance).toMatchObject({ ownerUserId: 'dono', actorUserId: 'contador' });
  expect(governance.access).toBeUndefined();
  expect(resolveAccountingScopeInternal({ userId: 'dono' }, 'A').access).toBeUndefined();
});
