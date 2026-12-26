/**
 * Desfazer a cota de depreciação pelo bem (lacuna f16e; dono, 25/12/2026: "Desfazer pelo bem"). App Express e SQLite
 * reais. O diário recusa o estorno da cota, porque só o bem corrige razão e acumulado juntos.
 */
import request from 'supertest';
import prisma from '@/lib/prisma';
import { makeApp, pushTestSchema, authHeader, seedUnit } from '@test/helpers';
import { FixedAssetRepository } from '@/features/accounting/repositories/FixedAssetRepository';

const app = makeApp();
const UNIT = 'unit-desfazer-cota';
const SOURCE = 'fixed_asset.depreciation';
let dono: { id: string; username: string };
let outro: { id: string; username: string };
let classId: string;

const criarUsuario = (username: string) =>
  prisma.user.create({ data: { name: username, username, email: `${username}@test.local`, password: 'x', role: 'USER' } });
const criarConta = async (code: string, nature: string) =>
  (await prisma.account.create({ data: { userId: dono.id, unitId: UNIT, code, name: `Conta ${code}`, nature, acceptsEntries: true } })).id;
const post = (rota: string, corpo: object, quem = dono) => request(app).post(`/api/accounting${rota}`).set(authHeader(quem)).send({ unitId: UNIT, ...corpo });

/**
 * Bem ativo a 100% ao ano: custo de R$ 1.200,00 e cota de R$ 100,00 por mês, desde 01/2026. `esgotaEmJaneiro`: ativo
 * desde 02/2025 com 11 cotas de saldo inicial, então a de 01/2026 é a última.
 */
async function bemAtivo(code: string, esgotaEmJaneiro = false): Promise<string> {
  const desde = esgotaEmJaneiro ? '2025-02-01' : '2026-01-01';
  const novo = await post('/fixed-assets', { classId, code, description: 'Cadeira', costCents: 120_000, residualValueCents: 0, acquiredAt: desde, annualRateBp: 10_000 });
  expect(novo.status).toBe(201);
  const assetId = novo.body.data.id as string;
  const ativacao = { assetId, activatedAt: desde, version: 1, ...(esgotaEmJaneiro ? { openingAccumulatedCents: 110_000 } : {}) };
  expect((await post(`/fixed-assets/${assetId}/activate`, ativacao)).status).toBe(200);
  return assetId;
}
const rodar = async (...meses: string[]) => {
  for (const yearMonth of meses) expect((await post('/fixed-assets/depreciation/run', { yearMonth })).body.data.failed).toEqual([]);
};
const desfazer = (assetId: string, yearMonth: string, extra: object = {}, quem = dono) =>
  post(`/fixed-assets/${assetId}/depreciation/undo`, { assetId, yearMonth, reversalPostingDate: '2026-03-31', reason: 'Bem cadastrado com a taxa errada', ...extra }, quem);
const bem = (id: string) => prisma.fixedAsset.findUniqueOrThrow({ where: { id } });
const cotas = (id: string) =>
  prisma.journalEntry.findMany({ where: { userId: dono.id, unitId: UNIT, sourceType: SOURCE, sourceId: { startsWith: `${id}:` } }, orderBy: [{ date: 'asc' }, { createdAt: 'asc' }] });
/** Saldo da depreciação acumulada do bem no razão inteiro: cota menos estorno, inclusive os lançados pelo diário. */
async function acumuladoNoRazao(id: string): Promise<bigint> {
  const ids = (await cotas(id)).map((c) => c.id);
  const { _sum } = await prisma.posting.aggregate({
    where: { account: { code: '1.2.9.1' }, entry: { OR: [{ id: { in: ids } }, { sourceType: 'reversal', sourceId: { in: ids } }] } },
    _sum: { creditCents: true, debitCents: true },
  });
  return (_sum.creditCents ?? 0n) - (_sum.debitCents ?? 0n);
}

describe('desfazer a cota de depreciação pelo bem', () => {
  beforeAll(async () => {
    pushTestSchema();
    dono = await criarUsuario('desfazer-cota-a');
    outro = await criarUsuario('desfazer-cota-b');
    await seedUnit({ userId: dono.id, id: UNIT });
    await seedUnit({ userId: outro.id, id: 'unit-do-outro' });
    for (const month of [1, 2, 3]) {
      await prisma.accountingPeriod.create({ data: { userId: dono.id, unitId: UNIT, year: 2026, month, status: 'OPEN', openedAt: new Date(), openedById: dono.id } });
    }
    const costAccountId = await criarConta('1.2.1', 'Asset');
    const accumulatedDepreciationAccountId = await criarConta('1.2.9.1', 'Asset');
    const depreciationExpenseAccountId = await criarConta('4.1', 'Expense');
    const disposalLossAccountId = await criarConta('4.9', 'Expense');
    const disposalGainAccountId = await criarConta('3.9', 'Revenue');
    const settings = await request(app).put('/api/accounting/settings').set(authHeader(dono)).send({ unitId: UNIT, depreciationExpenseAccountId, disposalLossAccountId, disposalGainAccountId });
    expect(settings.status).toBe(200);
    const classe = await post('/fixed-asset-classes', { code: 'MOV', name: 'Móveis', depreciable: true, costAccountId, accumulatedDepreciationAccountId });
    classId = classe.body.data.id;
  }, 60000);

  afterAll(async () => {
    await prisma.$disconnect();
  });

  // Cada caso deixa a unidade sem bem depreciável, para a rodada mensal do caso seguinte só ver o próprio bem.
  afterEach(async () => {
    jest.restoreAllMocks();
    await prisma.fixedAsset.updateMany({ where: { unitId: UNIT }, data: { deletedAt: new Date() } });
  });

  it('o diário recusa o estorno da cota (409), aponta o caminho pelo bem e não muda nada', async () => {
    const id = await bemAtivo('D-1');
    await rodar('2026-01');
    const [cota] = await cotas(id);

    const res = await post('/reverse', { lancamentoId: cota.id, reversalPostingDate: '2026-02-10', reason: 'x' });

    expect(res.status).toBe(409);
    expect(JSON.stringify(res.body)).toMatch(/Imobilizado.*[Dd]esfaz/);
    expect((await cotas(id))[0].status).toBe('Posted');
    expect((await bem(id)).accumulatedDepreciationCents).toBe(10_000n);
  });

  it('desfaz a última cota: razão e acumulado caem juntos, com registro, e o mês pode ser lançado de novo', async () => {
    const id = await bemAtivo('D-2');
    await rodar('2026-01', '2026-02');

    const res = await desfazer(id, '2026-02');

    expect(res.status).toBe(200);
    expect(res.body.data.accumulatedDepreciationCents).toBe(10_000);
    expect((await bem(id)).accumulatedDepreciationCents).toBe(10_000n);
    expect(await acumuladoNoRazao(id)).toBe(10_000n);
    const [, fev] = await cotas(id);
    expect(fev.status).toBe('Reversed');
    const estorno = await prisma.journalEntry.findUniqueOrThrow({ where: { id: fev.reversedById! } });
    expect(estorno.date.toISOString().slice(0, 10)).toBe('2026-03-31');
    expect(estorno.description).toContain('Bem cadastrado com a taxa errada');
    const evento = await prisma.auditEvent.findFirstOrThrow({ where: { eventType: 'depreciation.undone', targetId: id } });
    expect(evento.actorUserId).toBe(dono.id);

    // Reconciliar não devolve a cota desfeita.
    await post('/fixed-assets/reconcile', {});
    expect((await bem(id)).accumulatedDepreciationCents).toBe(10_000n);

    const denovo = await post('/fixed-assets/depreciation/run', { yearMonth: '2026-02' });
    expect(denovo.body.data).toMatchObject({ posted: 1, skipped: 0 });
    expect((await bem(id)).accumulatedDepreciationCents).toBe(20_000n);
    expect(await acumuladoNoRazao(id)).toBe(20_000n);
    // E a cota relançada também se desfaz.
    expect((await desfazer(id, '2026-02')).status).toBe(200);
    expect(await acumuladoNoRazao(id)).toBe(10_000n);
    expect((await bem(id)).accumulatedDepreciationCents).toBe(10_000n);
  });

  it('o estorno da cota também não se estorna pelo diário (409): devolveria o valor sem o bem saber', async () => {
    const id = await bemAtivo('D-3');
    await rodar('2026-01');
    expect((await desfazer(id, '2026-01')).status).toBe(200);
    const [cota] = await cotas(id);

    const res = await post('/reverse', { lancamentoId: cota.reversedById, reversalPostingDate: '2026-03-31', reason: 'x' });

    expect(res.status).toBe(409);
    expect(await acumuladoNoRazao(id)).toBe(0n);
  });

  it('só a última cota: desfazer janeiro com fevereiro lançado é 409 e diz qual é a última', async () => {
    const id = await bemAtivo('D-4');
    await rodar('2026-01', '2026-02');

    const res = await desfazer(id, '2026-01');

    expect(res.status).toBe(409);
    expect(JSON.stringify(res.body)).toContain('02/2026');
    expect((await bem(id)).accumulatedDepreciationCents).toBe(20_000n);
    expect(await acumuladoNoRazao(id)).toBe(20_000n);
  });

  it('dois pedidos ao mesmo tempo desfazem uma vez: 1 estorno, 1 registro, acumulado certo', async () => {
    const id = await bemAtivo('D-15');
    await rodar('2026-01', '2026-02');

    const status = (await Promise.all([desfazer(id, '2026-02'), desfazer(id, '2026-02')])).map((r) => r.status);

    expect(status).toContain(200);
    expect(status.every((s) => s === 200 || s === 409)).toBe(true);
    const fev = (await cotas(id))[1];
    expect(await prisma.journalEntry.count({ where: { sourceType: 'reversal', sourceId: fev.id } })).toBe(1);
    expect(await prisma.auditEvent.count({ where: { eventType: 'depreciation.undone', targetId: id } })).toBe(1);
    expect((await bem(id)).accumulatedDepreciationCents).toBe(10_000n);
    expect(await acumuladoNoRazao(id)).toBe(10_000n);
  });

  it('mês sem cota lançada é 409, inclusive ao repetir um desfazer já concluído', async () => {
    const id = await bemAtivo('D-5');
    expect((await desfazer(id, '2026-01')).status).toBe(409);
    await rodar('2026-01');
    expect((await desfazer(id, '2026-01')).status).toBe(200);
    expect((await desfazer(id, '2026-01')).status).toBe(409);
    expect(await acumuladoNoRazao(id)).toBe(0n);
    expect((await bem(id)).accumulatedDepreciationCents).toBe(0n);
  });

  it('bem baixado não desfaz (409): a baixa já usou o acumulado', async () => {
    const id = await bemAtivo('D-6');
    const { version } = await bem(id);
    const baixa = await post(`/fixed-assets/${id}/dispose`, { assetId: id, disposedAt: '2026-01-20', proceedsCents: 0, version });
    expect(baixa.status).toBe(200);

    const res = await desfazer(id, '2026-01');

    expect(res.status).toBe(409);
    expect(await acumuladoNoRazao(id)).toBe(10_000n);
  });

  it('bem totalmente depreciado volta a ACTIVE ao desfazer a cota que o esgotou, e o mês roda de novo', async () => {
    const id = await bemAtivo('D-7', true);
    await rodar('2026-01');
    expect((await bem(id)).status).toBe('FULLY_DEPRECIATED');

    expect((await desfazer(id, '2026-01')).status).toBe(200);
    expect(await bem(id)).toMatchObject({ status: 'ACTIVE', accumulatedDepreciationCents: 110_000n });

    await rodar('2026-01');
    expect(await bem(id)).toMatchObject({ status: 'FULLY_DEPRECIATED', accumulatedDepreciationCents: 120_000n });
  });

  describe('mês sem cota antes de um mês já lançado', () => {
    /** Janeiro e março no razão; fevereiro foi desfeito e não voltou. */
    async function comFevereiroSemCota(code: string): Promise<string> {
      const id = await bemAtivo(code);
      await rodar('2026-01', '2026-02');
      expect((await desfazer(id, '2026-02')).status).toBe(200);
      await rodar('2026-03');
      expect((await bem(id)).accumulatedDepreciationCents).toBe(20_000n);
      return id;
    }

    it('rodar março de novo não soma ao bem a cota de fevereiro, que não está no razão', async () => {
      const id = await comFevereiroSemCota('D-17');

      const denovo = await post('/fixed-assets/depreciation/run', { yearMonth: '2026-03' });

      expect(denovo.body.data).toMatchObject({ posted: 0, skipped: 1 });
      expect((await bem(id)).accumulatedDepreciationCents).toBe(20_000n);
      expect(await acumuladoNoRazao(id)).toBe(20_000n);
      // Rodar fevereiro é o que traz a cota de volta, com lançamento.
      await rodar('2026-02');
      expect((await bem(id)).accumulatedDepreciationCents).toBe(30_000n);
      expect(await acumuladoNoRazao(id)).toBe(30_000n);
    });

    it('baixar o bem em março tira do razão só o que está nele', async () => {
      const id = await comFevereiroSemCota('D-18');

      const { version } = await bem(id);
      const baixa = await post(`/fixed-assets/${id}/dispose`, { assetId: id, disposedAt: '2026-03-20', proceedsCents: 0, version });

      expect(baixa.status).toBe(200);
      const saida = await prisma.posting.findFirstOrThrow({ where: { account: { code: '1.2.9.1' }, entry: { sourceType: 'fixed_asset.disposal', sourceId: id } } });
      expect(saida.debitCents).toBe(20_000n);
    });
  });

  describe('queda entre o estorno no razão e a correção do bem', () => {
    async function comQueda(id: string, yearMonth: string) {
      const queda = jest.spyOn(FixedAssetRepository.prototype, 'addAccumulated').mockRejectedValueOnce(new Error('queda simulada'));
      expect((await desfazer(id, yearMonth)).status).toBe(500);
      queda.mockRestore();
      expect((await cotas(id)).at(-1)!.status).toBe('Reversed');
    }

    it('repetir o desfazer completa o bem, sem segundo estorno', async () => {
      const id = await bemAtivo('D-8');
      await rodar('2026-01');
      await comQueda(id, '2026-01');
      expect((await bem(id)).accumulatedDepreciationCents).toBe(10_000n);

      expect((await desfazer(id, '2026-01')).status).toBe(200);

      expect((await bem(id)).accumulatedDepreciationCents).toBe(0n);
      expect(await acumuladoNoRazao(id)).toBe(0n);
      const [cota] = await cotas(id);
      expect(await prisma.journalEntry.count({ where: { sourceType: 'reversal', sourceId: cota.id } })).toBe(1);
    });

    it('rodar o mês completa o desfazer pendente e lança a cota de novo, uma vez só', async () => {
      const id = await bemAtivo('D-9');
      await rodar('2026-01');
      await comQueda(id, '2026-01');

      const denovo = await post('/fixed-assets/depreciation/run', { yearMonth: '2026-01' });

      expect(denovo.body.data).toMatchObject({ posted: 1, skipped: 0 });
      expect((await bem(id)).accumulatedDepreciationCents).toBe(10_000n);
      expect(await acumuladoNoRazao(id)).toBe(10_000n);
    });

    it('baixar o bem em outro mês usa o acumulado do razão, sem a cota já estornada', async () => {
      const id = await bemAtivo('D-14');
      await rodar('2026-01');
      await comQueda(id, '2026-01');

      const { version } = await bem(id);
      const baixa = await post(`/fixed-assets/${id}/dispose`, { assetId: id, disposedAt: '2026-02-20', proceedsCents: 0, version });

      expect(baixa.status).toBe(200);
      const saida = await prisma.posting.findFirstOrThrow({ where: { account: { code: '1.2.9.1' }, entry: { sourceType: 'fixed_asset.disposal', sourceId: id } } });
      expect(saida.debitCents).toBe(10_000n); // só a cota de fevereiro
      expect(await acumuladoNoRazao(id)).toBe(10_000n);
    });

    it('reconciliar devolve o bem esgotado a ACTIVE com o acumulado do razão', async () => {
      const id = await bemAtivo('D-10', true);
      await rodar('2026-01');
      await comQueda(id, '2026-01');

      expect((await post('/fixed-assets/reconcile', {})).status).toBe(200);

      expect(await bem(id)).toMatchObject({ status: 'ACTIVE', accumulatedDepreciationCents: 110_000n });
    });
  });

  it('data do estorno em mês sem período aberto é recusada e nada muda; data antes da cota é 400', async () => {
    const id = await bemAtivo('D-11');
    await rodar('2026-01');

    const fechado = await desfazer(id, '2026-01', { reversalPostingDate: '2026-04-10' });
    expect(fechado.status).toBeGreaterThanOrEqual(400);
    expect(fechado.status).toBeLessThan(500);
    const antes = await desfazer(id, '2026-01', { reversalPostingDate: '2026-01-15' });
    expect(antes.status).toBe(400);
    expect(JSON.stringify(antes.body)).toContain('31/01/2026');

    expect((await bem(id)).accumulatedDepreciationCents).toBe(10_000n);
    expect(await acumuladoNoRazao(id)).toBe(10_000n);
  });

  it('num período fechado e reaberto, o histórico leva o motivo da pessoa, não o texto do lançamento automático', async () => {
    const id = await bemAtivo('D-13');
    await rodar('2026-01');
    const marco = { userId: dono.id, unitId: UNIT, year: 2026, month: 3 };
    await prisma.accountingPeriod.updateMany({ where: marco, data: { closedAt: new Date() } });
    expect((await desfazer(id, '2026-01')).status).toBe(200);
    await prisma.accountingPeriod.updateMany({ where: marco, data: { closedAt: null } });
    const [cota] = await cotas(id);
    const estorno = await prisma.journalEntry.findUniqueOrThrow({ where: { id: cota.reversedById! } });
    expect(estorno.description).toContain('registro extemporâneo; ocorrência em 31/03/2026; razão: Bem cadastrado com a taxa errada');
  });

  it('acesso e corpo: sem login 401, bem de outro escopo 404, sem motivo 400, id divergente 400', async () => {
    const id = await bemAtivo('D-12');
    await rodar('2026-01');
    expect((await request(app).post(`/api/accounting/fixed-assets/${id}/depreciation/undo`).send({})).status).toBe(401);
    expect((await desfazer(id, '2026-01', { unitId: 'unit-do-outro' }, outro)).status).toBe(404);
    expect((await desfazer(id, '2026-01', { reason: '  ' })).status).toBe(400);
    expect((await desfazer(id, '2026-01', { assetId: 'outro-bem' })).status).toBe(400);
    expect(await acumuladoNoRazao(id)).toBe(10_000n);
  });
});
