import type { Prisma } from 'generated/prisma';
import { fotografiaSemente } from '@test/helpers/legalParams';
import { SplitPaymentBr } from '../SplitPaymentBr';

/** BE-INCR-PAIS-NA-BORDA-F5 P3: a porta do split. As mensagens e a ordem das recusas são as que o `BankSettlementService` tinha. */
const scope = { ownerUserId: 'dono', actorUserId: 'ator', unitId: 'u1' } as never;
const tx = { marca: 'tx do chamador' } as unknown as Prisma.TransactionClient;

describe('SplitPaymentBr (IBS-CBS-2027 PR-4, item 19a)', () => {
  const inicio = fotografiaSemente(['OBRIGACAO_REGIME']); // a semente real: apuração a partir de 2027-01-01

  function montar(over: { regime?: string | null; ibsConta?: string | null; conta?: { id: string; deletedAt: Date | null } | null } = {}) {
    const passos: string[] = [];
    const registra = <T,>(nome: string, valor: T) => jest.fn(async (..._a: unknown[]) => { passos.push(nome); return valor; });
    const companyProfileRepo = { findByYear: registra('perfil', over.regime === null ? null : { regime: over.regime ?? 'REAL' }) };
    const fiscalProfileRepo = { findByScope: registra('contas', { ibsRecolherAccountId: over.ibsConta === undefined ? 'c-ibs' : over.ibsConta, cbsRecolherAccountId: 'c-cbs' }) };
    const accountRepo = { findById: jest.fn(async (_s: unknown, id: string, _tx: unknown) => { passos.push(`conta:${id}`); return over.conta === undefined ? { id, deletedAt: null } : over.conta; }) };
    const legalParams = { fotografia: registra('marco', inicio) };
    const porta = new SplitPaymentBr(companyProfileRepo as never, fiscalProfileRepo as never, accountRepo as never, legalParams as never);
    return { porta, passos, companyProfileRepo, fiscalProfileRepo, accountRepo };
  }
  const split = { competencia: '2027-03', ibsCents: 100, cbsCents: 900 };

  it('resolve as duas contas na ordem marco, regime, perfil e contas, com o tx do chamador nas leituras do banco', async () => {
    const m = montar();
    await expect(m.porta.resolverContas(scope, split, tx)).resolves.toEqual({ ibsAccountId: 'c-ibs', cbsAccountId: 'c-cbs' });
    expect(m.passos).toEqual(['marco', 'perfil', 'contas', 'conta:c-ibs', 'conta:c-cbs']);
    expect(m.companyProfileRepo.findByYear.mock.calls[0]).toEqual([scope, 2027, tx]);
    expect(m.companyProfileRepo.findByYear.mock.calls[0][2]).toBe(tx);
    expect(m.fiscalProfileRepo.findByScope.mock.calls[0][1]).toBe(tx);
    for (const c of m.accountRepo.findById.mock.calls) expect(c[2]).toBe(tx);
  });

  it('competência antes do início da apuração ⇒ 400 IBS_CBS_ANTES_DE_2027, sem ler o banco', async () => {
    const m = montar();
    await expect(m.porta.resolverContas(scope, { ...split, competencia: '2026-12' }, tx)).rejects.toMatchObject({ statusCode: 400, errorCode: 'IBS_CBS_ANTES_DE_2027' });
    expect(m.passos).toEqual(['marco']);
  });

  it.each(['SIMPLES', 'MEI'])('empresa %s ⇒ 400 IBS_CBS_SIMPLES_MEI', async (regime) => {
    await expect(montar({ regime }).porta.resolverContas(scope, split, tx)).rejects.toMatchObject({ statusCode: 400, errorCode: 'IBS_CBS_SIMPLES_MEI' });
  });

  it('sem perfil fiscal do ano ⇒ 400 que diz o ano', async () => {
    await expect(montar({ regime: null }).porta.resolverContas(scope, split, tx)).rejects.toMatchObject({ statusCode: 400, message: expect.stringContaining('de 2027 ausente') });
  });

  it('tributo com zero não exige conta; com valor e conta ausente ou apagada ⇒ 400 split_account_not_configured', async () => {
    const zero = montar({ ibsConta: null });
    await expect(zero.porta.resolverContas(scope, { ...split, ibsCents: 0 }, tx)).resolves.toEqual({ ibsAccountId: null, cbsAccountId: 'c-cbs' });
    await expect(montar({ ibsConta: null }).porta.resolverContas(scope, split, tx)).rejects.toMatchObject({ statusCode: 400, message: expect.stringMatching(/^split_account_not_configured: conta de IBS/) });
    await expect(montar({ conta: { id: 'c-ibs', deletedAt: new Date() } }).porta.resolverContas(scope, split, tx)).rejects.toMatchObject({ message: expect.stringMatching(/^split_account_not_configured/) });
  });
});
