/**
 * `getRowDataInTx` (guarda de proposta velha, TEAMMATES, 19/12/2026): lê a linha pela tx de quem confirma e só depois de
 * checar o acesso do usuário à tabela da linha (mesma checagem do `updateTableData`).
 */
import { DynamicTableService } from '../DynamicTableService';
import type { IDynamicTableRepository } from '../../repositories/IDynamicTableRepository';
import type { IDynamicTablePolicy } from '../../policies/IDynamicTablePolicy';
import type { UserContext } from '../../../../lib/authUtils';
import { ForbiddenError, NotFoundError } from '../../../../lib/errors';

const user = { id: 'u1', userId: 'u1', role: 'USER' } as unknown as UserContext;
const table = { id: 'tbl-1', userId: 'dono', name: 'T', schema: { fields: [] } };
const tx = { __fakeTx: true } as never;

function build(opts: { canView: boolean; table?: unknown }) {
  const txRepo = { findDataById: jest.fn(async () => ({ id: 'row-1', dynamicTableId: 'tbl-1', data: { nome: 'Ana' } })) };
  const root = {
    findTableByDataId: jest.fn(async () => (opts.table === undefined ? table : opts.table)),
    findDataById: jest.fn(async () => ({ id: 'row-1', dynamicTableId: 'tbl-1', data: { nome: 'RAIZ' } })),
    withTransaction: jest.fn(() => txRepo),
  };
  const policy = { canView: jest.fn(() => opts.canView), canManageData: () => true } as unknown as IDynamicTablePolicy;
  const svc = new DynamicTableService(root as unknown as IDynamicTableRepository, policy);
  return { svc, root, txRepo };
}

describe('DynamicTableService.getRowDataInTx', () => {
  it('lê pelo repo da tx do chamador, nunca pelo repo raiz', async () => {
    const { svc, root, txRepo } = build({ canView: true });
    await expect(svc.getRowDataInTx(user, 'row-1', tx)).resolves.toEqual({ nome: 'Ana' });
    expect(root.withTransaction).toHaveBeenCalledWith(tx);
    expect(txRepo.findDataById).toHaveBeenCalledWith('row-1');
    expect(root.findDataById).not.toHaveBeenCalled();
  });

  it('usuário sem acesso à tabela da linha: Forbidden, e a linha nem é lida', async () => {
    const { svc, root, txRepo } = build({ canView: false });
    await expect(svc.getRowDataInTx(user, 'row-1', tx)).rejects.toBeInstanceOf(ForbiddenError);
    expect(txRepo.findDataById).not.toHaveBeenCalled();
    expect(root.findDataById).not.toHaveBeenCalled();
  });

  it('linha cuja tabela não existe: NotFound', async () => {
    const { svc, txRepo } = build({ canView: true, table: null });
    await expect(svc.getRowDataInTx(user, 'row-1', tx)).rejects.toBeInstanceOf(NotFoundError);
    expect(txRepo.findDataById).not.toHaveBeenCalled();
  });
});
