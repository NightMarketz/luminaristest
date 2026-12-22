import type { IUser } from '../../users/public/user.types';
import { Role } from '../../users/public/user.types';
import { ForbiddenError, NotFoundError } from '../../../lib/errors';
import type { UserContext } from '../../../lib/authUtils';
import type { DynamicTableService } from '../../dynamicTables/public/dynamicTableService';
import type { ISavedTableViewRepository } from '../repositories/ISavedTableViewRepository';
import type { ISavedTableViewPolicy } from '../policies/ISavedTableViewPolicy';
import { ISavedTableView } from '../models/SavedTableView.model';
import {
  CreateSavedTableViewDto,
  UpdateSavedTableViewDto,
} from '../dtos/SavedTableViewDto';

/**
 * Business logic for per-user saved table views. Views are scoped to the actor;
 * a view belonging to another user is reported as NotFound (no enumeration leak).
 */
export class SavedTableViewService {
  constructor(
    private readonly repository: ISavedTableViewRepository,
    private readonly policy: ISavedTableViewPolicy,
    private readonly tables: Pick<DynamicTableService, 'getTableById'>
  ) {}

  /**
   * Lists the actor's saved views for a table.
   * @param actor - Authenticated user
   * @param tableId - IDynamicTable.id scope
   */
  public async list(actor: IUser, tableId: string): Promise<ISavedTableView[]> {
    return this.repository.findManyByUserAndTable(actor.id, tableId);
  }

  /**
   * Creates a saved view owned by the actor.
   * Missing or unreadable table → NotFoundError, nothing written.
   * @param actor - Authenticated user
   * @param dto - Validated create payload
   */
  public async create(actor: UserContext, dto: CreateSavedTableViewDto): Promise<ISavedTableView> {
    await this.assertReadableTable(actor, dto.tableId);
    return this.repository.create({
      userId: actor.id,
      tableId: dto.tableId,
      name: dto.name,
      config: dto.config,
    });
  }

  /**
   * Updates a saved view the actor owns (or any view if ADMIN).
   * Cross-tenant or missing view → NotFoundError. Changing tableId follows the create rule.
   * @param actor - Authenticated user
   * @param id - View ID
   * @param patch - Validated partial update
   */
  public async update(
    actor: UserContext,
    id: string,
    patch: UpdateSavedTableViewDto
  ): Promise<ISavedTableView> {
    const existing = await this.repository.findById(id);
    const isAdmin = actor.role === Role.ADMIN;
    if (!existing || (existing.userId !== actor.id && !isAdmin)) {
      throw new NotFoundError('Saved view not found');
    }
    if (!this.policy.canUpdate(actor, existing.userId)) {
      throw new ForbiddenError('You do not have permission to update this saved view.');
    }
    if (patch.tableId !== undefined && patch.tableId !== existing.tableId) {
      await this.assertReadableTable(actor, patch.tableId);
    }
    return this.repository.update(id, patch);
  }

  /**
   * Soft-deletes a saved view the actor owns (or any view if ADMIN).
   * Cross-tenant or missing view → NotFoundError.
   * @param actor - Authenticated user
   * @param id - View ID
   */
  public async delete(actor: IUser, id: string): Promise<void> {
    const existing = await this.repository.findById(id);
    const isAdmin = actor.role === Role.ADMIN;
    if (!existing || (existing.userId !== actor.id && !isAdmin)) {
      throw new NotFoundError('Saved view not found');
    }
    if (!this.policy.canDelete(actor, existing.userId)) {
      throw new ForbiddenError('You do not have permission to delete this saved view.');
    }
    await this.repository.softDelete(id);
  }

  /** Same read rule as dynamicTables; "not allowed" is reported as NotFound. */
  private async assertReadableTable(actor: UserContext, tableId: string): Promise<void> {
    try {
      const table = await this.tables.getTableById(actor, tableId);
      // getTableById also resolves by name; a view must store the id.
      if (table.id === tableId) return;
    } catch (error) {
      if (!(error instanceof ForbiddenError)) throw error;
    }
    throw new NotFoundError('Table not found.');
  }
}
