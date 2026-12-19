import { assertRowUnchangedSinceProposal, proposalBeforeOf, PROPOSTA_REGISTRO_ALTERADO } from '../proposalRowGuard';
import { ConflictError } from '../../../../lib/errors';
import type { UserContext } from '../../../../lib/authUtils';

const user = { id: 'u1', userId: 'u1' } as unknown as UserContext;
const tx = { __fakeTx: true } as never;
const rows = (current: Record<string, unknown> | null) => ({ getRowDataInTx: jest.fn(async () => current) });

describe('proposalBeforeOf', () => {
  it('só TABLE_ROW com before objeto; o resto não tem referência', () => {
    expect(proposalBeforeOf({ kind: 'TABLE_ROW', before: { a: 1 } })).toEqual({ a: 1 });
    expect(proposalBeforeOf(null)).toBeUndefined();
    expect(proposalBeforeOf('x')).toBeUndefined();
    expect(proposalBeforeOf({ kind: 'TABLE_ROW' })).toBeUndefined();
    expect(proposalBeforeOf({ kind: 'MCP_TOOL_CALL', before: { a: 1 } })).toBeUndefined();
    expect(proposalBeforeOf({ kind: 'TABLE_ROW', before: ['a'] })).toBeUndefined();
    expect(proposalBeforeOf({ kind: 'TABLE_ROW', before: null })).toBeUndefined();
  });
});

describe('assertRowUnchangedSinceProposal', () => {
  it('compara por VALOR: array/objeto novo com o mesmo conteúdo não é mudança', async () => {
    await expect(assertRowUnchangedSinceProposal(rows({ tags: ['a', 'b'], dono: { id: 1 } }), user, 'r', { tags: ['a', 'b'], dono: { id: 1 } }, tx)).resolves.toBeUndefined();
  });

  it('conteúdo diferente em array ou objeto é mudança: 409 com código próprio', async () => {
    for (const [now, before] of [[{ tags: ['a', 'c'] }, { tags: ['a', 'b'] }], [{ dono: { id: 2 } }, { dono: { id: 1 } }]] as const) {
      const err = await assertRowUnchangedSinceProposal(rows({ ...now }), user, 'r', { ...before }, tx).catch((e: unknown) => e);
      expect(err).toBeInstanceOf(ConflictError);
      expect((err as ConflictError).errorCode).toBe(PROPOSTA_REGISTRO_ALTERADO);
    }
  });

  it('campo ausente vale null nos dois lados', async () => {
    await expect(assertRowUnchangedSinceProposal(rows({}), user, 'r', { tel: null }, tx)).resolves.toBeUndefined();
    await expect(assertRowUnchangedSinceProposal(rows({ tel: '9' }), user, 'r', { tel: null }, tx)).rejects.toBeInstanceOf(ConflictError);
  });

  it('linha apagada: não lança, o update decide; lê pela tx recebida', async () => {
    const r = rows(null);
    await expect(assertRowUnchangedSinceProposal(r, user, 'r', { a: 1 }, tx)).resolves.toBeUndefined();
    expect(r.getRowDataInTx).toHaveBeenCalledWith(user, 'r', tx);
  });
});
