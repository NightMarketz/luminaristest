import type { Prisma } from 'generated/prisma';
import type { AccountingScope } from '../../../../../platform/public/accountingScope.types';
import { LalurParteBAccountLookup } from '../LalurParteBAccountLookup';

const scope = { ownerUserId: 'u1', unitId: 'unit-1', actorUserId: 'u1' } as unknown as AccountingScope;
const TX = { tx: true } as unknown as Prisma.TransactionClient;
const linha = (deletedAt: Date | null) => ({ id: 'pb-1', codCtaB: '1.01', descricao: 'Depreciação acelerada', deletedAt });

describe('LalurParteBAccountLookup (porta TaxBookAccountLookup do BR = conta da Parte B do e-Lalur)', () => {
  it('conta viva ⇒ { id, label "<codCtaB> — <descricao>", deleted: false }', async () => {
    const repo = { findParteBById: jest.fn(async () => linha(null)) };
    await expect(new LalurParteBAccountLookup(repo as never).findById(scope, 'pb-1')).resolves.toEqual({
      id: 'pb-1', label: '1.01 — Depreciação acelerada', deleted: false,
    });
  });

  it('conta arquivada ⇒ deleted: true, com o rótulo', async () => {
    const repo = { findParteBById: jest.fn(async () => linha(new Date())) };
    await expect(new LalurParteBAccountLookup(repo as never).findById(scope, 'pb-1')).resolves.toEqual({
      id: 'pb-1', label: '1.01 — Depreciação acelerada', deleted: true,
    });
  });

  it('inexistente no escopo ⇒ null', async () => {
    const repo = { findParteBById: jest.fn(async () => null) };
    await expect(new LalurParteBAccountLookup(repo as never).findById(scope, 'x')).resolves.toBeNull();
  });

  it('repassa escopo, id e o tx recebido ao repositório', async () => {
    const repo = { findParteBById: jest.fn(async () => null) };
    const lookup = new LalurParteBAccountLookup(repo as never);
    await lookup.findById(scope, 'pb-1', TX);
    expect(repo.findParteBById).toHaveBeenCalledWith(scope, 'pb-1', TX);
    await lookup.findById(scope, 'pb-1');
    expect(repo.findParteBById).toHaveBeenLastCalledWith(scope, 'pb-1', undefined);
  });
});
