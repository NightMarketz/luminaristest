/**
 * BE-INCR-RETENCOES-FONTE PR-3, item 26: a linha do banco chega MENOR que o título porque o cliente reteve imposto. O
 * confirm informa os tributos e a baixa usa o recebimento do item 24 (recibo do caixa + baixa sem caixa por tributo).
 *
 * Números: título 1.000,00; linha Pix 938,50; IRRF 15,00 + CSLL 10,00 + COFINS 30,00 + PIS 6,50. Um dono por cenário.
 */
import request from 'supertest';
import prisma from '@/lib/prisma';
import { PAYLOAD_ALLOWLIST } from '@/features/accounting/domain/audit/auditCanonical';
import { ReceivableService } from '@/features/accounting/services/ReceivableService';
import { ReconciliationService } from '@/features/accounting/services/ReconciliationService';
import { ValidationError } from '@/lib/errors';
import { makeApp, pushTestSchema, authHeader, seedUnit } from '@test/helpers';

const app = makeApp();
const D = (s: string) => new Date(`${s}T00:00:00.000Z`);
type Dono = { id: string; username: string; unitId: string; accounts: Record<string, string>; statementId: string; cliente: string };

let seq = 0;
async function novoDono(opts: { contasNoPerfil?: boolean } = {}): Promise<Dono> {
  seq += 1;
  const nome = `wht-${seq}`;
  const u = await prisma.user.create({ data: { name: nome, username: nome, email: `${nome}@test.local`, password: 'x', role: 'USER' } });
  const unitId = `unit-${nome}`;
  await seedUnit({ userId: u.id, id: unitId });
  for (const [year, month] of [[2026, 12], [2027, 1]]) {
    await prisma.accountingPeriod.create({ data: { userId: u.id, unitId, year, month, status: 'OPEN', openedAt: new Date(), openedById: u.id } });
  }
  const accounts: Record<string, string> = {};
  for (const [code, nature] of [
    ['1.1.1.01', 'Asset'], ['1.1.2.03', 'Asset'], ['3.1', 'Revenue'], ['4.1', 'Expense'], ['2.1.2.01', 'Liability'], ['1.1.99.01', 'Asset'], ['1.1.99.02', 'Asset'],
  ] as const) {
    accounts[code] = (await prisma.account.create({ data: { userId: u.id, unitId, code, name: `Conta ${code}`, nature, acceptsEntries: true } })).id;
  }
  await prisma.fiscalProfile.create({
    data: {
      userId: u.id, unitId, regimeTributario: 'REAL', pisCofinsRegime: 'NAO_CUMULATIVO',
      ...(opts.contasNoPerfil === false ? {} : { retencaoConciliarAccountId: accounts['1.1.99.01'], pisCofinsRetencaoConciliarAccountId: accounts['1.1.99.02'] }),
    },
  });
  const st = await prisma.bankStatement.create({
    data: { userId: u.id, unitId, glAccountId: accounts['1.1.1.01'], periodStart: D('2026-12-01'), periodEnd: D('2027-01-31'), sha256: `sha-${nome}` },
  });
  const c = await request(app).post('/api/counterparties').set(authHeader(u)).send({ unitId, type: 'CUSTOMER', name: 'Cliente SA', taxId: '11222333000181', regimeTributario: 'REAL' });
  expect(c.status).toBe(201);
  return { id: u.id, username: u.username, unitId, accounts, statementId: st.id, cliente: c.body.data.id };
}

async function receivable(dono: Dono, documentNumber: string): Promise<string> {
  const r = await request(app).post('/api/receivables').set(authHeader(dono)).send({
    unitId: dono.unitId, customerName: 'Cliente SA', counterpartyId: dono.cliente, documentNumber, description: 'serviço',
    issueDate: '2026-12-01', dueDate: '2026-12-20', amountCents: 100_000, revenueAccountId: dono.accounts['3.1'],
  });
  expect(r.status).toBe(201);
  return r.body.data.id as string;
}

let lineNo = 0;
async function itemDaLinha(dono: Dono, amountCents: number, externalRef: string, dia = '2026-12-15'): Promise<string> {
  lineNo += 1;
  const line = await prisma.bankStatementLine.create({
    data: { userId: dono.id, unitId: dono.unitId, statementId: dono.statementId, lineNumber: lineNo, date: D(dia), amountCents, description: `linha ${lineNo}`, externalRef, status: 'UNMATCHED', rawJson: '[]' },
  });
  const scan = await request(app).post('/api/bank-settlements/scan').set(authHeader(dono)).send({ unitId: dono.unitId, statementId: dono.statementId });
  expect(scan.status).toBe(200);
  return (await prisma.bankSettlementItem.findFirstOrThrow({ where: { statementLineId: line.id } })).id;
}

const ret = (tributo: string, amountCents: number) => ({ tributo, amountCents, documento: 'COMP-1' });
const CHEIA = [ret('COFINS', 3_000), ret('CSLL', 1_000), ret('IRRF', 1_500), ret('PIS', 650)];
const confirm = (dono: Dono, id: string, extra: Record<string, unknown> = {}) =>
  request(app).post(`/api/bank-settlements/${id}/confirm`).set(authHeader(dono)).send({ unitId: dono.unitId, method: 'Pix', ...extra });
const titulo = async (id: string) => {
  const t = await prisma.receivable.findUniqueOrThrow({ where: { id } });
  return [t.status, Number(t.receivedCents)];
};
const saldo = async (dono: Dono, code: string) => {
  const s = await prisma.posting.aggregate({ where: { accountId: dono.accounts[code] }, _sum: { debitCents: true, creditCents: true } });
  return Number(s._sum.debitCents ?? 0) - Number(s._sum.creditCents ?? 0);
};
const saldos = async (dono: Dono) => Promise.all(['1.1.1.01', '1.1.2.03', '1.1.99.01', '1.1.99.02'].map((c) => saldo(dono, c)));
/** Recusa no pré-cheque: 400 com o código, item de volta a PENDING, sem partes e sem recibo. */
const recusa = async (dono: Dono, itemId: string, extra: Record<string, unknown>, codigo: string) => {
  const r = await confirm(dono, itemId, extra);
  expect([codigo, r.status, JSON.stringify(r.body).includes(codigo)]).toEqual([codigo, 400, true]);
  const item = await prisma.bankSettlementItem.findUniqueOrThrow({ where: { id: itemId }, include: { withholdingParts: true } });
  expect(item).toMatchObject({ status: 'PENDING', shortfallTreatment: null, settlementId: null, withholdingParts: [] });
  expect(await prisma.receivableReceipt.count({ where: { receivableId: item.titleId } })).toBe(0);
};

describe('RETENCOES-FONTE PR-3 — retenção sofrida na baixa bancária (item 26)', () => {
  beforeAll(() => pushTestSchema(), 120000);
  afterEach(() => jest.restoreAllMocks());
  afterAll(() => prisma.$disconnect());

  it('item 26: a falta é imposto retido — o título fecha, a linha concilia e o estorno desfaz tudo', async () => {
    const dono = await novoDono();
    const recId = await receivable(dono, 'NF-W1');
    const itemId = await itemDaLinha(dono, 93_850, 'NF-W1');

    const res = await confirm(dono, itemId, { withholdings: CHEIA });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ status: 'CONFIRMED', proposedCents: 93_850, chargeCents: 0, split: null, withholdings: CHEIA });
    expect(await titulo(recId)).toEqual(['RECEIVED', 100_000]);
    expect(await saldos(dono)).toEqual([93_850, 0, 2_500, 3_650]);

    const item = await prisma.bankSettlementItem.findUniqueOrThrow({ where: { id: itemId }, include: { statementLine: true } });
    expect([item.statementLine.status, item.shortfallTreatment]).toEqual(['MATCHED', 'WITHHOLDING']);
    const tws = await prisma.taxWithholding.findMany({ where: { titleId: recId }, orderBy: { tributo: 'asc' } });
    expect(tws.map((t) => [t.direction, t.tributo, Number(t.amountCents), t.competencia, t.originSettlementId])).toEqual(
      CHEIA.map((r) => ['SUFFERED', r.tributo, r.amountCents, '2026-12', item.settlementId]),
    );

    const ev = await prisma.auditEvent.findFirstOrThrow({ where: { scopeUserId: dono.id, eventType: 'bank_settlement.confirmed' } });
    const payload = JSON.parse(ev.payload) as Record<string, string>;
    expect(payload.withheldCents).toBe('6150');
    expect(Object.keys(payload).every((k) => PAYLOAD_ALLOWLIST['bank_settlement.confirmed'].includes(k))).toBe(true);

    const match = await prisma.reconciliationMatch.findFirstOrThrow({ where: { statementLineId: item.statementLineId } });
    const solta = await request(app).post(`/api/accounting/reconciliation/matches/${match.id}/unmatch`).set(authHeader(dono)).send({ unitId: dono.unitId });
    expect(solta.status).toBe(200);
    const estorno = await request(app).post(`/api/receivables/${recId}/settlements/${item.settlementId}/cancel`).set(authHeader(dono)).send({ unitId: dono.unitId, reversalDate: '2026-12-16' });
    expect(estorno.status).toBe(200);
    expect(await titulo(recId)).toEqual(['OPEN', 0]);
    expect(await saldos(dono)).toEqual([0, 100_000, 0, 0]);
  });

  it('soma que não fecha, split junto, tributo repetido e lista vazia: 400 sem efeito; sem retenção, a linha segue baixa parcial', async () => {
    const dono = await novoDono();
    const recId = await receivable(dono, 'NF-W2');
    const itemId = await itemDaLinha(dono, 93_850, 'NF-W2');
    await recusa(dono, itemId, { withholdings: [ret('IRRF', 1_500)] }, 'withholding_mismatch');
    await recusa(dono, itemId, { withholdings: [ret('IRRF', 6_151)] }, 'withholding_mismatch');
    await recusa(dono, itemId, { withholdings: CHEIA, split: { ibsCents: 0, cbsCents: 6_150 } }, 'split_and_withholding');
    await recusa(dono, itemId, { withholdings: [ret('IRRF', 6_000), ret('IRRF', 150)] }, 'RETENCAO_TRIBUTO_REPETIDO');
    expect((await confirm(dono, itemId, { withholdings: [] })).status).toBe(400);

    const parcial = await confirm(dono, itemId);
    expect([parcial.status, parcial.body.data.withholdings]).toEqual([200, null]);
    expect(await titulo(recId)).toEqual(['PARTIALLY_RECEIVED', 93_850]);
  });

  it('conta a conciliar fora do perfil ou PIS/COFINS com dinheiro de janeiro de 2027: 400 antes do efeito', async () => {
    const semConta = await novoDono({ contasNoPerfil: false });
    await receivable(semConta, 'NF-W3');
    await recusa(semConta, await itemDaLinha(semConta, 93_850, 'NF-W3'), { withholdings: CHEIA }, 'CONTA_RETENCAO_NAO_CONFIGURADA');

    const dono = await novoDono();
    const recId = await receivable(dono, 'NF-W4');
    const itemId = await itemDaLinha(dono, 99_000, 'NF-W4', '2027-01-04');
    await recusa(dono, itemId, { withholdings: [ret('PIS', 1_000)] }, 'RETENCAO_SEM_PARAMETRO_VIGENTE');
    expect((await confirm(dono, itemId, { withholdings: [ret('CSLL', 1_000)] })).status).toBe(200); // a CSLL continua
    expect(await titulo(recId)).toEqual(['RECEIVED', 100_000]);
  });

  it('título a pagar: 400 withholding_not_allowed_payable', async () => {
    const dono = await novoDono();
    const p = await request(app).post('/api/payables').set(authHeader(dono)).send({
      unitId: dono.unitId, supplierName: 'Fornecedor', documentNumber: 'NF-W5', description: 'x', issueDate: '2026-12-05', dueDate: '2026-12-20', amountCents: 100_000, expenseAccountId: dono.accounts['4.1'],
    });
    expect(p.status).toBe(201);
    await recusa(dono, await itemDaLinha(dono, -93_850, 'NF-W5'), { withholdings: CHEIA }, 'withholding_not_allowed_payable');
  });

  it('falha antes ou depois da baixa: o retry relê as retenções gravadas e não duplica', async () => {
    const dono = await novoDono();
    const retry = (id: string) => request(app).post(`/api/bank-settlements/${id}/retry`).set(authHeader(dono)).send({ unitId: dono.unitId, method: 'Pix' });

    const recId = await receivable(dono, 'NF-W6');
    const itemId = await itemDaLinha(dono, 93_850, 'NF-W6');
    jest.spyOn(ReconciliationService.prototype, 'manualMatch').mockRejectedValueOnce(new ValidationError('falha injetada'));
    expect((await confirm(dono, itemId, { withholdings: CHEIA })).status).toBe(400);
    expect(await prisma.bankSettlementItem.findUniqueOrThrow({ where: { id: itemId } })).toMatchObject({ status: 'FAILED', failedStep: 'MATCH' });
    const ok = await retry(itemId);
    expect([ok.status, ok.body.data.status, ok.body.data.withholdings]).toEqual([200, 'CONFIRMED', CHEIA]);
    expect(await prisma.receivableReceipt.count({ where: { receivableId: recId } })).toBe(5);

    const rec2 = await receivable(dono, 'NF-W7');
    const item2 = await itemDaLinha(dono, 93_850, 'NF-W7');
    jest.spyOn(ReceivableService.prototype, 'registerReceipt').mockRejectedValueOnce(new ValidationError('falha injetada'));
    expect((await confirm(dono, item2, { withholdings: CHEIA })).status).toBe(400);
    expect(await prisma.bankSettlementItem.findUniqueOrThrow({ where: { id: item2 } })).toMatchObject({ status: 'FAILED', failedStep: 'SETTLE', settlementId: null });
    expect((await retry(item2)).status).toBe(200);
    expect(await titulo(rec2)).toEqual(['RECEIVED', 100_000]);
    expect(await prisma.taxWithholding.count({ where: { titleId: rec2 } })).toBe(4);
  });
});
