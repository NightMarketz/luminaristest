/**
 * BE-INCR-RETENCOES-FONTE PR-3, item 24 (invariantes 1, 3, 9 e 10): recebimento com retenção SOFRIDA, ponta a ponta por HTTP.
 * O cliente paga o líquido; cada tributo retido vira uma baixa sem caixa contra "retenções a conciliar" (F-RET-14 a).
 */
import request from 'supertest';
import prisma from '@/lib/prisma';
import { PostingService } from '@/features/accounting/services/PostingService';
import { makeApp, pushTestSchema, authHeader, seedUnit } from '@test/helpers';

const app = makeApp();
const UNIT = 'unit-ret3';
const CNPJ = '11222333000181';

let dono: { id: string; username: string };
let outro: { id: string; username: string };
let revenueId: string;
let cliente: string;
let n = 0;
// Vários pedidos HTTP em sequência: com a máquina cheia passam dos 5 s padrão do jest.
const PRAZO_LONGO = 30_000;

const criarConta = async (code: string, nature: string) =>
  (await prisma.account.findFirst({ where: { userId: dono.id, unitId: UNIT, code } })) ??
  prisma.account.create({ data: { userId: dono.id, unitId: UNIT, code, name: `Conta ${code}`, nature, acceptsEntries: true } });
const perfilFiscal = async (contas: Record<string, string | null>) => {
  const r = await request(app)
    .put('/api/accounting/fiscal-profile')
    .set(authHeader(dono))
    .send({ unitId: UNIT, regimeTributario: 'REAL', icmsContribuinte: false, pisCofinsRegime: 'NAO_CUMULATIVO', ...contas });
  expect(r.status).toBe(200);
};
const criarTitulo = async (amountCents: number, issueDate: string) => {
  n += 1;
  const r = await request(app)
    .post('/api/receivables')
    .set(authHeader(dono))
    .send({ unitId: UNIT, customerName: 'Cliente SA', counterpartyId: cliente, documentNumber: `NF-${n}`, description: 'serviço', issueDate, dueDate: issueDate, amountCents, revenueAccountId: revenueId });
  expect(r.status).toBe(201);
  return r.body.data.id as string;
};
const ret = (tributo: string, amountCents: number) => ({ tributo, amountCents, documento: 'COMP-1' });
const CHEIA = [ret('IRRF', 1_500), ret('CSLL', 1_000), ret('COFINS', 3_000), ret('PIS', 650)];
const receber = (id: string, amountCents: number, receivedAt: string, withholdings?: unknown[], quem = dono) =>
  request(app).post(`/api/receivables/${id}/settlements`).set(authHeader(quem)).send({ unitId: UNIT, method: 'Pix', receivedAt, amountCents, ...(withholdings ? { withholdings } : {}) });
const estornar = (id: string, receiptId: string, reversalDate: string) =>
  request(app).post(`/api/receivables/${id}/settlements/${receiptId}/cancel`).set(authHeader(dono)).send({ unitId: UNIT, reversalDate });
const reconciliar = async () => {
  const r = await request(app).post('/api/receivables/reconcile').set(authHeader(dono)).send({ unitId: UNIT });
  expect(r.status).toBe(200);
};
const titulo = async (id: string) => {
  const t = await prisma.receivable.findUniqueOrThrow({ where: { id } });
  return [t.status, Number(t.receivedCents)];
};
const recibos = (receivableId: string) => prisma.receivableReceipt.findMany({ where: { receivableId }, orderBy: { amountCents: 'desc' } });
const retencoes = (titleId: string) => prisma.taxWithholding.findMany({ where: { titleId }, orderBy: { tributo: 'asc' } });
const lancamento = async (sourceId: string) => {
  const es = await prisma.journalEntry.findMany({ where: { userId: dono.id, sourceType: 'ar.receipt', sourceId }, include: { postings: { include: { account: true } } } });
  return es.map((e) => e.postings.map((p) => [p.account.code, Number(p.debitCents), Number(p.creditCents)]).sort());
};
/** Saldo (débito − crédito) de uma conta, todos os lançamentos e estornos. */
const saldo = async (code: string) => {
  const s = await prisma.posting.aggregate({ where: { account: { userId: dono.id, unitId: UNIT, code } }, _sum: { debitCents: true, creditCents: true } });
  return Number(s._sum.debitCents ?? 0) - Number(s._sum.creditCents ?? 0);
};
const saldos = async () => [await saldo('1.1.99.01'), await saldo('1.1.99.02'), await saldo('1.1.2.03')];

type Sofrida = { tributo: string; totalCents: string; linhas: number; documentos: { receivableId: string; recebimento: string; estorno: string | null; amountCents: string }[] };
const resumo = async (competencia: string, u = dono) => {
  const r = await request(app).get('/api/accounting/withholdings/summary').set(authHeader(u)).query({ unitId: UNIT, competencia });
  return { status: r.status, sofridas: r.body.data?.sofridas as Sofrida[] };
};
/** As linhas do resumo do mês que são deste título: [tributo, centavos, recebimento, estorno]. */
const doTitulo = async (competencia: string, id: string) =>
  (await resumo(competencia)).sofridas.flatMap((s) => s.documentos.filter((d) => d.receivableId === id).map((d) => [s.tributo, d.amountCents, d.recebimento, d.estorno]));

describe('RETENCOES-FONTE PR-3 — recebimento com retenção sofrida (item 24)', () => {
  let contas: Record<string, string>;

  beforeAll(async () => {
    pushTestSchema();
    dono = await prisma.user.create({ data: { name: 'ret3', username: 'ret3-dono', email: 'ret3@test.local', password: 'x', role: 'USER' } });
    outro = await prisma.user.create({ data: { name: 'ret3b', username: 'ret3-outro', email: 'ret3b@test.local', password: 'x', role: 'USER' } });
    await seedUnit({ userId: dono.id, id: UNIT });
    for (const [year, month] of [[2026, 11], [2026, 12], [2027, 1]]) {
      await prisma.accountingPeriod.create({ data: { userId: dono.id, unitId: UNIT, year, month, status: 'OPEN', openedAt: new Date(), openedById: dono.id } });
    }
    await request(app).get('/api/accounting/accounts').set(authHeader(dono)).query({ unitId: UNIT }); // plano padrão
    revenueId = (await criarConta('3.1', 'Revenue')).id;
    await criarConta('1.1.1.01', 'Asset');
    contas = {
      retencaoConciliarAccountId: (await criarConta('1.1.99.01', 'Asset')).id,
      pisCofinsRetencaoConciliarAccountId: (await criarConta('1.1.99.02', 'Asset')).id,
    };
    for (const ano of [2026, 2027]) {
      const r = await request(app).put(`/api/accounting/company-fiscal-profile/${ano}`).set(authHeader(dono)).send({ unitId: UNIT, regime: 'REAL', ecf: { indAliqCsll: '1', indRecReceita: '2' } });
      expect([ano, r.status]).toEqual([ano, 200]);
    }
    await perfilFiscal(contas);
    const c = await request(app).post('/api/counterparties').set(authHeader(dono)).send({ unitId: UNIT, type: 'CUSTOMER', name: 'Cliente SA', taxId: CNPJ, regimeTributario: 'REAL' });
    expect(c.status).toBe(201);
    cliente = c.body.data.id;
    const p = await request(app).post('/api/accounting/withholding-profiles').set(authHeader(dono)).send({
      unitId: UNIT, counterpartyId: cliente, naturezaServico: 'SERVICO_PROFISSIONAL', natRend: '15022', irrf: true, csrf: true, inss: false, issRetido: false,
      fonte: 'RIR/2018 art. 714 § 1º', vigenteDesde: '2026-01-01',
    });
    expect(p.status).toBe(201);
  }, 180000);

  afterEach(() => jest.restoreAllMocks());
  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('título de R$ 1.000,00 recebido com R$ 938,50 + IRRF R$ 15,00 + CSRF R$ 46,50 fecha; razão, subrazão e auditoria batem', async () => {
    const id = await criarTitulo(100_000, '2026-12-01');
    const antes = await saldos();
    const r = await receber(id, 93_850, '2026-12-15', CHEIA);
    expect(r.status).toBe(201);
    expect(await titulo(id)).toEqual(['RECEIVED', 100_000]);

    const rs = await recibos(id);
    expect(rs.map((x) => [x.kind, x.method, Number(x.amountCents), x.status])).toEqual([
      ['PAYMENT', 'Pix', 93_850, 'ACTIVE'],
      ['WITHHOLDING', 'NONE', 3_000, 'ACTIVE'],
      ['WITHHOLDING', 'NONE', 1_500, 'ACTIVE'],
      ['WITHHOLDING', 'NONE', 1_000, 'ACTIVE'],
      ['WITHHOLDING', 'NONE', 650, 'ACTIVE'],
    ]);
    expect(await lancamento(rs[1].id)).toEqual([[['1.1.2.03', 0, 3_000], ['1.1.99.02', 3_000, 0]]]); // COFINS
    expect(await lancamento(rs[2].id)).toEqual([[['1.1.2.03', 0, 1_500], ['1.1.99.01', 1_500, 0]]]); // IRRF
    // Invariante 12 (metade do item 24): transitórias = Σ retido; o cliente saiu inteiro de Clientes a Receber.
    const depois = await saldos();
    expect(depois.map((v, i) => v - antes[i])).toEqual([2_500, 3_650, -100_000]);

    const tws = await retencoes(id);
    expect(tws.map((t) => [t.tributo, t.aliquotaBp, Number(t.brutoCents), Number(t.amountCents), t.competencia])).toEqual([
      ['COFINS', 300, 100_000, 3_000, '2026-12'],
      ['CSLL', 100, 100_000, 1_000, '2026-12'],
      ['IRRF', 150, 100_000, 1_500, '2026-12'],
      ['PIS', 65, 100_000, 650, '2026-12'],
    ]);
    for (const t of tws) {
      expect([t.direction, t.event, t.titleType, t.originSettlementId, t.documentoNumero, t.status]).toEqual(['SUFFERED', 'SETTLEMENT', 'RECEIVABLE', rs[0].id, 'COMP-1', 'ACTIVE']);
      expect(t.parametrosSha256).toMatch(/^[0-9a-f]{64}$/);
      expect(t.entryId).toBe(rs.find((x) => x.id === t.settlementId)!.entryId);
      expect(t.entryId).toBeTruthy();
    }
    const evs = await prisma.auditEvent.findMany({ where: { eventType: 'ar.withholding.recorded', targetId: id } });
    expect(evs).toHaveLength(4);
    expect(evs.some((e) => e.payload.includes(CNPJ))).toBe(false);
  }, PRAZO_LONGO);

  it('recebimento parcial com retenção abate caixa + retido e deixa o resto em aberto', async () => {
    const id = await criarTitulo(100_000, '2026-12-01');
    expect((await receber(id, 49_250, '2026-12-15', [ret('IRRF', 750)])).status).toBe(201);
    expect(await titulo(id)).toEqual(['PARTIALLY_RECEIVED', 50_000]);
    expect((await receber(id, 50_000, '2026-12-16')).status).toBe(201); // sem retenção: caminho antigo
    expect(await titulo(id)).toEqual(['RECEIVED', 100_000]);
  });

  it('virada de 2027: em 31/12/2026 valem CSLL, COFINS e PIS; em 01/01/2027 só a CSLL', async () => {
    const dez = await criarTitulo(100_000, '2026-12-01');
    expect((await receber(dez, 95_350, '2026-12-31', [ret('CSLL', 1_000), ret('COFINS', 3_000), ret('PIS', 650)])).status).toBe(201);
    expect(await titulo(dez)).toEqual(['RECEIVED', 100_000]);

    const jan = await criarTitulo(100_000, '2026-12-01');
    for (const t of ['PIS', 'COFINS']) {
      const r = await receber(jan, 95_000, '2027-01-01', [ret('CSLL', 1_000), ret(t, 650)]);
      expect([t, r.status, JSON.stringify(r.body).includes('RETENCAO_SEM_PARAMETRO_VIGENTE')]).toEqual([t, 400, true]);
    }
    expect([await titulo(jan), (await recibos(jan)).length]).toEqual([['OPEN', 0], 0]);
    expect((await receber(jan, 99_000, '2027-01-01', [ret('CSLL', 1_000)])).status).toBe(201);
    expect(await titulo(jan)).toEqual(['RECEIVED', 100_000]);
    expect((await retencoes(jan)).map((t) => [t.tributo, t.aliquotaBp, t.competencia])).toEqual([['CSLL', 100, '2027-01']]);
  }, PRAZO_LONGO);

  it('recusas não gravam nada: ISS, tributo repetido, soma acima do saldo, documento vazio, conta ausente e outro dono', async () => {
    const id = await criarTitulo(100_000, '2026-12-01');
    const casos: [string, unknown[], string][] = [
      ['ISS', [ret('ISS', 2_000)], 'withholdings'],
      ['repetido', [ret('IRRF', 700), ret('IRRF', 800)], 'RETENCAO_TRIBUTO_REPETIDO'],
      ['acima do saldo', [ret('IRRF', 6_151)], 'excede'],
      ['documento', [{ ...ret('IRRF', 1_500), documento: ' ' }], 'withholdings'],
    ];
    for (const [nome, ws, trecho] of casos) {
      const r = await receber(id, 93_850, '2026-12-15', ws);
      expect([nome, r.status, JSON.stringify(r.body).includes(trecho)]).toEqual([nome, 400, true]);
    }
    expect((await receber(id, 93_850, '2026-12-15', CHEIA, outro)).status).toBe(404);

    await perfilFiscal({ ...contas, pisCofinsRetencaoConciliarAccountId: null });
    const semConta = await receber(id, 93_850, '2026-12-15', CHEIA);
    await perfilFiscal(contas);
    expect([semConta.status, JSON.stringify(semConta.body).includes('CONTA_RETENCAO_NAO_CONFIGURADA')]).toEqual([400, true]);
    expect([await titulo(id), (await recibos(id)).length, (await retencoes(id)).length]).toEqual([['OPEN', 0], 0, 0]);
  });

  it('estorno desfaz o conjunto; a baixa da retenção sozinha não se estorna', async () => {
    const id = await criarTitulo(100_000, '2026-12-01');
    const antes = await saldos();
    expect((await receber(id, 93_850, '2026-12-15', CHEIA)).status).toBe(201);
    const [caixa, baixa] = await recibos(id);
    const so = await estornar(id, baixa.id, '2026-12-20');
    expect([so.status, JSON.stringify(so.body).includes('RETENCAO_ESTORNO_PELA_ORIGEM')]).toEqual([400, true]);
    expect(await titulo(id)).toEqual(['RECEIVED', 100_000]);

    expect((await estornar(id, caixa.id, '2026-12-20')).status).toBe(200);
    expect((await estornar(id, caixa.id, '2026-12-20')).status).toBe(200); // repetir é inócuo
    expect(await titulo(id)).toEqual(['OPEN', 0]);
    expect((await recibos(id)).every((x) => x.status === 'CANCELLED')).toBe(true);
    expect((await retencoes(id)).every((x) => x.status === 'REVERSED')).toBe(true);
    expect(await saldos()).toEqual(antes);
    expect(await prisma.auditEvent.count({ where: { eventType: 'ar.withholding.reversed', targetId: id } })).toBe(4);
    expect((await receber(id, 93_850, '2026-12-21', CHEIA)).status).toBe(201); // o título volta a receber
    expect(await titulo(id)).toEqual(['RECEIVED', 100_000]);
  }, PRAZO_LONGO);

  it('falha ANTES do razão desfaz tudo: nem recibo, nem retenção, nem saldo preso', async () => {
    const id = await criarTitulo(100_000, '2026-12-01');
    jest.spyOn(PostingService.prototype, 'postEntry').mockRejectedValueOnce(new Error('queda'));
    expect((await receber(id, 93_850, '2026-12-15', CHEIA)).status).toBe(500);
    expect(await titulo(id)).toEqual(['OPEN', 0]);
    expect((await recibos(id)).every((x) => x.status === 'CANCELLED')).toBe(true);
    expect((await retencoes(id)).every((x) => x.status === 'REVERSED')).toBe(true);
  });

  it('item 24: crash entre o recibo e as retenções fica RECEIVING e o reconcile completa uma vez só', async () => {
    const id = await criarTitulo(100_000, '2026-12-01');
    const antes = await saldos();
    const original = PostingService.prototype.postEntry;
    let chamadas = 0;
    jest.spyOn(PostingService.prototype, 'postEntry').mockImplementation(function (this: PostingService, ...a) {
      chamadas += 1;
      return chamadas === 3 ? Promise.reject(new Error('queda')) : original.apply(this, a); // caixa e 1 retenção entram
    });
    expect((await receber(id, 93_850, '2026-12-15', CHEIA)).status).toBe(500);
    jest.restoreAllMocks();
    expect(await titulo(id)).toEqual(['RECEIVING', 100_000]);
    const [caixa] = await recibos(id);
    const cedo = await estornar(id, caixa.id, '2026-12-20'); // em trânsito: não estorna pela metade
    expect([cedo.status, JSON.stringify(cedo.body).includes('RECEBIMENTO_EM_ANDAMENTO')]).toEqual([409, true]);

    await reconciliar();
    expect(await titulo(id)).toEqual(['RECEIVED', 100_000]);
    const depois = await saldos();
    expect(depois.map((v, i) => v - antes[i])).toEqual([2_500, 3_650, -100_000]);
    const tws = await retencoes(id);
    const porId = new Map((await recibos(id)).map((x) => [x.id, x.entryId]));
    expect(tws.every((t) => t.entryId !== null && t.entryId === porId.get(t.settlementId!))).toBe(true);
    await reconciliar();
    expect(await saldos()).toEqual(depois);
  }, PRAZO_LONGO);

  it('item 27: o resumo do mês soma as sofridas por tributo com os comprovantes; estorno no mesmo mês zera, outro mês e outro dono ficam fora', async () => {
    const nf = await criarTitulo(100_000, '2026-11-02');
    expect((await receber(nf, 98_500, '2026-11-10', [ret('IRRF', 1_500)])).status).toBe(201);
    const b = await criarTitulo(100_000, '2026-11-02');
    expect((await receber(b, 49_250, '2026-11-20', [ret('IRRF', 750)])).status).toBe(201);
    const c = await criarTitulo(100_000, '2026-11-02');
    expect((await receber(c, 99_000, '2026-11-21', [ret('CSLL', 1_000)])).status).toBe(201);
    const docs = await resumo('2026-11');
    const numero = async (id: string) => (await prisma.receivable.findUniqueOrThrow({ where: { id } })).documentNumber;
    const linha = async (id: string, recebimento: string, amountCents: string) =>
      ({ documento: 'COMP-1', cliente: 'Cliente SA', titulo: await numero(id), receivableId: id, recebimento, estorno: null, amountCents });
    expect(docs).toEqual({
      status: 200,
      sofridas: [
        { tributo: 'CSLL', totalCents: '1000', linhas: 1, documentos: [await linha(c, '2026-11-21', '1000')] },
        { tributo: 'IRRF', totalCents: '2250', linhas: 2, documentos: [await linha(nf, '2026-11-10', '1500'), await linha(b, '2026-11-20', '750')] },
      ],
    });

    const [caixa] = await recibos(c);
    expect((await estornar(c, caixa.id, '2026-11-25')).status).toBe(200);
    // Como no razão: o recebimento e o estorno dele aparecem, e o total do mês é zero.
    expect((await resumo('2026-11')).sofridas.map((s) => [s.tributo, s.totalCents, s.linhas])).toEqual([['CSLL', '0', 2], ['IRRF', '2250', 2]]);
    expect(await doTitulo('2026-11', c)).toEqual([['CSLL', '1000', '2026-11-21', null], ['CSLL', '-1000', '2026-11-21', '2026-11-25']]);
    expect((await resumo('2026-10')).sofridas).toEqual([]);
    expect((await resumo('2026-11', outro)).status).toBe(404);
  }, PRAZO_LONGO);

  it('item 27 (dono, 18/12: "Igual à contabilidade"): estorno em mês seguinte fica negativo no mês dele; o mês do recebimento não muda', async () => {
    const id = await criarTitulo(100_000, '2026-11-02');
    expect((await receber(id, 93_850, '2026-11-15', CHEIA)).status).toBe(201);
    const novembro = await resumo('2026-11');
    const recebido = [['COFINS', '3000', '2026-11-15', null], ['CSLL', '1000', '2026-11-15', null], ['IRRF', '1500', '2026-11-15', null], ['PIS', '650', '2026-11-15', null]];

    const [caixa] = await recibos(id);
    expect((await estornar(id, caixa.id, '2026-12-05')).status).toBe(200);
    expect(await resumo('2026-11')).toEqual(novembro);
    expect(await doTitulo('2026-11', id)).toEqual(recebido);
    expect(await doTitulo('2026-12', id)).toEqual(recebido.map(([t, v, dia]) => [t, `-${v}`, dia, '2026-12-05']));
    expect(await doTitulo('2027-01', id)).toEqual([]);
  }, PRAZO_LONGO);

  it('item 24: crash no meio do estorno, o reconcile estorna as retenções que faltaram e reabre o título', async () => {
    const id = await criarTitulo(100_000, '2026-12-01');
    const antes = await saldos();
    expect((await receber(id, 93_850, '2026-12-15', CHEIA)).status).toBe(201);
    const rs = await recibos(id);
    const original = PostingService.prototype.reverseEntry;
    let chamadas = 0;
    jest.spyOn(PostingService.prototype, 'reverseEntry').mockImplementation(function (this: PostingService, ...a) {
      chamadas += 1;
      return chamadas === 3 ? Promise.reject(new Error('queda')) : original.apply(this, a);
    });
    expect((await estornar(id, rs[0].id, '2026-12-20')).status).toBe(500);
    jest.restoreAllMocks();

    await reconciliar();
    expect(await titulo(id)).toEqual(['OPEN', 0]);
    expect(await saldos()).toEqual(antes);
    expect((await retencoes(id)).every((x) => x.status === 'REVERSED')).toBe(true);
    const estornos = await prisma.journalEntry.findMany({ where: { reverses: { id: { in: rs.map((x) => x.entryId!) } } } });
    expect(estornos.map((e) => e.date.toISOString().slice(0, 10))).toEqual(Array(5).fill('2026-12-20')); // a data pedida, não a de hoje
    await reconciliar();
    expect(await saldos()).toEqual(antes);
  }, PRAZO_LONGO);

  it('L-20261217-011304-1009: estorno interrompido e repetido com OUTRA data mantém a data do primeiro estorno gravado', async () => {
    const id = await criarTitulo(100_000, '2026-12-01');
    const antes = await saldos();
    expect((await receber(id, 93_850, '2026-12-15', CHEIA)).status).toBe(201);
    const rs = await recibos(id);
    const original = PostingService.prototype.reverseEntry;
    let chamadas = 0;
    jest.spyOn(PostingService.prototype, 'reverseEntry').mockImplementation(function (this: PostingService, ...a) {
      chamadas += 1;
      return chamadas === 3 ? Promise.reject(new Error('queda')) : original.apply(this, a); // caixa e 1 retenção saem
    });
    expect((await estornar(id, rs[0].id, '2026-12-20')).status).toBe(500);
    jest.restoreAllMocks();

    expect((await estornar(id, rs[0].id, '2027-01-10')).status).toBe(200);

    const estornos = await prisma.journalEntry.findMany({ where: { reverses: { id: { in: rs.map((x) => x.entryId!) } } } });
    expect(estornos.map((e) => e.date.toISOString().slice(0, 10))).toEqual(Array(5).fill('2026-12-20'));
    expect(await saldos()).toEqual(antes);
  }, PRAZO_LONGO);

  it('item 27: retenção FEITA e linha de outra unidade ou de outro dono não entram no resumo, nem como recebimento nem como estorno', async () => {
    const [ativo, estornado, falhou] = [await criarTitulo(100_000, '2026-12-01'), await criarTitulo(100_000, '2026-12-01'), await criarTitulo(100_000, '2026-12-01')];
    for (const id of [ativo, estornado]) expect((await receber(id, 98_500, '2026-12-10', [ret('IRRF', 1_500)])).status).toBe(201);
    expect((await estornar(estornado, (await recibos(estornado))[0].id, '2026-12-11')).status).toBe(200);
    jest.spyOn(PostingService.prototype, 'postEntry').mockRejectedValueOnce(new Error('queda')); // REVERSED sem lançamento
    expect((await receber(falhou, 98_500, '2026-12-10', [ret('IRRF', 1_500)])).status).toBe(500);
    const antes = await resumo('2026-12');
    expect([(await doTitulo('2026-12', ativo)).length, (await doTitulo('2026-12', estornado)).length, (await doTitulo('2026-12', falhou)).length]).toEqual([1, 2, 0]);

    const linhas = [...(await retencoes(ativo)), ...(await retencoes(estornado)), ...(await retencoes(falhou))];
    expect(linhas.map((l) => l.status)).toEqual(['ACTIVE', 'REVERSED', 'REVERSED']);
    const intrusos: { userId?: string; unitId?: string; direction?: string }[] = [{ direction: 'MADE' }, { unitId: 'outra-unidade' }, { userId: outro.id }];
    for (const troca of intrusos) {
      for (const { id: _id, ...l } of linhas) await prisma.taxWithholding.create({ data: { ...l, ...troca } });
      if (troca.direction) continue;
      // O lançamento alheio com a mesma origem não estorna a linha ativa daqui nem ressuscita a que falhou.
      const dono2 = { userId: troca.userId ?? dono.id, unitId: troca.unitId ?? UNIT };
      for (const l of [linhas[0], linhas[2]]) {
        const estorno = await prisma.journalEntry.create({ data: { ...dono2, date: new Date('2026-12-12'), description: 'x', status: 'Posted', sourceType: 'reversal', sourceId: `x-${l.id}` } });
        await prisma.journalEntry.create({ data: { ...dono2, date: new Date('2026-12-10'), description: 'x', status: 'Reversed', sourceType: 'ar.receipt', sourceId: l.settlementId, reversedById: estorno.id } });
      }
    }
    expect(await resumo('2026-12')).toEqual(antes);
  }, PRAZO_LONGO);

  // Roda por último: vale para tudo o que os casos acima gravaram (estornos, quedas no meio e recebimentos que nem chegaram ao razão).
  it('item 27: em cada mês, o resumo é igual ao movimento das contas de retenção no razão', async () => {
    const movimento = async (code: string, ini: string, fim: string) => {
      const s = await prisma.posting.aggregate({
        where: { account: { userId: dono.id, unitId: UNIT, code }, entry: { date: { gte: new Date(ini), lt: new Date(fim) } } },
        _sum: { debitCents: true, creditCents: true },
      });
      return Number(s._sum.debitCents ?? 0) - Number(s._sum.creditCents ?? 0);
    };
    for (const [mes, fim] of [['2026-11', '2026-12-01'], ['2026-12', '2027-01-01'], ['2027-01', '2027-02-01']]) {
      const total = new Map((await resumo(mes)).sofridas.map((s) => [s.tributo, Number(s.totalCents)]));
      const soma = (...ts: string[]) => ts.reduce((a, t) => a + (total.get(t) ?? 0), 0);
      const razao = [await movimento('1.1.99.01', `${mes}-01`, fim), await movimento('1.1.99.02', `${mes}-01`, fim)];
      expect([mes, soma('IRRF', 'CSLL'), soma('PIS', 'COFINS')]).toEqual([mes, ...razao]);
      expect([mes, razao.some((v) => v !== 0)]).toEqual([mes, true]);
    }
  });
});
