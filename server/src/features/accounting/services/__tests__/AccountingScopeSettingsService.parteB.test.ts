/**
 * BE-INCR-PAIS-NA-BORDA-F1 A′2 (R3.2–R3.4, F-PBF1-4 a): a validação de `depreciationParteBAccountId` no
 * `AccountingScopeSettingsService` pergunta pela porta `TaxBookAccountLookup` (o centro não sabe que o livro é o e-Lalur);
 * o adaptador BR real fica sobre o repositório falso, então o `tx` é provado de ponta a ponta.
 * Caracteriza o que não pode mudar: a mensagem do 400, o `tx` repassado à consulta e nada gravado na recusa.
 */
import type { Prisma } from 'generated/prisma';
import { ValidationError } from '../../../../lib/errors';
import { LalurParteBAccountLookup } from '../../paises/br/adapters/LalurParteBAccountLookup';
import { AccountingPolicy } from '../../policies/AccountingPolicy';
import { resolveAccountingScopeInternal } from '../../../platform/public/resolveAccountingScopeInternal';
import type { IAccountantAssignmentRepository } from '../../repositories/IAccountantAssignmentRepository';
import type { IAccountingPolicyVersionRepository } from '../../repositories/IAccountingPolicyVersionRepository';
import type { IAccountRepository } from '../../repositories/IAccountRepository';
import type { IBankSettlementRepository } from '../../repositories/IBankSettlementRepository';
import type { ILalurRepository } from '../../paises/br/repositories/ILalurRepository';
import { AccountingScopeSettingsService } from '../AccountingScopeSettingsService';

const owner = resolveAccountingScopeInternal({ userId: 'dono' }, 'unit-1');
const TX = { tx: true } as unknown as Prisma.TransactionClient;

function build(parteB: { id: string; codCtaB: string; descricao: string; deletedAt: Date | null } | null) {
  const findParteBById = jest.fn(async () => parteB);
  const lalur = { findParteBById } as unknown as ILalurRepository;
  const repo = {
    upsertSettings: jest.fn(async () => ({ depreciationParteBAccountId: parteB?.id ?? null, updatedAt: new Date() })),
    getSettings: jest.fn(async () => null),
  } as unknown as IBankSettlementRepository & { upsertSettings: jest.Mock };
  const accounts = { findById: jest.fn(async () => null) } as unknown as IAccountRepository;
  const assign = { findActive: jest.fn(async () => null) } as unknown as IAccountantAssignmentRepository;
  const pv = {
    runTransaction: jest.fn(async (fn: (tx: Prisma.TransactionClient) => Promise<unknown>) => fn(TX)),
    findPending: jest.fn(async () => null),
    nextVersion: jest.fn(async () => 1),
    create: jest.fn(async (data: object) => ({ id: 'pv-new', ...data })),
    setAppliedSnapshot: jest.fn(async (id: string) => ({ id })),
  } as unknown as IAccountingPolicyVersionRepository;
  const svc = new AccountingScopeSettingsService(repo, accounts, new LalurParteBAccountLookup(lalur), new AccountingPolicy(), assign, pv);
  return { svc, repo, findParteBById };
}

describe('depreciationParteBAccountId — conta da Parte B validada na tx do PUT', () => {
  it('inexistente ⇒ ValidationError com a mensagem de sempre, consulta com o tx recebido, nada gravado', async () => {
    const { svc, repo, findParteBById } = build(null);
    await expect(svc.update(owner, { unitId: 'unit-1', depreciationParteBAccountId: 'pb-x' })).rejects.toThrow(
      new ValidationError("Conta da Parte B 'pb-x' não existe neste escopo."),
    );
    expect(findParteBById).toHaveBeenCalledWith(owner, 'pb-x', TX);
    expect(repo.upsertSettings).not.toHaveBeenCalled();
  });

  it('arquivada ⇒ a mesma recusa (trata como inexistente)', async () => {
    const { svc, repo } = build({ id: 'pb-1', codCtaB: '1.01', descricao: 'Depreciação', deletedAt: new Date() });
    await expect(svc.update(owner, { unitId: 'unit-1', depreciationParteBAccountId: 'pb-1' })).rejects.toThrow(
      "Conta da Parte B 'pb-1' não existe neste escopo.",
    );
    expect(repo.upsertSettings).not.toHaveBeenCalled();
  });

  it('viva ⇒ grava, e a consulta também recebe o tx', async () => {
    const { svc, repo, findParteBById } = build({ id: 'pb-1', codCtaB: '1.01', descricao: 'Depreciação', deletedAt: null });
    await svc.update(owner, { unitId: 'unit-1', depreciationParteBAccountId: 'pb-1' });
    expect(findParteBById).toHaveBeenCalledWith(owner, 'pb-1', TX);
    expect(repo.upsertSettings).toHaveBeenCalledWith(owner, { depreciationParteBAccountId: 'pb-1' }, TX);
  });

  it('null limpa o campo sem consultar a conta (a validação só vale para id)', async () => {
    const { svc, repo, findParteBById } = build(null);
    await svc.update(owner, { unitId: 'unit-1', depreciationParteBAccountId: null });
    expect(findParteBById).not.toHaveBeenCalled();
    expect(repo.upsertSettings).toHaveBeenCalledWith(owner, { depreciationParteBAccountId: null }, TX);
  });

  it('a proposta (validate sem tx) consulta sem tx e recusa igual', async () => {
    const { svc, findParteBById } = build(null);
    await expect(svc.validate(owner, { depreciationParteBAccountId: 'pb-x' })).rejects.toThrow(
      "Conta da Parte B 'pb-x' não existe neste escopo.",
    );
    expect(findParteBById).toHaveBeenCalledWith(owner, 'pb-x', undefined);
  });
});
