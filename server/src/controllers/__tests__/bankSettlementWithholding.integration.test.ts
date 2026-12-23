/**
 * RETENCOES-FONTE item 26 (F-RET-13 a, dono 29/10): retenção sofrida na baixa pela conciliação (F7), ponta a ponta por HTTP.
 * O cliente PJ deposita o líquido; o confirm informa o que ele reteve por tributo e o título fecha com baixas sem caixa.
 *
 * Números: título R$ 1.000,00; linha R$ 938,50; IRRF 15,00 + CSLL 10,00 + COFINS 30,00 + PIS 6,50; recebimento em 12/2026.
 */
import request from 'supertest';
import prisma from '@/lib/prisma';
import { makeApp, pushTestSchema, authHeader, seedUnit } from '@test/helpers';
import { PAYLOAD_ALLOWLIST } from '@/features/accounting/domain/audit/auditCanonical';
import { ReconciliationService } from '@/features/accounting/services/ReconciliationService';
import { ValidationError } from '@/lib/errors';

const app = makeApp();
const UNIT = 'unit-f7ret';
const D = (s: string) => new Date(`${s}T00:00:00.000Z`);
const PRAZO_LONGO = 30_000;

let dono: { id: string; username: string };
let outro: { id: string; username: string };
let statementId: string;
let cliente: string;
let contas: Record<string, string>;
const conta: Record<string, string> = {};
let n = 0;

const criarConta = async (code: string, nature: string) => {
  const a =
    (await prisma.account.findFirst({ where: { userId: dono.id, unitId: UNIT, code } })) ??
    (await prisma.account.create({ data: { userId: dono.id, unitId: UNIT, code, name: `Conta ${code}`, nature, acceptsEntries: true } }));
  conta[code] = a.id;
  return a.id;
};
const perfilFiscal = async (c: Record<string, string | null>) => {
  const r = await request(app)
    .put('/api/accounting/fiscal-profile')
    .set(authHeader(dono))
    .send({ unitId: UNIT, regimeTributario: 'REAL', icmsContribuinte: false, pisCofinsRegime: 'NAO_CUMULATIVO', ...c });
  expect(r.status).toBe(200);
};
const ret = (tributo: string, amountCents: number) => ({ tributo, amountCents, documento: 'COMP-1' });
const CHEIA = [ret('IRRF', 1_500), ret('CSLL', 1_000), ret('COFINS', 3_000), ret('PIS', 650)];

/** Título de R$ 1.000,00 e a linha do extrato que o scan casa com ele pelo documento. */
async function cenario(linhaCents = 93_850): Promise<{ recId: string; itemId: string }> {
  n += 1;
  const documentNumber = `FAT-R${n}`;
  const r = await request(app)
    .post('/api/receivables')
    .set(authHeader(dono))
    .send({ unitId: UNIT, customerName: 'Cliente SA', counterpartyId: cliente, documentNumber, description: 'serviço', issueDate: '2026-12-01', dueDate: '2026-12-15', amountCents: 100_000, revenueAccountId: conta['3.1'] });
  expect(r.status).toBe(201);
  return { recId: r.body.data.id, itemId: await itemDaLinha(linhaCents, documentNumber) };
}
async function itemDaLinha(amountCents: number, externalRef: string): Promise<string> {
  const lineNumber = (await prisma.bankStatementLine.count({ where: { statementId } })) + 1;
  const line = await prisma.bankStatementLine.create({
    data: { userId: dono.id, unitId: UNIT, statementId, lineNumber, date: D('2026-12-15'), amountCents, description: `linha ${lineNumber}`, externalRef, status: 'UNMATCHED', rawJson: '[]' },
  });
  const scan = await request(app).post('/api/bank-settlements/scan').set(authHeader(dono)).send({ unitId: UNIT, statementId });
  expect(scan.status).toBe(200);
  return (await prisma.bankSettlementItem.findFirstOrThrow({ where: { statementLineId: line.id } })).id;
}
const confirm = (id: string, extra: Record<string, unknown> = {}, quem = dono) =>
  request(app).post(`/api/bank-settlements/${id}/confirm`).set(authHeader(quem)).send({ unitId: UNIT, method: 'Pix', ...extra });
const item = (id: string) => prisma.bankSettlementItem.findUniqueOrThrow({ where: { id }, include: { statementLine: true, withholdingParts: true } });
const recibos = (receivableId: string) => prisma.receivableReceipt.findMany({ where: { receivableId }, orderBy: { amountCents: 'desc' } });
const titulo = async (id: string) => {
  const t = await prisma.receivable.findUniqueOrThrow({ where: { id } });
  return [t.status, Number(t.receivedCents)];
};
const lancamento = async (sourceId: string) => {
  const e = await prisma.journalEntry.findFirstOrThrow({ where: { userId: dono.id, sourceType: 'ar.receipt', sourceId }, include: { postings: { include: { account: true } } } });
  return e.postings.map((p) => [p.account.code, Number(p.debitCents), Number(p.creditCents)]).sort();
};
/** Recusa: 400 com o código, e nada gravado (item PENDING, sem partes, sem recibo). */
const recusado = async (r: request.Response, codigo: string, itemId: string, recId?: string) => {
  expect(r.status).toBe(400);
  expect(JSON.stringify(r.body)).toContain(codigo);
  expect(await item(itemId)).toMatchObject({ status: 'PENDING', shortfallTreatment: null, settlementId: null, withholdingParts: [] });
  if (recId) expect(await recibos(recId)).toHaveLength(0);
};

describe('RETENCOES-FONTE item 26 — retenção sofrida na baixa pela conciliação', () => {
  beforeAll(async () => {
    pushTestSchema();
    dono = await prisma.user.create({ data: { name: 'f7ret', username: 'f7ret-dono', email: 'f7ret@test.local', password: 'x', role: 'USER' } });
    outro = await prisma.user.create({ data: { name: 'f7retb', username: 'f7ret-outro', email: 'f7retb@test.local', password: 'x', role: 'USER' } });
    await seedUnit({ userId: dono.id, id: UNIT });
    await prisma.accountingPeriod.create({ data: { userId: dono.id, unitId: UNIT, year: 2026, month: 12, status: 'OPEN', openedAt: new Date(), openedById: dono.id } });
    await request(app).get('/api/accounting/accounts').set(authHeader(dono)).query({ unitId: UNIT }); // plano padrão
    for (const [code, nature] of [['1.1.1.01', 'Asset'], ['1.1.2.03', 'Asset'], ['2.1.2.01', 'Liability'], ['3.1', 'Revenue'], ['4.1', 'Expense']]) await criarConta(code, nature);
    contas = {
      retencaoConciliarAccountId: await criarConta('1.1.99.01', 'Asset'),
      pisCofinsRetencaoConciliarAccountId: await criarConta('1.1.99.02', 'Asset'),
    };
    const ano = await request(app).put('/api/accounting/company-fiscal-profile/2026').set(authHeader(dono)).send({ unitId: UNIT, regime: 'REAL', ecf: { indAliqCsll: '1', indRecReceita: '2' } });
    expect(ano.status).toBe(200);
    await perfilFiscal(contas);
    const c = await request(app).post('/api/counterparties').set(authHeader(dono)).send({ unitId: UNIT, type: 'CUSTOMER', name: 'Cliente SA', taxId: '11222333000181', regimeTributario: 'REAL' });
    expect(c.status).toBe(201);
    cliente = c.body.data.id;
    const p = await request(app).post('/api/accounting/withholding-profiles').set(authHeader(dono)).send({
      unitId: UNIT, counterpartyId: cliente, naturezaServico: 'SERVICO_PROFISSIONAL', natRend: '15022', irrf: true, csrf: true, inss: false, issRetido: false,
      fonte: 'RIR/2018 art. 714 § 1º', vigenteDesde: '2026-01-01',
    });
    expect(p.status).toBe(201);
    statementId = (
      await prisma.bankStatement.create({ data: { userId: dono.id, unitId: UNIT, glAccountId: conta['1.1.1.01'], periodStart: D('2026-12-01'), periodEnd: D('2026-12-31'), sha256: 'sha-f7ret' } })
    ).id;
  }, 180000);

  afterEach(() => jest.restoreAllMocks());
  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('item 26: a falta da linha é o imposto retido e o título fecha', async () => {
    const { recId, itemId } = await cenario();
    const res = await confirm(itemId, { withholdings: CHEIA });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ status: 'CONFIRMED', proposedCents: 93_850, chargeCents: 0, feeCents: 0, feeEntryId: null, chargeEntryId: null, split: null });
    expect(res.body.data.withholdings).toEqual([ret('COFINS', 3_000), ret('CSLL', 1_000), ret('IRRF', 1_500), ret('PIS', 650)]);
    expect(await titulo(recId)).toEqual(['RECEIVED', 100_000]);

    const rs = await recibos(recId);
    expect(rs.map((x) => [x.kind, x.method, Number(x.amountCents), x.status])).toEqual([
      ['PAYMENT', 'Pix', 93_850, 'ACTIVE'],
      ['WITHHOLDING', 'NONE', 3_000, 'ACTIVE'],
      ['WITHHOLDING', 'NONE', 1_500, 'ACTIVE'],
      ['WITHHOLDING', 'NONE', 1_000, 'ACTIVE'],
      ['WITHHOLDING', 'NONE', 650, 'ACTIVE'],
    ]);
    // Razão: o banco recebe só o líquido; cada tributo é D a conciliar / C clientes. Nada vira tarifa nem desconto.
    expect(await lancamento(rs[0].id)).toEqual([['1.1.1.01', 93_850, 0], ['1.1.2.03', 0, 93_850]]);
    expect(await lancamento(rs[1].id)).toEqual([['1.1.2.03', 0, 3_000], ['1.1.99.02', 3_000, 0]]);
    expect(await lancamento(rs[2].id)).toEqual([['1.1.2.03', 0, 1_500], ['1.1.99.01', 1_500, 0]]);
    expect(await prisma.journalEntry.count({ where: { userId: dono.id, sourceType: { in: ['provider.fee', 'bank.charge'] } } })).toBe(0);

    const tw = await prisma.taxWithholding.findMany({ where: { titleId: recId }, orderBy: { tributo: 'asc' } });
    expect(tw.map((t) => [t.tributo, t.direction, Number(t.amountCents)])).toEqual([
      ['COFINS', 'SUFFERED', 3_000], ['CSLL', 'SUFFERED', 1_000], ['IRRF', 'SUFFERED', 1_500], ['PIS', 'SUFFERED', 650],
    ]);

    const i = await item(itemId);
    expect(i).toMatchObject({ shortfallTreatment: 'WITHHOLDING', settlementId: rs[0].id });
    expect(i.statementLine.status).toBe('MATCHED');

    const ev = await prisma.auditEvent.findFirstOrThrow({ where: { scopeUserId: dono.id, eventType: 'bank_settlement.confirmed' }, orderBy: { seq: 'desc' } });
    const payload = JSON.parse(ev.payload) as Record<string, string>;
    expect(payload.withheldCents).toBe('6150');
    expect(Object.keys(payload).every((k) => PAYLOAD_ALLOWLIST['bank_settlement.confirmed'].includes(k))).toBe(true);
  }, PRAZO_LONGO);

  it('soma que não é a falta da linha ⇒ 400 withholding_mismatch sem efeito; sem retenção, a mesma linha é baixa parcial', async () => {
    const { recId, itemId } = await cenario();
    await recusado(await confirm(itemId, { withholdings: CHEIA.slice(0, 3) }), 'withholding_mismatch', itemId, recId); // falta PIS
    await recusado(await confirm(itemId, { withholdings: [...CHEIA.slice(0, 3), ret('PIS', 651)] }), 'withholding_mismatch', itemId, recId); // 1 centavo a mais

    const parcial = await confirm(itemId, { withholdings: [] });
    expect(parcial.status).toBe(200);
    expect(parcial.body.data.withholdings).toEqual([]);
    expect((await item(itemId)).shortfallTreatment).toBeNull();
    expect(await titulo(recId)).toEqual(['PARTIALLY_RECEIVED', 93_850]);
    expect(await prisma.taxWithholding.count({ where: { titleId: recId } })).toBe(0);
  }, PRAZO_LONGO);

  it('tributo repetido, junto com split, sem conta a conciliar ou fora do contrato ⇒ 400 e o item segue PENDING', async () => {
    const { recId, itemId } = await cenario();
    await recusado(await confirm(itemId, { withholdings: [ret('IRRF', 3_000), ret('IRRF', 3_150)] }), 'RETENCAO_TRIBUTO_REPETIDO', itemId, recId);
    await recusado(await confirm(itemId, { withholdings: CHEIA, split: { ibsCents: 1, cbsCents: 1, competencia: '2027-01' } }), 'withholding_with_split', itemId, recId);
    expect((await confirm(itemId, { withholdings: [ret('ISS', 6_150)] })).status).toBe(400); // ISS é dedução na emissão da NFS-e

    await perfilFiscal({ ...contas, pisCofinsRetencaoConciliarAccountId: null });
    await recusado(await confirm(itemId, { withholdings: CHEIA }), 'CONTA_RETENCAO_NAO_CONFIGURADA', itemId, recId);
    await perfilFiscal(contas);
    expect((await confirm(itemId, { withholdings: CHEIA })).status).toBe(200);
  }, PRAZO_LONGO);

  it('título a pagar ⇒ 400 withholding_not_allowed_payable', async () => {
    const p = await request(app)
      .post('/api/payables')
      .set(authHeader(dono))
      .send({ unitId: UNIT, supplierName: 'Fornecedor', documentNumber: 'NF-RP', description: 'x', issueDate: '2026-12-01', dueDate: '2026-12-15', amountCents: 100_000, expenseAccountId: conta['4.1'] });
    expect(p.status).toBe(201);
    const itemId = await itemDaLinha(-93_850, 'NF-RP');
    await recusado(await confirm(itemId, { withholdings: CHEIA }), 'withholding_not_allowed_payable', itemId);
  }, PRAZO_LONGO);

  it('outro dono não alcança o item (404) e nada é gravado', async () => {
    const { recId, itemId } = await cenario();
    expect((await confirm(itemId, { withholdings: CHEIA }, outro)).status).toBe(404);
    expect(await item(itemId)).toMatchObject({ status: 'PENDING', withholdingParts: [] });
    expect(await recibos(recId)).toHaveLength(0);
  }, PRAZO_LONGO);

  it('retry relê as partes gravadas: falha antes do recibo refaz com retenção; falha na conciliação não duplica', async () => {
    const { recId, itemId } = await cenario();
    const { ReceivableService } = await import('@/features/accounting/services/ReceivableService');
    const retry = () => request(app).post(`/api/bank-settlements/${itemId}/retry`).set(authHeader(dono)).send({ unitId: UNIT, method: 'Pix' });

    jest.spyOn(ReceivableService.prototype, 'registerReceipt').mockRejectedValueOnce(new ValidationError('falha antes do recibo'));
    expect((await confirm(itemId, { withholdings: CHEIA })).status).toBe(400);
    expect(await item(itemId)).toMatchObject({ status: 'FAILED', failedStep: 'SETTLE', settlementId: null, shortfallTreatment: 'WITHHOLDING' });
    expect(await recibos(recId)).toHaveLength(0);

    jest.spyOn(ReconciliationService.prototype, 'manualMatch').mockRejectedValueOnce(new ValidationError('falha na conciliação'));
    expect((await retry()).status).toBe(400);
    expect(await item(itemId)).toMatchObject({ status: 'FAILED', failedStep: 'MATCH' });
    expect(await recibos(recId)).toHaveLength(5);

    const ok = await retry();
    expect(ok.status).toBe(200);
    expect(ok.body.data.status).toBe('CONFIRMED');
    expect(ok.body.data.withholdings).toHaveLength(4);
    expect(await recibos(recId)).toHaveLength(5);
    expect(await titulo(recId)).toEqual(['RECEIVED', 100_000]);
  }, PRAZO_LONGO);

  it('estorno do recibo de caixa leva as retenções junto e reabre o título', async () => {
    const { recId, itemId } = await cenario();
    const res = await confirm(itemId, { withholdings: CHEIA });
    expect(res.status).toBe(200);
    // Linha conciliada trava o estorno: desfaz a conciliação antes, como em toda baixa do F7.
    const match = await prisma.reconciliationMatch.findFirstOrThrow({ where: { statementLineId: (await item(itemId)).statementLineId, unmatchedAt: null } });
    const undo = await request(app).post(`/api/accounting/reconciliation/matches/${match.id}/unmatch`).set(authHeader(dono)).send({ unitId: UNIT, reason: 'estorno' });
    expect(undo.status).toBe(200);
    const r = await request(app)
      .post(`/api/receivables/${recId}/settlements/${res.body.data.settlementId}/cancel`)
      .set(authHeader(dono))
      .send({ unitId: UNIT, reversalDate: '2026-12-20' });
    expect(r.status).toBe(200);
    expect((await titulo(recId))[1]).toBe(0);
    expect((await recibos(recId)).every((x) => x.status === 'CANCELLED')).toBe(true);
  }, PRAZO_LONGO);
});
