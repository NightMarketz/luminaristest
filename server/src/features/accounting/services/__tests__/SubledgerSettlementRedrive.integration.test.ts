/**
 * CANCELLING PR-2, parte (a) (itens 2.1 e 2.8, lacuna 77aa): o re-drive das baixas em duas fases e por título.
 *
 * SEM MOCK de regra: serviços da factory, repositórios e SQLite reais. A queda é injetada na escrita em que o processo morreria
 * (`finalizeIf*` = depois do lançamento; `postEntry` sem o desfazer do claim = antes dele), então o que fica em disco é o estado real de um crash.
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

const UNIT = 'unit-settlement-redrive';
const DONO = 'u-settlement-redrive';
const scope = (): AccountingScope => resolveAccountingScopeInternal({ userId: DONO }, UNIT);
const mes = (m: number) => `2026-${String(m).padStart(2, '0')}-15`;
const periodo = (month: number, status: 'OPEN' | 'HARD_CLOSED') =>
  prisma.accountingPeriod.updateMany({ where: { userId: DONO, unitId: UNIT, year: 2026, month }, data: { status } });

const posting = () => getFactory().getPostingService();
const ap = () => getFactory().getPayableService();
const ar = () => getFactory().getReceivableService();

let expenseId: string;
let revenueId: string;
let seq = 0;

/** O mesmo roteiro nos dois lados do subrazão. */
interface Lado {
  nome: string;
  emTransito: string;
  parcial: string;
  quitado: string;
  evento: string;
  criar(m: number): Promise<string>;
  baixar(id: string, m: number, cents: number): Promise<string>;
  /** Queda DEPOIS do lançamento, antes do finalize. */
  cairDepois(id: string, m: number, cents: number): Promise<string>;
  /** Queda ANTES do lançamento: a linha da baixa existe, o razão não. */
  cairAntes(id: string, m: number, cents: number): Promise<string>;
  /** Queda entre o claim e a linha da baixa: o saldo já conta os centavos, a baixa não existe. */
  cairSemLinha(id: string, m: number, cents: number): Promise<void>;
  /** Baixa SEM caixa de imposto retido (kind WITHHOLDING), já somada ao saldo. */
  reter(id: string, cents: number): Promise<void>;
  titulo(id: string): Promise<{ status: string; saldo: number }>;
  gravarSaldo(id: string, cents: number): Promise<unknown>;
  lancamento(baixaId: string): Promise<{ id: string; date: Date } | null>;
  reconcile(): Promise<{ finalized: number; reversalsCompleted: number; blocked: number; failed: number }>;
  redriveOne(id: string): Promise<{ outcome: string; code?: string }>;
  /** Relê as baixas do escopo na ordem inversa da do banco. */
  inverterLeitura(): void;
}

const semDesfazerClaim = (proto: object) =>
  jest.spyOn(proto as { revertClaim: () => Promise<void> }, 'revertClaim').mockResolvedValueOnce(undefined);
const ultima = async (p: Promise<{ id: string }[]>) => (await p)[0].id;

const AP: Lado = {
  nome: 'AP', emTransito: 'PAYING', parcial: 'PARTIALLY_PAID', quitado: 'PAID', evento: 'payable.settlement_registered',
  async criar(m) {
    seq += 1;
    return (await ap().createPayable(scope(), {
      unitId: UNIT, supplierName: `F${seq}`, documentNumber: `NF-${seq}`, description: 'serviço', issueDate: mes(m), dueDate: '2026-12-15', amountCents: 50000, expenseAccountId: expenseId,
    })).id;
  },
  async baixar(id, m, amountCents) {
    return (await ap().registerPayment(scope(), id, { unitId: UNIT, method: 'Pix', paidAt: mes(m), amountCents })).id;
  },
  async cairDepois(id, m, cents) {
    jest.spyOn(PayableRepository.prototype, 'finalizeIfPaying').mockRejectedValueOnce(new Error('queda'));
    await expect(this.baixar(id, m, cents)).rejects.toThrow('queda');
    return ultima(prisma.payablePayment.findMany({ where: { payableId: id }, orderBy: { createdAt: 'desc' } }));
  },
  async cairAntes(id, m, cents) {
    jest.spyOn(PostingService.prototype, 'postEntry').mockRejectedValueOnce(new Error('queda'));
    semDesfazerClaim(PayableService.prototype);
    await expect(this.baixar(id, m, cents)).rejects.toThrow('queda');
    return ultima(prisma.payablePayment.findMany({ where: { payableId: id }, orderBy: { createdAt: 'desc' } }));
  },
  async cairSemLinha(id, m, cents) {
    jest.spyOn(PayableRepository.prototype, 'createPayment').mockRejectedValueOnce(new Error('queda'));
    semDesfazerClaim(PayableService.prototype);
    await expect(this.baixar(id, m, cents)).rejects.toThrow('queda');
  },
  async reter(id, cents) {
    await prisma.payablePayment.create({
      data: { userId: DONO, unitId: UNIT, payableId: id, amountCents: cents, method: 'Withholding', paidAt: new Date(mes(6)), paidByUserId: DONO, status: 'ACTIVE', kind: 'WITHHOLDING' },
    });
    await prisma.payable.update({ where: { id }, data: { paidCents: cents, status: 'PARTIALLY_PAID' } });
  },
  async titulo(id) {
    const r = await prisma.payable.findUniqueOrThrow({ where: { id } });
    return { status: r.status, saldo: Number(r.paidCents) };
  },
  gravarSaldo: (id, paidCents) => prisma.payable.update({ where: { id }, data: { paidCents } }),
  lancamento: (id) => posting().findEntryBySource(scope(), 'ap.payment', id),
  reconcile: () => ap().reconcilePayables(scope()),
  redriveOne: (id) => ap().redriveSettlement(scope(), id),
  inverterLeitura() {
    const real = PayableRepository.prototype.findAllActivePayments;
    jest.spyOn(PayableRepository.prototype, 'findAllActivePayments').mockImplementationOnce(async function (this: PayableRepository, s) {
      return (await real.call(this, s)).reverse();
    });
  },
};

const AR: Lado = {
  nome: 'AR', emTransito: 'RECEIVING', parcial: 'PARTIALLY_RECEIVED', quitado: 'RECEIVED', evento: 'receivable.settlement_registered',
  async criar(m) {
    seq += 1;
    return (await ar().createReceivable(scope(), {
      unitId: UNIT, customerName: `C${seq}`, documentNumber: `FAT-${seq}`, description: 'serviço', issueDate: mes(m), dueDate: '2026-12-15', amountCents: 50000, revenueAccountId: revenueId,
    })).id;
  },
  async baixar(id, m, amountCents) {
    return (await ar().registerReceipt(scope(), id, { unitId: UNIT, method: 'Pix', receivedAt: mes(m), amountCents })).id;
  },
  async cairDepois(id, m, cents) {
    jest.spyOn(ReceivableRepository.prototype, 'finalizeIfReceiving').mockRejectedValueOnce(new Error('queda'));
    await expect(this.baixar(id, m, cents)).rejects.toThrow('queda');
    return ultima(prisma.receivableReceipt.findMany({ where: { receivableId: id }, orderBy: { createdAt: 'desc' } }));
  },
  async cairAntes(id, m, cents) {
    jest.spyOn(PostingService.prototype, 'postEntry').mockRejectedValueOnce(new Error('queda'));
    semDesfazerClaim(ReceivableService.prototype);
    await expect(this.baixar(id, m, cents)).rejects.toThrow('queda');
    return ultima(prisma.receivableReceipt.findMany({ where: { receivableId: id }, orderBy: { createdAt: 'desc' } }));
  },
  async cairSemLinha(id, m, cents) {
    jest.spyOn(ReceivableRepository.prototype, 'createReceipt').mockRejectedValueOnce(new Error('queda'));
    semDesfazerClaim(ReceivableService.prototype);
    await expect(this.baixar(id, m, cents)).rejects.toThrow('queda');
  },
  async reter(id, cents) {
    await prisma.receivableReceipt.create({
      data: { userId: DONO, unitId: UNIT, receivableId: id, amountCents: cents, method: 'Withholding', receivedAt: new Date(mes(6)), receivedByUserId: DONO, status: 'ACTIVE', kind: 'WITHHOLDING' },
    });
    await prisma.receivable.update({ where: { id }, data: { receivedCents: cents, status: 'PARTIALLY_RECEIVED' } });
  },
  async titulo(id) {
    const r = await prisma.receivable.findUniqueOrThrow({ where: { id } });
    return { status: r.status, saldo: Number(r.receivedCents) };
  },
  gravarSaldo: (id, receivedCents) => prisma.receivable.update({ where: { id }, data: { receivedCents } }),
  lancamento: (id) => posting().findEntryBySource(scope(), 'ar.receipt', id),
  reconcile: () => ar().reconcileReceivables(scope()),
  redriveOne: (id) => ar().redriveSettlement(scope(), id),
  inverterLeitura() {
    const real = ReceivableRepository.prototype.findAllActiveReceipts;
    jest.spyOn(ReceivableRepository.prototype, 'findAllActiveReceipts').mockImplementationOnce(async function (this: ReceivableRepository, s) {
      return (await real.call(this, s)).reverse();
    });
  },
};

/** Os ids de baixa citados nos `settlement_registered` do título, em ordem. */
async function baixasNoEvento(lado: Lado, id: string): Promise<string[]> {
  const rows = await prisma.auditEvent.findMany({ where: { scopeUserId: DONO, unitId: UNIT, targetId: id, eventType: lado.evento }, orderBy: { seq: 'asc' } });
  return rows.map((r) => {
    const p = JSON.parse(r.payload) as { paymentId?: string; receiptId?: string };
    return p.paymentId ?? p.receiptId ?? '';
  });
}

describe('CANCELLING PR-2 (a) — re-drive das baixas em duas fases', () => {
  beforeAll(async () => {
    pushTestSchema();
    await prisma.user.create({ data: { id: DONO, name: DONO, username: DONO, email: `${DONO}@test.local`, password: 'x', role: 'USER' } });
    await seedUnit({ userId: DONO, id: UNIT });
    for (const m of [6, 7, 8]) {
      await prisma.accountingPeriod.create({ data: { userId: DONO, unitId: UNIT, year: 2026, month: m, status: 'OPEN', openedAt: new Date(), openedById: DONO } });
    }
    const conta = (code: string, nature: string) =>
      prisma.account.create({ data: { userId: DONO, unitId: UNIT, code, name: `Conta ${code}`, nature, acceptsEntries: true } });
    revenueId = (await conta('3.1', 'Revenue')).id;
    expenseId = (await conta('4.1', 'Expense')).id;
    await conta('1.1.5', 'Asset');
    await conta('1.1.1', 'Asset');
    await conta('2.1.2', 'Liability');
  }, 120000);

  afterEach(async () => {
    jest.restoreAllMocks();
    await periodo(7, 'OPEN');
  });
  afterAll(async () => {
    await prisma.$disconnect();
  });

  describe.each([AP, AR])('$nome', (lado) => {
    it.each([['ordem do banco', false], ['ordem inversa', true]])(
      '77aa (a)/(c): 1ª baixa concluída + 2ª em trânsito ⇒ o evento sai com o id da 2ª (%s)',
      async (_ordem, inverter) => {
        const id = await lado.criar(6);
        const r1 = await lado.baixar(id, 6, 20000);
        const r2 = await lado.cairDepois(id, 6, 10000);
        expect(await lado.titulo(id)).toEqual({ status: lado.emTransito, saldo: 30000 });
        const antes = await lado.lancamento(r2);
        if (inverter) lado.inverterLeitura();

        const out = await lado.reconcile();

        expect(out).toMatchObject({ finalized: 1, blocked: 0, failed: 0 });
        expect(await lado.titulo(id)).toEqual({ status: lado.parcial, saldo: 30000 });
        expect(await baixasNoEvento(lado, id)).toEqual([r1, r2]);
        expect(await lado.lancamento(r2)).toEqual(antes); // o que já estava no razão não muda (id, data, valor)
        expect((await lado.reconcile()).finalized).toBe(0);
        expect(await baixasNoEvento(lado, id)).toEqual([r1, r2]);
      },
    );

    it.each([['ordem do banco', false], ['ordem inversa', true]])(
      '77aa (b)/(c): a 2ª em trânsito foi estornada no razão, com saldo ⇒ o título sai de trânsito SEM settlement_registered (%s)',
      async (_ordem, inverter) => {
        const id = await lado.criar(6);
        const r1 = await lado.baixar(id, 6, 20000);
        const r2 = await lado.cairDepois(id, 6, 10000);
        await posting().reverseEntry(scope(), { unitId: UNIT, lancamentoId: (await lado.lancamento(r2))!.id, reversalPostingDate: mes(6), reason: 'queda', automaticWriter: true });
        if (inverter) lado.inverterLeitura();

        const out = await lado.reconcile();

        expect(out).toMatchObject({ reversalsCompleted: 1, failed: 0 });
        expect(await lado.titulo(id)).toEqual({ status: lado.parcial, saldo: 20000 });
        expect(await baixasNoEvento(lado, id)).toEqual([r1]);
      },
    );

    it('só a retenção na fonte segura o saldo: a baixa em trânsito estornada tira o título de trânsito, com a retenção no saldo e sem evento', async () => {
      const id = await lado.criar(6);
      await lado.reter(id, 1500);
      const r1 = await lado.cairDepois(id, 6, 10000);
      await posting().reverseEntry(scope(), { unitId: UNIT, lancamentoId: (await lado.lancamento(r1))!.id, reversalPostingDate: mes(6), reason: 'queda', automaticWriter: true });

      expect(await lado.reconcile()).toMatchObject({ reversalsCompleted: 1, failed: 0 });
      expect(await lado.titulo(id)).toEqual({ status: lado.parcial, saldo: 1500 });
      expect(await baixasNoEvento(lado, id)).toEqual([]);
    });

    it('a 2ª em trânsito não pode ser lançada (período fechado) ⇒ a 1ª NÃO tira o título de trânsito; aberto o período, o evento sai com o id da 2ª', async () => {
      const id = await lado.criar(7);
      const r1 = await lado.baixar(id, 7, 20000);
      const r2 = await lado.cairAntes(id, 7, 10000);
      expect(await lado.lancamento(r2)).toBeNull();
      await periodo(7, 'HARD_CLOSED');

      expect(await lado.reconcile()).toMatchObject({ finalized: 0, blocked: 1, failed: 0 });
      expect(await lado.titulo(id)).toEqual({ status: lado.emTransito, saldo: 30000 });
      expect(await baixasNoEvento(lado, id)).toEqual([r1]);

      await periodo(7, 'OPEN');
      expect((await lado.reconcile()).finalized).toBe(1);
      expect(await baixasNoEvento(lado, id)).toEqual([r1, r2]);
      expect((await lado.lancamento(r2))!.date.toISOString().slice(0, 10)).toBe(mes(7)); // a data da baixa, não a de hoje
    });

    it('saldo reservado sem a linha da baixa (queda logo depois do claim) ⇒ não vira parcial com dinheiro que não existe', async () => {
      const id = await lado.criar(8);
      const r1 = await lado.baixar(id, 8, 20000);
      await lado.cairSemLinha(id, 8, 10000);

      expect(await lado.reconcile()).toMatchObject({ finalized: 0, failed: 0 });
      expect(await lado.redriveOne(id)).toEqual({ outcome: 'still_pending' });
      expect(await lado.titulo(id)).toEqual({ status: lado.emTransito, saldo: 30000 });
      expect(await baixasNoEvento(lado, id)).toEqual([r1]);
    });

    it('redriveSettlement: um título por vez — conclui só o pedido; título fora de trânsito não é tocado; período fechado devolve blocked com o código', async () => {
      const outro = await lado.criar(6);
      await lado.cairDepois(outro, 6, 10000);
      const id = await lado.criar(6);
      const r1 = await lado.cairDepois(id, 6, 50000);

      expect(await lado.redriveOne(id)).toEqual({ outcome: 'completed' });
      expect(await lado.titulo(id)).toEqual({ status: lado.quitado, saldo: 50000 });
      expect(await baixasNoEvento(lado, id)).toEqual([r1]);
      expect((await lado.titulo(outro)).status).toBe(lado.emTransito);
      expect(await lado.redriveOne(id)).toEqual({ outcome: 'completed' });
      expect(await baixasNoEvento(lado, id)).toEqual([r1]);
      expect(await lado.redriveOne(outro)).toEqual({ outcome: 'completed' });

      const preso = await lado.criar(7);
      await lado.cairAntes(preso, 7, 10000);
      await periodo(7, 'HARD_CLOSED');
      expect(await lado.redriveOne(preso)).toEqual({ outcome: 'blocked', code: 'ACCOUNTING_PERIOD_NOT_OPEN' });
      await periodo(7, 'OPEN');
      expect(await lado.redriveOne(preso)).toEqual({ outcome: 'completed' });
    });

    // Parte (b): o que o re-drive não conclui vai à bandeja, e quem conclui, por qualquer caminho, fecha.
    const bandeja = (sourceId: string) => prisma.reconcilePendingItem.findFirst({ where: { userId: DONO, sourceId } });

    it('título que não sai do trânsito: pendência subledger.settlement com o motivo, sem alerta; o /reconcile que o conclui a fecha', async () => {
      const id = await lado.criar(7);
      await lado.cairAntes(id, 7, 10000);
      await periodo(7, 'HARD_CLOSED');
      await lado.redriveOne(id);
      expect(await bandeja(id)).toMatchObject({ sourceType: 'subledger.settlement', reasonCode: 'ACCOUNTING_PERIOD_NOT_OPEN', attempts: 1, alertedAt: null, resolvedAt: null });
      await periodo(7, 'OPEN');
      await lado.reconcile();
      expect((await lado.titulo(id)).status).toBe(lado.parcial);
      expect((await bandeja(id))?.resolvedAt).not.toBeNull();
    });

    it('estorno que o razão já fez e o saldo não comporta: motivo permanente nas duas pendências, alerta só na da baixa; o rescan conta uma tentativa', async () => {
      const id = await lado.criar(6);
      const baixa = await lado.cairDepois(id, 6, 10000);
      const entry = await lado.lancamento(baixa);
      await posting().reverseEntry(scope(), { unitId: UNIT, lancamentoId: entry!.id, reversalPostingDate: mes(6), reason: 'x', automaticWriter: true });
      await lado.gravarSaldo(id, 1000);
      const codigo = `${lado.nome === 'AP' ? 'PAYMENT' : 'RECEIPT'}_REVERSAL_INVARIANT_VIOLATED`;
      expect(await lado.redriveOne(id)).toEqual({ outcome: 'blocked', code: codigo });
      expect(await bandeja(id)).toMatchObject({ reasonCode: codigo, alertedAt: null });
      const daBaixa = await bandeja(baixa);
      expect(daBaixa).toMatchObject({ reasonCode: codigo, attempts: 1, alertedAt: expect.any(Date) });

      const rescan = () => getFactory().getReconcilePendingService().rescan(scope(), { unitId: UNIT, ids: [daBaixa!.id] });
      expect(await rescan()).toMatchObject({ attempted: 1, stillPending: 1 });
      expect((await bandeja(baixa))?.attempts).toBe(2);
      // Corrigido o saldo, concluir a baixa fecha as duas: o que prendia o título era ela.
      await lado.gravarSaldo(id, 10000);
      expect(await rescan()).toMatchObject({ resolved: 1 });
      expect([(await bandeja(baixa))?.resolvedAt, (await bandeja(id))?.resolvedAt]).toEqual([expect.any(Date), expect.any(Date)]);
    });

    it('uma baixa com motivo permanente ao lado de outra em período fechado: a pendência do título leva o que pode sumir sozinho', async () => {
      const id = await lado.criar(6);
      const permanente = await lado.baixar(id, 6, 10000);
      const emTransito = await lado.cairAntes(id, 7, 10000);
      const entry = await lado.lancamento(permanente);
      await posting().reverseEntry(scope(), { unitId: UNIT, lancamentoId: entry!.id, reversalPostingDate: mes(6), reason: 'x', automaticWriter: true });
      await lado.gravarSaldo(id, 1000);
      await periodo(7, 'HARD_CLOSED');
      expect(await lado.redriveOne(id)).toEqual({ outcome: 'blocked', code: 'ACCOUNTING_PERIOD_NOT_OPEN' });
      const codigo = `${lado.nome === 'AP' ? 'PAYMENT' : 'RECEIPT'}_REVERSAL_INVARIANT_VIOLATED`;
      expect(await bandeja(permanente)).toMatchObject({ reasonCode: codigo, alertedAt: expect.any(Date) });
      expect(await lado.lancamento(emTransito)).toBeNull();
      expect(await bandeja(id)).toMatchObject({ reasonCode: 'ACCOUNTING_PERIOD_NOT_OPEN', alertedAt: null, resolvedAt: null });
    });
  });
});
