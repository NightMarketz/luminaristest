/**
 * CANCELLING PR-2 (itens 2.2 a 2.7 e 2.9, lacunas 72d3 e aaf4): o job acha o que uma queda deixou preso, ou a bandeja guardou, e conclui sem rota.
 *
 * SEM MOCK de regra: job, factory, serviços e SQLite reais. A queda é injetada na escrita em que o processo morreria. O tempo passa de verdade
 * para trás: `passar(ms)` envelhece as datas do que está preso, em vez de mover o relógio do job. JCP e distribuição têm o ciclo do job provado
 * em jcpConfirm/profitDistribution.integration.test.ts, onde está a preparação deles.
 */
import prisma from '@/lib/prisma';
import { pushTestSchema, seedUnit } from '@test/helpers';
import { getFactory } from '@/lib/factory';
import { resolveAccountingScopeInternal } from '@/features/platform/public/resolveAccountingScopeInternal';
import type { AccountingScope } from '@/features/platform/public/accountingScope.types';
import { PayableRepository } from '@/features/accounting/repositories/PayableRepository';
import { ReceivableRepository } from '@/features/accounting/repositories/ReceivableRepository';
import { PayableService } from '@/features/accounting/services/PayableService';
import { ReceivableService } from '@/features/accounting/services/ReceivableService';
import { PostingService } from '@/features/accounting/services/PostingService';
import { ReconcilePendingService } from '@/features/accounting/services/ReconcilePendingService';
import { runAccountingSyncReconcile } from '@/jobs/accountingSyncReconcile.job';
import { FAILED_MAX_ATTEMPTS, redriveDue, runSubledgerRedrive, type SubledgerRedriveDeps } from '@/jobs/subledgerRedrive.job';

jest.setTimeout(30_000);

const MIN = 60_000;
const DIA = 24 * 60 * MIN;
const DATA = '2026-06-15';
const DONOS = ['u-redrive-a', 'u-redrive-b'] as const;
const [A, B] = DONOS;
const unidade = (dono: string) => `unit-${dono}`;
const escopo = (dono: string): AccountingScope => resolveAccountingScopeInternal({ userId: dono }, unidade(dono));
const conta: Record<string, { expense: string; revenue: string }> = {};
const ap = () => getFactory().getPayableService();
const ar = () => getFactory().getReceivableService();
const posting = () => getFactory().getPostingService();
let seq = 0;

const alertas: Record<string, unknown>[] = [];
const ciclo = (deps: Partial<SubledgerRedriveDeps> = {}, maxPerPass = 50) =>
  runSubledgerRedrive({ config: { intervalMs: 5 * MIN, graceMs: 2 * MIN, maxPerPass, alertAgeMs: 60 * MIN }, alert: (p) => void alertas.push(p), log: { event: jest.fn() }, ...deps });
const pendencia = (sourceId: string) => prisma.reconcilePendingItem.findFirstOrThrow({ where: { sourceId } });

/** O tempo passa: tudo o que está preso, ou na bandeja, fica `ms` mais velho. */
async function passar(ms: number): Promise<void> {
  const antes = (d: Date) => new Date(d.getTime() - ms);
  for (const p of await prisma.reconcilePendingItem.findMany()) {
    await prisma.reconcilePendingItem.update({ where: { id: p.id }, data: { firstSeenAt: antes(p.firstSeenAt), lastSeenAt: antes(p.lastSeenAt), alertedAt: p.alertedAt && antes(p.alertedAt) } });
  }
  for (const t of await prisma.payable.findMany()) await prisma.payable.update({ where: { id: t.id }, data: { updatedAt: antes(t.updatedAt) } });
  for (const t of await prisma.receivable.findMany()) await prisma.receivable.update({ where: { id: t.id }, data: { updatedAt: antes(t.updatedAt) } });
  for (const e of await prisma.journalEntry.findMany({ where: { sourceType: 'reversal' } })) await prisma.journalEntry.update({ where: { id: e.id }, data: { createdAt: antes(e.createdAt) } });
}

async function titulo(dono: string, amountCents = 50000): Promise<string> {
  seq += 1;
  return (
    await ap().createPayable(escopo(dono), {
      unitId: unidade(dono), supplierName: `F${seq}`, documentNumber: `NF-${seq}`, description: 'serviço', issueDate: DATA, dueDate: '2026-12-15', amountCents, expenseAccountId: conta[dono].expense,
    })
  ).id;
}
const pagar = (dono: string, id: string, amountCents = 50000) => ap().registerPayment(escopo(dono), id, { unitId: unidade(dono), method: 'Pix', paidAt: DATA, amountCents });
const situacao = async (id: string) => (await prisma.payable.findUniqueOrThrow({ where: { id } })).status;
const razao = () => prisma.journalEntry.findMany({ include: { postings: { orderBy: { id: 'asc' } } }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] });

/** Preso que o re-drive não consegue concluir: em trânsito, sem baixa nenhuma que o explique (lacuna 8abc). */
async function presoSemSaida(dono: string): Promise<string> {
  const id = await titulo(dono);
  await prisma.payable.update({ where: { id }, data: { status: 'PAYING', paidCents: 1000 } });
  return id;
}
const presos = async (n: number) => {
  const ids: string[] = [];
  for (let i = 0; i < n; i++) ids.push(await presoSemSaida(A));
  return ids;
};

/** Preso com o lançamento já feito: a queda foi antes do finalize. */
async function presoComLancamento(dono: string): Promise<string> {
  const id = await titulo(dono);
  jest.spyOn(PayableRepository.prototype, 'finalizeIfPaying').mockRejectedValueOnce(new Error('queda'));
  await expect(pagar(dono, id)).rejects.toThrow('queda');
  return id;
}

describe('CANCELLING PR-2 (b) — job de re-drive do subrazão', () => {
  beforeAll(async () => {
    pushTestSchema();
    for (const dono of DONOS) {
      await prisma.user.create({ data: { id: dono, name: dono, username: dono, email: `${dono}@test.local`, password: 'x', role: 'USER' } });
      await seedUnit({ userId: dono, id: unidade(dono) });
      await prisma.accountingPeriod.create({ data: { userId: dono, unitId: unidade(dono), year: 2026, month: 6, status: 'OPEN', openedAt: new Date(), openedById: dono } });
      const nova = async (code: string, nature: string) => (await prisma.account.create({ data: { userId: dono, unitId: unidade(dono), code, name: `Conta ${code}`, nature, acceptsEntries: true } })).id;
      conta[dono] = { revenue: await nova('3.1', 'Revenue'), expense: await nova('4.1', 'Expense') };
      await nova('1.1.5', 'Asset');
      await nova('1.1.1', 'Asset');
      await nova('2.1.2', 'Liability');
    }
  }, 120000);

  afterEach(async () => {
    jest.restoreAllMocks();
    alertas.length = 0;
    await prisma.accountingPeriod.updateMany({ data: { status: 'OPEN' } });
    // Cada caso parte sem nada preso.
    await prisma.reconcilePendingItem.deleteMany();
    await prisma.payable.updateMany({ where: { status: { in: ['PAYING', 'CANCELLING'] } }, data: { status: 'OPEN', paidCents: 0 } });
    await prisma.receivable.updateMany({ where: { status: 'RECEIVING' }, data: { status: 'OPEN', receivedCents: 0 } });
    await prisma.payablePayment.updateMany({ where: { status: 'ACTIVE' }, data: { status: 'CANCELLED' } });
    await prisma.receivableReceipt.updateMany({ where: { status: 'ACTIVE' }, data: { status: 'CANCELLED' } });
  });
  afterAll(async () => {
    await prisma.$disconnect();
  });

  describe('72d3 — um ciclo conclui o preso, sem HTTP', () => {
    it('AP: queda depois do lançamento ⇒ PAID em um ciclo, sem lançamento novo e sem tocar no que já existia; dentro da carência, nem tenta', async () => {
      const id = await presoComLancamento(A);
      const antes = await razao();
      expect((await ciclo()).scanned).toBe(0);
      expect(await situacao(id)).toBe('PAYING');

      await passar(3 * MIN);
      const depois = await razao();
      expect(await ciclo()).toMatchObject({ scanned: 1, resolved: 1, stillPending: 0, failed: 0, byDriver: { settlement_in_transit: 1 } });
      expect(await situacao(id)).toBe('PAID');
      expect(await razao()).toEqual(depois);
      expect(depois).toHaveLength(antes.length);
      expect(await pendencia(id)).toMatchObject({ sourceType: 'subledger.settlement', resolvedAt: expect.any(Date) });
      expect((await ciclo()).scanned).toBe(0);
    });

    it('AP: queda antes do lançamento ⇒ lança na data gravada na baixa e conclui', async () => {
      const id = await titulo(A);
      jest.spyOn(PostingService.prototype, 'postEntry').mockRejectedValueOnce(new Error('queda'));
      jest.spyOn(PayableService.prototype as unknown as { revertClaim: () => Promise<void> }, 'revertClaim').mockResolvedValueOnce(undefined);
      await expect(pagar(A, id, 20000)).rejects.toThrow('queda');
      const [baixa] = await prisma.payablePayment.findMany({ where: { payableId: id } });
      await passar(3 * MIN);
      expect((await ciclo()).resolved).toBe(1);
      expect(await situacao(id)).toBe('PARTIALLY_PAID');
      const entry = await posting().findEntryBySource(escopo(A), 'ap.payment', baixa.id);
      expect(entry?.date.toISOString().slice(0, 10)).toBe(DATA);
    });

    it.each(['depois', 'antes'] as const)('AR: queda %s do lançamento ⇒ RECEIVED em um ciclo', async (quando) => {
      seq += 1;
      const { id } = await ar().createReceivable(escopo(A), {
        unitId: unidade(A), customerName: `C${seq}`, documentNumber: `FAT-${seq}`, description: 'serviço', issueDate: DATA, dueDate: '2026-12-15', amountCents: 50000, revenueAccountId: conta[A].revenue,
      });
      if (quando === 'depois') jest.spyOn(ReceivableRepository.prototype, 'finalizeIfReceiving').mockRejectedValueOnce(new Error('queda'));
      else {
        jest.spyOn(PostingService.prototype, 'postEntry').mockRejectedValueOnce(new Error('queda'));
        jest.spyOn(ReceivableService.prototype as unknown as { revertClaim: () => Promise<void> }, 'revertClaim').mockResolvedValueOnce(undefined);
      }
      await expect(ar().registerReceipt(escopo(A), id, { unitId: unidade(A), method: 'Pix', receivedAt: DATA, amountCents: 50000 })).rejects.toThrow('queda');
      await passar(3 * MIN);
      expect(await ciclo()).toMatchObject({ resolved: 1, stillPending: 0 });
      expect((await prisma.receivable.findUniqueOrThrow({ where: { id } })).status).toBe('RECEIVED');
      expect(await prisma.journalEntry.count({ where: { sourceType: 'ar.receipt', sourceId: (await prisma.receivableReceipt.findFirstOrThrow({ where: { receivableId: id } })).id } })).toBe(1);
    });

    it.each([
      ['antes do estorno', () => jest.spyOn(PostingService.prototype, 'reverseEntry').mockRejectedValueOnce(new Error('queda'))],
      ['depois do estorno', () => jest.spyOn(PayableRepository.prototype, 'casCompleteCancelling').mockRejectedValueOnce(new Error('queda'))],
    ])('AP em CANCELLING, queda %s ⇒ CANCELLED em um ciclo, com um estorno só e na data pedida', async (_quando, cair) => {
      const id = await titulo(A);
      cair();
      await expect(ap().cancelPayable(escopo(A), id, { unitId: unidade(A), reversalDate: '2026-06-20' })).rejects.toThrow('queda');
      expect(await situacao(id)).toBe('CANCELLING');
      await passar(10 * MIN);
      expect((await ciclo()).resolved).toBe(1);
      expect(await situacao(id)).toBe('CANCELLED');
      const { id: entryId } = await prisma.journalEntry.findFirstOrThrow({ where: { sourceType: 'ap.payable', sourceId: id } });
      const estornos = await prisma.journalEntry.findMany({ where: { sourceType: 'reversal', sourceId: entryId } });
      expect(estornos.map((e) => e.date.toISOString().slice(0, 10))).toEqual(['2026-06-20']);
    });

    it('direção reversa: pagamento estornado no razão e ainda ativo ⇒ um ciclo conclui; o estorno que foi estornado não é candidato', async () => {
      const [id, reposto] = [await titulo(A), await titulo(A)];
      for (const t of [id, reposto]) {
        const baixa = await pagar(A, t);
        jest.spyOn(PayableRepository.prototype, 'cancelPaymentIfActive').mockRejectedValueOnce(new Error('queda'));
        await expect(ap().cancelPayment(escopo(A), t, baixa.id, { unitId: unidade(A), reversalDate: DATA })).rejects.toThrow('queda');
      }
      const baixaReposta = await prisma.payablePayment.findFirstOrThrow({ where: { payableId: reposto } });
      const estorno = await prisma.journalEntry.findFirstOrThrow({ where: { sourceType: 'reversal', sourceId: baixaReposta.entryId! } });
      await posting().reverseEntry(escopo(A), { unitId: unidade(A), lancamentoId: estorno.id, reversalPostingDate: estorno.date.toISOString().slice(0, 10), reason: 'à mão' });
      await passar(3 * MIN);
      expect(await ciclo()).toMatchObject({ scanned: 1, resolved: 1, byDriver: { reverse_direction: 1 } });
      expect([await situacao(id), await situacao(reposto)]).toEqual(['OPEN', 'PAID']);
      expect(await prisma.payablePayment.count({ where: { payableId: id, status: 'ACTIVE' } })).toBe(0);
    });
  });

  describe('rodízio, teto e motivo permanente (2.3)', () => {
    const TETO = 4;
    it('TETO+1 parados na bandeja + 1 novo: o novo é tentado (e resolvido) na mesma passada, sem passar do teto', async () => {
      const parados = await presos(TETO + 1);
      await passar(3 * MIN);
      while ((await prisma.reconcilePendingItem.count()) < parados.length) await ciclo({}, TETO);
      await passar(DIA);
      const novo = await presoComLancamento(A);
      await passar(3 * MIN);
      const antes = new Map((await prisma.reconcilePendingItem.findMany()).map((p) => [p.sourceId, p.attempts]));
      expect(await ciclo({}, TETO)).toMatchObject({ scanned: TETO, resolved: 1, stillPending: TETO - 1 });
      expect(await situacao(novo)).toBe('PAID');
      // O que ficou de fora é o primeiro da passada seguinte.
      const tentados = (await prisma.reconcilePendingItem.findMany({ where: { sourceId: { in: parados } } })).filter((p) => p.attempts > antes.get(p.sourceId)!);
      expect(tentados).toHaveLength(TETO - 1);
      expect((await ciclo({}, TETO)).scanned).toBe(2);
      for (const p of await prisma.reconcilePendingItem.findMany({ where: { sourceId: { in: parados } } })) expect(p.attempts).toBe(antes.get(p.sourceId)! + 1);
    });

    it('1 antigo + TETO+1 novos: o antigo não some do rodízio', async () => {
      const [antigo] = await presos(1);
      await passar(3 * MIN);
      await ciclo({}, TETO);
      const { attempts } = await pendencia(antigo);
      await passar(DIA);
      await presos(TETO + 1);
      await passar(3 * MIN);
      expect((await ciclo({}, TETO)).scanned).toBe(TETO);
      expect((await pendencia(antigo)).attempts).toBe(attempts + 1);
    });

    it('página da busca + 1: 201 presos já registrados não escondem o novo', async () => {
      const { counterpartyId } = await prisma.payable.findUniqueOrThrow({ where: { id: await titulo(A) } });
      const base = { userId: A, unitId: unidade(A), counterpartyId, description: 'x', supplierName: 'V', issueDate: new Date(DATA), dueDate: new Date(DATA), amountCents: 1000, paidCents: 1000, status: 'PAYING', expenseAccountId: conta[A].expense };
      await prisma.payable.createMany({ data: Array.from({ length: 201 }, (_, i) => ({ ...base, id: `vol-${i}`, documentNumber: `VOL-${i}`, updatedAt: new Date(Date.now() - DIA) })) });
      await prisma.reconcilePendingItem.createMany({
        data: Array.from({ length: 201 }, (_, i) => ({ userId: A, unitId: unidade(A), sourceType: 'subledger.settlement', sourceId: `vol-${i}`, reasonCode: 'CANCEL_REDRIVE_FAILED', reasonDetail: 'x' })),
      });
      await prisma.payable.create({ data: { ...base, id: 'vol-novo', documentNumber: 'VOL-NOVO', updatedAt: new Date(Date.now() - 3 * MIN) } });
      expect((await getFactory().getSubledgerRedriveRepository().settlementsInTransit(new Date(Date.now() - 2 * MIN), TETO)).map((x) => x.sourceId)).toEqual(['vol-novo']);
      await prisma.payable.deleteMany({ where: { id: { startsWith: 'vol-' } } });
    });

    it('motivo permanente: um alerta na captura e zero tentativas depois; corrigido o saldo, a conclusão comum fecha a pendência', async () => {
      const id = await titulo(A);
      const baixa = await pagar(A, id);
      jest.spyOn(PayableRepository.prototype, 'cancelPaymentIfActive').mockRejectedValueOnce(new Error('queda'));
      await expect(ap().cancelPayment(escopo(A), id, baixa.id, { unitId: unidade(A), reversalDate: DATA })).rejects.toThrow('queda');
      await prisma.payable.update({ where: { id }, data: { paidCents: 1000 } });
      await passar(3 * MIN);
      expect((await ciclo()).stillPending).toBe(1);
      const capturada = await pendencia(baixa.id);
      expect(capturada).toMatchObject({ reasonCode: 'PAYMENT_REVERSAL_INVARIANT_VIOLATED', alertedAt: expect.any(Date) });
      for (let i = 0; i < 3; i++) {
        await passar(DIA);
        expect(await ciclo()).toMatchObject({ scanned: 0, skippedPermanent: 1, alerted: 0 });
      }
      expect((await pendencia(baixa.id)).attempts).toBe(capturada.attempts);
      await prisma.payable.update({ where: { id }, data: { paidCents: 50000 } });
      await ap().reconcilePayables(escopo(A));
      expect((await pendencia(baixa.id)).resolvedAt).not.toBeNull();
    });
  });

  describe('falha que se repete', () => {
    it('a espera dobra a cada tentativa e para em 1 vez por dia', () => {
      const [t0, intervalo] = [Date.now(), 5 * MIN];
      const devido = (attempts: number, last: number, agora: number) =>
        redriveDue(new Date(agora), intervalo).OR.some((b) => (typeof b.attempts === 'number' ? b.attempts === attempts : attempts >= b.attempts.gte) && last <= b.lastSeenAt.lte.getTime());
      let [attempts, last] = [1, t0];
      const esperas: number[] = [];
      for (let t = t0; t < t0 + 6 * DIA; t += intervalo) {
        if (!devido(attempts, last, t)) continue;
        esperas.push((t - last) / MIN);
        [attempts, last] = [attempts + 1, t];
      }
      expect(esperas).toEqual([5, 10, 20, 40, 80, 160, 320, 640, 1280, 1440, 1440, 1440, 1440]);
    });

    it('período fechado: uma pendência só, tentada no passo da espera; reaberto, o ciclo seguinte conclui sem rescan manual', async () => {
      const id = await titulo(A);
      jest.spyOn(PostingService.prototype, 'postEntry').mockRejectedValueOnce(new Error('queda'));
      jest.spyOn(PayableService.prototype as unknown as { revertClaim: () => Promise<void> }, 'revertClaim').mockResolvedValueOnce(undefined);
      await expect(pagar(A, id)).rejects.toThrow('queda');
      await prisma.accountingPeriod.updateMany({ data: { status: 'HARD_CLOSED' } });
      await passar(3 * MIN);
      expect((await ciclo()).stillPending).toBe(1);
      expect(await pendencia(id)).toMatchObject({ reasonCode: 'ACCOUNTING_PERIOD_NOT_OPEN', attempts: 2, alertedAt: null });
      await passar(5 * MIN);
      expect((await ciclo()).scanned).toBe(0);
      await passar(5 * MIN);
      expect((await ciclo()).scanned).toBe(1);
      expect((await pendencia(id)).attempts).toBe(3);
      expect(await prisma.reconcilePendingItem.count()).toBe(1);
      await prisma.accountingPeriod.updateMany({ data: { status: 'OPEN' } });
      await passar(20 * MIN);
      expect((await ciclo()).resolved).toBe(1);
      expect(await situacao(id)).toBe('PAID');
    });

    it('a rota manual não espera: o rescan tenta na hora', async () => {
      const [id] = await presos(1);
      await passar(3 * MIN);
      await ciclo();
      const antes = await pendencia(id);
      expect(await getFactory().getReconcilePendingService().rescan(escopo(A), { unitId: unidade(A), ids: [antes.id] })).toMatchObject({ attempted: 1, stillPending: 1 });
      expect((await pendencia(id)).attempts).toBe(antes.attempts + 1);
    });

    it('preso outra vez depois de resolvido: a contagem e a idade recomeçam', async () => {
      const [id] = await presos(1);
      await passar(3 * MIN);
      await ciclo();
      await prisma.reconcilePendingItem.updateMany({ data: { resolvedAt: new Date(), attempts: 9 } });
      await passar(30 * DIA);
      expect(await ciclo()).toMatchObject({ scanned: 1, aged: 0, alerted: 0 });
      expect(await pendencia(id)).toMatchObject({ attempts: 2, resolvedAt: null });
    });
  });

  it('alerta por idade (2.5): um por motivo com os ids, nenhum na passada seguinte, outro 24 h depois; alertar não adia a tentativa; sem PII', async () => {
    const ids = await presos(2);
    await passar(3 * MIN);
    await ciclo();
    expect(alertas).toEqual([]);
    await prisma.reconcilePendingItem.updateMany({ data: { attempts: 20 } }); // espera de 24 h: as passadas abaixo não tentam
    await passar(61 * MIN);
    const antes = (await pendencia(ids[0])).lastSeenAt;
    expect(await ciclo()).toMatchObject({ scanned: 0, aged: 2, alerted: 2 });
    expect(alertas).toEqual([
      { source: 'subledger_redrive', event: 'stuck_item_aged', timestamp: expect.any(String), sourceType: 'subledger.settlement', reasonCode: 'CANCEL_REDRIVE_FAILED', sourceIds: expect.arrayContaining(ids), ageMs: expect.any(Number) },
    ]);
    expect((await pendencia(ids[0])).lastSeenAt).toEqual(antes);
    expect(await ciclo()).toMatchObject({ aged: 2, alerted: 0 });
    await passar(DIA + MIN);
    await ciclo();
    expect(alertas).toHaveLength(2);
  });

  describe('aaf4 — transitórios da bandeja (2.7)', () => {
    /** Oportunidade ganha no CRM, que a varredura contábil transforma em título a receber. Sem `amount`, ela falha sempre (`FAILED`). */
    async function oportunidade(dono: string, amount?: number): Promise<string> {
      const where = { userId: dono, internalName: 'crmOpportunities' };
      const tabela = (await prisma.dynamicTable.findFirst({ where })) ?? (await prisma.dynamicTable.create({ data: { ...where, name: 'Oportunidades', category: 'sales', schema: {} } }));
      seq += 1;
      return (await prisma.dynamicTableData.create({ data: { dynamicTableId: tabela.id, data: { unitId: unidade(dono), amount, closedAt: DATA, name: `Op ${seq}`, status: 'Won' } } })).id;
    }
    const titulosDe = (id: string) => prisma.receivable.findMany({ where: { documentNumber: { contains: id } } });
    /** A linha já saiu da janela da varredura contábil: só a bandeja sabe dela. */
    const naBandeja = (dono: string, sourceId: string, reasonCode: string, sourceType = 'crm.opportunity.won') =>
      prisma.reconcilePendingItem.create({ data: { userId: dono, unitId: unidade(dono), sourceType, sourceId, reasonCode, reasonDetail: 'capturado pela varredura' } });

    afterEach(async () => {
      await prisma.dynamicTable.deleteMany();
    });

    it('período fechado, capturado pela varredura contábil: reaberto, o ciclo seguinte resolve sem rescan manual, e uma vez só', async () => {
      const id = await oportunidade(A, 1000);
      await prisma.accountingPeriod.updateMany({ data: { status: 'HARD_CLOSED' } });
      await runAccountingSyncReconcile();
      expect(await pendencia(id)).toMatchObject({ reasonCode: 'ACCOUNTING_PERIOD_NOT_OPEN', attempts: 1, resolvedAt: null });
      await prisma.accountingPeriod.updateMany({ data: { status: 'OPEN' } });
      await passar(5 * MIN);
      const resumo = await ciclo();
      expect([resumo.byDriver.pending_transient, resumo.resolved]).toEqual([1, 1]);
      expect((await pendencia(id)).resolvedAt).not.toBeNull();
      expect(await titulosDe(id)).toMatchObject([{ status: 'OPEN', amountCents: 100000n, userId: A }]);
      await passar(DIA);
      expect((await ciclo()).scanned).toBe(0);
    });

    it('FAILED: tentado até o limite e depois só visível na bandeja; os outros transitórios não têm limite', async () => {
      const [falha, fechado] = [await oportunidade(A), await oportunidade(A, 1000)];
      await naBandeja(A, falha, 'FAILED');
      await naBandeja(A, fechado, 'ACCOUNTING_PERIOD_NOT_OPEN');
      await prisma.accountingPeriod.updateMany({ data: { status: 'HARD_CLOSED' } });
      for (let i = 0; i < FAILED_MAX_ATTEMPTS + 3; i++) {
        await passar(DIA);
        await ciclo();
      }
      expect([(await pendencia(falha)).attempts, (await pendencia(fechado)).attempts]).toEqual([FAILED_MAX_ATTEMPTS, FAILED_MAX_ATTEMPTS + 4]);
      const { items } = await getFactory().getReconcilePendingService().list(escopo(A), { unitId: unidade(A), includeResolved: false, limit: 50 });
      expect(items.map((x) => x.sourceId)).toEqual(expect.arrayContaining([falha, fechado]));
      expect(await getFactory().getReconcilePendingService().rescan(escopo(A), { unitId: unidade(A) })).toMatchObject({ attempted: 2 });
    });

    it('motivo permanente: zero tentativas, mesmo com a causa corrigida; aparece no resumo', async () => {
      const id = await oportunidade(A, 1000);
      await naBandeja(A, id, 'MAX_CENTS_EXCEEDED');
      await passar(DIA);
      expect(await ciclo()).toMatchObject({ scanned: 0, skippedPermanent: 1 });
      expect([(await pendencia(id)).attempts, await titulosDe(id)]).toEqual([1, []]);
    });

    it('bandeja maior que o teto: duas passadas tentam todos, dono a dono, e ela não toma a vez do título preso', async () => {
      const ids: string[] = [];
      for (let i = 0; i < 6; i++) ids.push(await oportunidade(i % 2 ? A : B, 1000));
      for (const [i, id] of ids.entries()) await naBandeja(i % 2 ? A : B, id, 'ACCOUNTING_PERIOD_NOT_OPEN');
      await presos(1);
      await passar(5 * MIN);
      const primeira = await ciclo({}, 4);
      expect([primeira.byDriver.pending_transient, primeira.byDriver.settlement_in_transit, primeira.resolved]).toEqual([4, 1, 4]);
      expect(await ciclo({}, 4)).toMatchObject({ scanned: 2, resolved: 2 });
      expect((await prisma.receivable.findMany({ where: { documentNumber: { not: null } }, select: { userId: true, documentNumber: true } })).filter((r) => ids.some((id) => r.documentNumber?.includes(id)))).toHaveLength(6);
    });
  });

  describe('isolamento e parada', () => {
    it('um dono com erro não impede o outro; a falha é contada e registrada', async () => {
      const [a, b] = [await presoComLancamento(A), await presoComLancamento(B)];
      await passar(3 * MIN);
      const real = ReconcilePendingService.prototype.rescan;
      jest.spyOn(ReconcilePendingService.prototype, 'rescan').mockImplementation(async function (this: ReconcilePendingService, s, input) {
        if (s.ownerUserId === A) throw new Error('banco fora');
        return real.call(this, s, input);
      });
      const log = { event: jest.fn() };
      expect(await ciclo({ log })).toMatchObject({ scanned: 2, resolved: 1, failed: 1 });
      expect([await situacao(a), await situacao(b)]).toEqual(['PAYING', 'PAID']);
      expect(log.event).toHaveBeenCalledWith('error', 'job.reconcile_item_failed', 'subledger_redrive', expect.objectContaining({ driver: 'settlement_in_transit', sourceId: a }));
    });

    it('uma busca quebrada não impede as outras, e o erro sobe no fim (o agendador alerta)', async () => {
      const id = await presoComLancamento(A);
      await passar(3 * MIN);
      const repo = getFactory().getSubledgerRedriveRepository();
      jest.spyOn(getFactory(), 'getSubledgerRedriveRepository').mockReturnValue(Object.assign(repo, { payablesCancelling: () => Promise.reject(new Error('consulta quebrada')) }));
      await expect(ciclo()).rejects.toThrow('busca falhou em ap_cancelling');
      expect(await situacao(id)).toBe('PAID');
    });

    it('processo encerrando: termina o item em andamento e não começa outro', async () => {
      const ids = [await presoComLancamento(A), await presoComLancamento(A)];
      await passar(3 * MIN);
      let parar = false;
      const real = ReconcilePendingService.prototype.rescan;
      jest.spyOn(ReconcilePendingService.prototype, 'rescan').mockImplementation(async function (this: ReconcilePendingService, s, input) {
        parar = true;
        return real.call(this, s, input);
      });
      expect(await ciclo({ shouldStop: () => parar })).toMatchObject({ scanned: 1, resolved: 1 });
      expect((await Promise.all(ids.map(situacao))).sort()).toEqual(['PAID', 'PAYING']);
    });
  });
});
