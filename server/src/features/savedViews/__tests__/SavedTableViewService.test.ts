/**
 * SavedTableViewService unit tests — CRUD happy paths + cross-tenant isolation.
 *
 * A view owned by another user must be reported as NotFoundError (never
 * ForbiddenError) to prevent enumeration. ADMIN may act on any view.
 */
import { SavedTableViewService } from '../services/SavedTableViewService';
import { SavedTableViewPolicy } from '../policies/SavedTableViewPolicy';
import type { ISavedTableViewRepository } from '../repositories/ISavedTableViewRepository';
import type { ISavedTableView } from '../models/SavedTableView.model';
import { IUser, Role } from '../../users/models/User.model';
import { NotFoundError } from '../../../lib/errors';
import type { UserContext } from '../../../lib/authUtils';
import { DynamicTableService } from '../../dynamicTables/services/DynamicTableService';
import { DynamicTablePolicy } from '../../dynamicTables/policies/DynamicTablePolicy';

const referenceDate = new Date('2026-06-17T00:00:00.000Z');

const makeActor = (id: string, username: string, role: Role = Role.USER): IUser & UserContext => ({
  id, userId: id, tenantUserId: id, actorKind: 'OWNER', access: null, name: username, username, email: `${username}@x.com`, userEmail: `${username}@x.com`,
  role, userRole: role, createdAt: referenceDate, updatedAt: referenceDate,
});
const owner = makeActor('user_owner', 'owner');
const intruder = makeActor('user_other', 'other');
const admin = makeActor('user_admin', 'admin', Role.ADMIN);

// Tabelas do cenário: a leitura usa o getTableById e a policy reais de dynamicTables.
const tables = [
  { id: 'table_1', userId: owner.userId, name: 'clients' },
  { id: 'table_other', userId: intruder.userId, name: 'leads' },
];
const tableReader = {
  repository: {
    findTableById: async (id: string) => tables.find((t) => t.id === id) ?? null,
    findTableByName: async (userId: string, name: string) =>
      tables.find((t) => t.userId === userId && t.name === name) ?? null,
  },
  policy: new DynamicTablePolicy(),
  getTableById: DynamicTableService.prototype.getTableById,
} as unknown as DynamicTableService;

const makeView = (over: Partial<ISavedTableView> = {}): ISavedTableView => ({
  id: 'view_1',
  userId: owner.id,
  tableId: 'table_1',
  name: 'My View',
  config: { query: 'acme', fieldFilters: { status: 'open' }, sortConfig: { field: 'name', direction: 'asc' } },
  createdAt: referenceDate,
  updatedAt: referenceDate,
  ...over,
});

function buildService(overrides: Partial<jest.Mocked<ISavedTableViewRepository>> = {}) {
  const repo: jest.Mocked<ISavedTableViewRepository> = {
    create: jest.fn(),
    findManyByUserAndTable: jest.fn(),
    findById: jest.fn(),
    update: jest.fn(),
    softDelete: jest.fn(),
    softDeleteByUserId: jest.fn(),
    ...overrides,
  };
  const service = new SavedTableViewService(repo, new SavedTableViewPolicy(), tableReader);
  return { service, repo };
}

beforeEach(() => jest.clearAllMocks());

describe('SavedTableViewService', () => {
  it('list returns the actor-scoped views for a table', async () => {
    const { service, repo } = buildService();
    const views = [makeView()];
    repo.findManyByUserAndTable.mockResolvedValue(views);

    const result = await service.list(owner, 'table_1');

    expect(repo.findManyByUserAndTable).toHaveBeenCalledWith(owner.id, 'table_1');
    expect(result).toEqual(views);
  });

  it('create scopes the new view to the actor', async () => {
    const { service, repo } = buildService();
    const created = makeView();
    repo.create.mockResolvedValue(created);

    const dto = { tableId: 'table_1', name: 'My View', config: { query: 'acme' } };
    const result = await service.create(owner, dto);

    expect(repo.create).toHaveBeenCalledWith({
      userId: owner.id,
      tableId: 'table_1',
      name: 'My View',
      config: { query: 'acme' },
    });
    expect(result).toBe(created);
  });

  it('update applies the patch for the owner', async () => {
    const { service, repo } = buildService();
    repo.findById.mockResolvedValue(makeView());
    const updated = makeView({ name: 'Renamed' });
    repo.update.mockResolvedValue(updated);

    const result = await service.update(owner, 'view_1', { name: 'Renamed' });

    expect(repo.update).toHaveBeenCalledWith('view_1', { name: 'Renamed' });
    expect(result.name).toBe('Renamed');
  });

  it('delete soft-deletes the owner view', async () => {
    const { service, repo } = buildService();
    repo.findById.mockResolvedValue(makeView());

    await service.delete(owner, 'view_1');

    expect(repo.softDelete).toHaveBeenCalledWith('view_1');
  });

  it('ADMIN may update any user view', async () => {
    const { service, repo } = buildService();
    repo.findById.mockResolvedValue(makeView({ userId: owner.id }));
    repo.update.mockResolvedValue(makeView({ name: 'AdminEdit' }));

    const result = await service.update(admin, 'view_1', { name: 'AdminEdit' });

    expect(result.name).toBe('AdminEdit');
    expect(repo.update).toHaveBeenCalled();
  });

  it('update of another user view throws NotFoundError (no enumeration leak)', async () => {
    const { service, repo } = buildService();
    repo.findById.mockResolvedValue(makeView({ userId: owner.id }));

    await expect(service.update(intruder, 'view_1', { name: 'X' })).rejects.toBeInstanceOf(NotFoundError);
    expect(repo.update).not.toHaveBeenCalled();
  });

  it('delete of another user view throws NotFoundError and does not soft-delete', async () => {
    const { service, repo } = buildService();
    repo.findById.mockResolvedValue(makeView({ userId: owner.id }));

    await expect(service.delete(intruder, 'view_1')).rejects.toBeInstanceOf(NotFoundError);
    expect(repo.softDelete).not.toHaveBeenCalled();
  });

  it('update of a missing view throws NotFoundError', async () => {
    const { service, repo } = buildService();
    repo.findById.mockResolvedValue(null);

    await expect(service.update(owner, 'view_x', { name: 'X' })).rejects.toBeInstanceOf(NotFoundError);
  });

  const newView = (tableId: string) => ({ tableId, name: 'My View', config: {} });

  it.each([
    ['of another user', 'table_other'],
    ['that does not exist', 'table_missing'],
    ['referenced by name instead of id', 'clients'],
  ])('create rejects a table %s with NotFoundError and writes nothing', async (_case, tableId) => {
    const { service, repo } = buildService();

    await expect(service.create(owner, newView(tableId))).rejects.toBeInstanceOf(NotFoundError);
    expect(repo.create).not.toHaveBeenCalled();
  });

  it('create accepts any existing table for ADMIN, as the table read rule does', async () => {
    const { service, repo } = buildService();

    await service.create(admin, newView('table_1'));

    expect(repo.create).toHaveBeenCalledWith(expect.objectContaining({ userId: admin.id, tableId: 'table_1' }));
  });

  it.each(['table_other', 'table_missing'])('update rejects moving the view to %s', async (tableId) => {
    const { service, repo } = buildService();
    repo.findById.mockResolvedValue(makeView());

    await expect(service.update(owner, 'view_1', { tableId })).rejects.toBeInstanceOf(NotFoundError);
    expect(repo.update).not.toHaveBeenCalled();
  });

  it('update keeps working for an old view when the table is not being changed', async () => {
    const { service, repo } = buildService();
    repo.findById.mockResolvedValue(makeView({ tableId: 'table_missing' }));

    await service.update(owner, 'view_1', { tableId: 'table_missing', name: 'Renamed' });

    expect(repo.update).toHaveBeenCalledWith('view_1', { tableId: 'table_missing', name: 'Renamed' });
  });
});
