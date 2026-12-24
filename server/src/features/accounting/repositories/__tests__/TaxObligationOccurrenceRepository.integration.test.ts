/** BE-INCR-CICLO-FISCAL PR-0 (BRIEF item 5) — contrato do repositório contra SQLite real: chave única, CAS, PJ e transação. */
import prisma from '@/lib/prisma';
import { TaxObligationOccurrenceRepository } from '@/features/accounting/repositories/TaxObligationOccurrenceRepository';
import type { ExpectedOccurrence } from '@/features/accounting/models/complianceCycle';
import { pushTestSchema, resetDb } from '@test/helpers/db';
import { seedUser } from '@test/helpers/seed';

const repo = new TaxObligationOccurrenceRepository();
const DAS: ExpectedOccurrence = { obligation: 'DAS', period: '2026-11', dueDate: '2026-12-21', dueRule: 'DIA_20_ADIA', dueSource: 'Res. CGSN 140/2018 art. 40', dueRuleParameterId: 'prz-das-mensal' };

describe('TaxObligationOccurrenceRepository', () => {
  let pj: string;
  let outra: string;

  beforeAll(() => pushTestSchema());
  beforeEach(async () => {
    await resetDb();
    pj = (await seedUser({ username: 'pj-ciclo' })).id;
    outra = (await seedUser({ username: 'pj-outra' })).id;
  });
  afterAll(() => prisma.$disconnect());

  it('cria em EXPECTED, versão 0, com a pergunta pendente no aviso, e lista o ano por vencimento', async () => {
    await repo.create(pj, 2026, { ...DAS, obligation: 'REINF', dueDate: '2026-12-15', pendingQuestion: 'Houve retenção?' });
    const das = await repo.create(pj, 2026, DAS);
    await repo.create(pj, 2027, { ...DAS, period: '2027-01', dueDate: '2027-02-22' });
    expect(das).toMatchObject({ userId: pj, state: 'EXPECTED', version: 0, notice: null, dueRuleParameterId: 'prz-das-mensal' });
    expect((await repo.findByYear(pj, 2026)).map((o) => [o.obligation, o.notice])).toEqual([['REINF', 'Houve retenção?'], ['DAS', null]]);
  });

  it('uma linha por PJ × obrigação × período: a segunda é P2002; outra PJ tem a dela', async () => {
    await repo.create(pj, 2026, DAS);
    await expect(repo.create(pj, 2026, DAS)).rejects.toMatchObject({ code: 'P2002' });
    await expect(repo.create(outra, 2026, DAS)).resolves.toMatchObject({ userId: outra });
  });

  it('duas transições concorrentes do mesmo estado: uma vence, a outra recebe 409 TAX_OBLIGATION_TRANSITION_CONFLICT', async () => {
    const { id } = await repo.create(pj, 2026, DAS);
    const rs = await Promise.allSettled([
      repo.transition(pj, id, { from: 'EXPECTED', to: 'PREVIEW_CALCULATED', version: 0 }, { previewSha256: 'a' }),
      repo.transition(pj, id, { from: 'EXPECTED', to: 'AWAITING_PREREQUISITE', version: 0 }, { previewSha256: 'b' }),
    ]);
    const venceu = rs.filter((r) => r.status === 'fulfilled');
    const perdeu = rs.filter((r): r is PromiseRejectedResult => r.status === 'rejected');
    expect([venceu.length, perdeu.length]).toEqual([1, 1]);
    expect(perdeu[0].reason).toMatchObject({ statusCode: 409, errorCode: 'TAX_OBLIGATION_TRANSITION_CONFLICT' });
    const gravada = await repo.findById(pj, id);
    expect(gravada?.version).toBe(1);
    expect([gravada?.state, gravada?.previewSha256]).toEqual(gravada?.state === 'PREVIEW_CALCULATED' ? ['PREVIEW_CALCULATED', 'a'] : ['AWAITING_PREREQUISITE', 'b']);
  });

  it('versão velha perde mesmo quando o estado voltou a ser o lido', async () => {
    const { id } = await repo.create(pj, 2026, DAS);
    await repo.transition(pj, id, { from: 'EXPECTED', to: 'PREVIEW_CALCULATED', version: 0 });
    await repo.transition(pj, id, { from: 'PREVIEW_CALCULATED', to: 'AWAITING_PREREQUISITE', version: 1 });
    await repo.transition(pj, id, { from: 'AWAITING_PREREQUISITE', to: 'PREVIEW_CALCULATED', version: 2 });
    await expect(repo.transition(pj, id, { from: 'PREVIEW_CALCULATED', to: 'CONFIRMED', version: 1 })).rejects.toMatchObject({ errorCode: 'TAX_OBLIGATION_TRANSITION_CONFLICT' });
  });

  it('transição fora da tabela é recusada antes do banco; a dispensa grava o motivo', async () => {
    const { id } = await repo.create(pj, 2026, DAS);
    await expect(repo.transition(pj, id, { from: 'EXPECTED', to: 'COMPLETED', version: 0 })).rejects.toMatchObject({ errorCode: 'TAX_OBLIGATION_INVALID_TRANSITION' });
    await expect(repo.transition(pj, id, { from: 'EXPECTED', to: 'WAIVED', version: 0 })).rejects.toMatchObject({ statusCode: 400 });
    expect((await repo.findById(pj, id))?.version).toBe(0);
    await expect(repo.transition(pj, id, { from: 'EXPECTED', to: 'WAIVED', version: 0, reason: 'sem fato' })).resolves.toMatchObject({ state: 'WAIVED', notice: 'sem fato' });
  });

  it('a PJ não lê nem move a ocorrência de outra; a apagada não aparece nem se move', async () => {
    const { id } = await repo.create(pj, 2026, DAS);
    expect(await repo.findById(outra, id)).toBeNull();
    await expect(repo.transition(outra, id, { from: 'EXPECTED', to: 'PREVIEW_CALCULATED', version: 0 })).rejects.toMatchObject({ errorCode: 'TAX_OBLIGATION_TRANSITION_CONFLICT' });
    await prisma.taxObligationOccurrence.update({ where: { id }, data: { deletedAt: new Date() } });
    expect([await repo.findById(pj, id), await repo.findByYear(pj, 2026)]).toEqual([null, []]);
    await expect(repo.transition(pj, id, { from: 'EXPECTED', to: 'PREVIEW_CALCULATED', version: 0 })).rejects.toMatchObject({ errorCode: 'TAX_OBLIGATION_TRANSITION_CONFLICT' });
  });

  it('a transação chega às escritas: o rollback desfaz a criação e a transição', async () => {
    const { id } = await repo.create(pj, 2026, DAS);
    await expect(prisma.$transaction(async (tx) => {
      await repo.create(pj, 2026, { ...DAS, period: '2026-12' }, tx);
      await repo.transition(pj, id, { from: 'EXPECTED', to: 'PREVIEW_CALCULATED', version: 0 }, {}, tx);
      throw new Error('desfaz');
    })).rejects.toThrow('desfaz');
    expect((await repo.findByYear(pj, 2026)).map((o) => [o.period, o.state, o.version])).toEqual([['2026-11', 'EXPECTED', 0]]);
  });

  it('PR-1: refresh, reschedule, retire e revive sobem a versão, perdem para a leitura velha e não mudam o estado (revive recomeça)', async () => {
    const lida = await repo.create(pj, 2026, DAS);
    await repo.refresh(pj, lida, { previewSha256: 'a', prerequisites: [{ code: 'PENDING_SALES', detail: '2' }] });
    await expect(repo.refresh(pj, lida, { previewSha256: 'velha' })).rejects.toMatchObject({ errorCode: 'TAX_OBLIGATION_TRANSITION_CONFLICT' });
    await repo.reschedule(pj, { ...lida, version: 1 }, { ...DAS, dueDate: '2026-12-22' }, 'mudou');
    expect(await repo.findById(pj, lida.id)).toMatchObject({ state: 'EXPECTED', version: 2, dueDate: '2026-12-22', notice: 'mudou', previewSha256: 'a' });

    await expect(repo.retire(outra, { ...lida, version: 2 })).rejects.toMatchObject({ errorCode: 'TAX_OBLIGATION_TRANSITION_CONFLICT' });
    await repo.retire(pj, { ...lida, version: 2 });
    expect(await repo.findByYear(pj, 2026)).toEqual([]);
    const [apagada] = await repo.findDeletedByYear(pj, 2026);
    expect(apagada.id).toBe(lida.id);
    await repo.revive(pj, apagada, DAS);
    expect(await repo.findById(pj, lida.id)).toMatchObject({ state: 'EXPECTED', dueDate: '2026-12-21', previewSha256: null, prerequisites: null, notice: null, deletedAt: null });
    expect(await repo.findDeletedByYear(pj, 2026)).toEqual([]);
  });

  it('PR-1: filtra por estado e até a data; as PJs com ocorrência aberta não incluem a que só tem concluída ou apagada', async () => {
    const { id } = await repo.create(pj, 2026, DAS);
    await repo.create(pj, 2026, { ...DAS, obligation: 'REINF', dueDate: '2026-12-15' });
    const daOutra = await repo.create(outra, 2026, DAS);
    await repo.transition(pj, id, { from: 'EXPECTED', to: 'PREVIEW_CALCULATED', version: 0 });
    expect((await repo.findByYear(pj, 2026, { state: 'PREVIEW_CALCULATED' })).map((o) => o.obligation)).toEqual(['DAS']);
    expect((await repo.findByYear(pj, 2026, { until: '2026-12-15' })).map((o) => o.obligation)).toEqual(['REINF']);
    expect((await repo.findOwnerIdsWithOpen(2026)).sort()).toEqual([pj, outra].sort());
    await repo.create(pj, 2024, { ...DAS, period: '2024-11' });
    expect([...(await repo.findTrackedYears(2023, 2026))].sort()).toEqual([[outra, [2026]], [pj, [2024, 2026]]].sort());
    expect([...(await repo.findTrackedYears(2025, 2026, pj))]).toEqual([[pj, [2026]]]);
    await repo.retire(outra, daOutra);
    expect([...(await repo.findTrackedYears(2023, 2026)).keys()]).toEqual([pj]);
    expect([await repo.findOwnerIdsWithOpen(2026), await repo.findOwnerIdsWithOpen(2025)]).toEqual([[pj], []]);
  });
});
