/**
 * BE-INCR-RETENCOES-FONTE PR-4 — a retenção SOFRIDA gravada no recebimento chega à apuração (F-RET-8 a).
 * Item 28: a prévia do PIS/Cofins (X8) sugere a soma do mês; o que o usuário informa prevalece e nada se grava sozinho.
 * Item 32: `EXPORT_RETENCOES`, a planilha do contador com as retenções FEITAS e SOFRIDAS de cada competência da janela.
 */
import request from 'supertest';
import prisma from '@/lib/prisma';
import { makeApp, pushTestSchema, authHeader, seedUnit } from '@test/helpers';

const app = makeApp();
const UNIT = 'unit-ret4';
type Quem = { id: string; username: string };
type Sugerida = { tributo: string; valorCents: string; ids: string[] };
let dono: Quem;
let cliente = '';
let revenueId = '';
let n = 0;

const conta = async (code: string, nature: string) =>
  (await prisma.account.findFirst({ where: { userId: dono.id, unitId: UNIT, code } })) ??
  prisma.account.create({ data: { userId: dono.id, unitId: UNIT, code, name: `Conta ${code}`, nature, acceptsEntries: true } });
/** Título de R$ 1.000,00 recebido no dia, com as retenções dadas; devolve o id do título. */
const receber = async (dia: string, withholdings: { tributo: string; amountCents: number }[]) => {
  n += 1;
  const t = await request(app).post('/api/receivables').set(authHeader(dono))
    .send({ unitId: UNIT, customerName: 'Cliente SA', counterpartyId: cliente, documentNumber: `NF-${n}`, description: 'serviço', issueDate: `${dia.slice(0, 7)}-01`, dueDate: dia, amountCents: 100_000, revenueAccountId: revenueId });
  expect(t.status).toBe(201);
  const id = t.body.data.id as string;
  const retido = withholdings.reduce((s, w) => s + w.amountCents, 0);
  const r = await request(app).post(`/api/receivables/${id}/settlements`).set(authHeader(dono))
    .send({ unitId: UNIT, method: 'Pix', receivedAt: dia, amountCents: 100_000 - retido, withholdings: withholdings.map((w) => ({ ...w, documento: 'COMP-1' })) });
  expect(r.status).toBe(201);
  return id;
};
const previa = async (periodo: string, retencoes: { tributo: string; valorCents: string }[] = []) => {
  const r = await request(app).post('/api/accounting/tax-assessments/pis-cofins/preview').set(authHeader(dono)).send({ unitId: UNIT, anoCalendario: 2026, periodo, retencoes });
  expect([r.status, r.body.message]).toEqual([200, undefined]);
  const d = r.body.data as { pis: { aPagarCents: string }; cofins: { aPagarCents: string }; avisos: string[]; retencoesSugeridas: Sugerida[] };
  return { aPagar: [Number(d.pis.aPagarCents), Number(d.cofins.aPagarCents)], sugeridas: d.retencoesSugeridas, divergencias: d.avisos.filter((a) => a.startsWith('RETENCAO_INFORMADA_DIVERGE')) };
};
describe('RETENCOES-FONTE PR-4 — retenção sofrida na prévia do PIS/Cofins (item 28)', () => {
  let titulos: string[] = [];

  beforeAll(async () => {
    pushTestSchema();
    dono = await prisma.user.create({ data: { name: 'ret4', username: 'ret4-dono', email: 'ret4@test.local', password: 'x', role: 'USER' } });
    const outro = await prisma.user.create({ data: { name: 'ret4b', username: 'ret4-outro', email: 'ret4b@test.local', password: 'x', role: 'USER' } });
    await seedUnit({ userId: dono.id, id: UNIT });
    for (const month of [11, 12]) await prisma.accountingPeriod.create({ data: { userId: dono.id, unitId: UNIT, year: 2026, month, status: 'OPEN', openedAt: new Date(), openedById: dono.id } });
    await request(app).get('/api/accounting/accounts').set(authHeader(dono)).query({ unitId: UNIT }); // plano padrão
    revenueId = (await conta('3.1', 'Revenue')).id;
    await conta('1.1.1.01', 'Asset');
    const contas = { retencaoConciliarAccountId: (await conta('1.1.99.01', 'Asset')).id, pisCofinsRetencaoConciliarAccountId: (await conta('1.1.99.02', 'Asset')).id };
    const empresa = await request(app).put('/api/accounting/company-fiscal-profile/2026').set(authHeader(dono)).send({ unitId: UNIT, regime: 'REAL', ecf: { indAliqCsll: '1', indRecReceita: '2' } });
    const unidade = await request(app).put('/api/accounting/fiscal-profile').set(authHeader(dono))
      .send({ unitId: UNIT, regimeTributario: 'REAL', icmsContribuinte: false, pisCofinsRegime: 'NAO_CUMULATIVO', ...contas });
    const c = await request(app).post('/api/counterparties').set(authHeader(dono)).send({ unitId: UNIT, type: 'CUSTOMER', name: 'Cliente SA', taxId: '11222333000181', regimeTributario: 'REAL' });
    expect([empresa.status, unidade.status, c.status]).toEqual([200, 200, 201]);
    cliente = c.body.data.id;

    titulos = [
      await receber('2026-12-10', [{ tributo: 'PIS', amountCents: 650 }, { tributo: 'COFINS', amountCents: 3_000 }, { tributo: 'IRRF', amountCents: 1_500 }]),
      await receber('2026-12-15', [{ tributo: 'PIS', amountCents: 325 }]),
    ];
    // Recebido e estornado em dezembro: não sobra retenção nenhuma para sugerir.
    const estornado = await receber('2026-12-16', [{ tributo: 'PIS', amountCents: 650 }]);
    const caixa = await prisma.receivableReceipt.findFirstOrThrow({ where: { receivableId: estornado, kind: 'PAYMENT' } });
    expect((await request(app).post(`/api/receivables/${estornado}/settlements/${caixa.id}/cancel`).set(authHeader(dono)).send({ unitId: UNIT, reversalDate: '2026-12-17' })).status).toBe(200);
    // Intrusos no mesmo mês: retenção FEITA, de outra unidade e de outro dono.
    const { id: _id, ...linha } = await prisma.taxWithholding.findFirstOrThrow({ where: { titleId: titulos[0], tributo: 'PIS' } });
    await prisma.taxWithholding.createMany({ data: [{ ...linha, direction: 'MADE' }, { ...linha, unitId: 'outra-unidade' }, { ...linha, userId: outro.id }] });
  }, 180000);

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('sem retenção informada, sugere a soma do mês por tributo, com os ids, e não mexe no valor a pagar', async () => {
    const ids = async (tributo: string) => (await prisma.taxWithholding.findMany({ where: { userId: dono.id, unitId: UNIT, direction: 'SUFFERED', tributo, titleId: { in: titulos } }, select: { id: true } })).map((x) => x.id).sort();
    const p = await previa('M12');
    expect(p.sugeridas.map((s) => ({ ...s, ids: [...s.ids].sort() }))).toEqual([
      { tributo: 'PIS', valorCents: '975', ids: await ids('PIS') },
      { tributo: 'COFINS', valorCents: '3000', ids: await ids('COFINS') },
    ]);
    expect(p.divergencias).toEqual([]);
    // Três serviços de R$ 1.000,00: 1,65% e 7,6% cheios, sem abater a sugestão.
    expect(p.aPagar).toEqual([4_950, 22_800]);
    expect(await prisma.taxAssessment.count()).toBe(0);
  });

  it('informado igual à soma: abate, sem aviso e sem sugestão', async () => {
    const p = await previa('M12', [{ tributo: 'PIS', valorCents: '650' }, { tributo: 'PIS', valorCents: '325' }, { tributo: 'COFINS', valorCents: '3000' }]);
    expect(p).toEqual({ aPagar: [3_975, 19_800], sugeridas: [], divergencias: [] });
  });

  it('informado diferente da soma: o informado prevalece e o aviso diz os dois valores por tributo', async () => {
    const p = await previa('M12', [{ tributo: 'PIS', valorCents: '1000' }]);
    expect(p.aPagar).toEqual([3_950, 22_800]);
    expect(p.sugeridas).toEqual([]);
    expect(p.divergencias).toHaveLength(2);
    expect(p.divergencias[0]).toMatch(/PIS.*10,00.*9,75/);
    expect(p.divergencias[1]).toMatch(/COFINS.*0,00.*30,00/);
  });

  it('mês sem retenção: nada a sugerir', async () => {
    expect(await previa('M11')).toMatchObject({ sugeridas: [], divergencias: [] });
  });
});

describe('RETENCOES-FONTE PR-4 — EXPORT_RETENCOES no pacote do contador (item 32)', () => {
  const exportar = (body: Record<string, unknown>, quem: Quem = dono) =>
    request(app).post('/api/accounting/data-exchange/exports').set(authHeader(quem)).send({ kind: 'EXPORT_RETENCOES', format: 'csv', unitId: UNIT, ...body });
  const baixar = async (jobId: string) => {
    const file = await request(app).get(`/api/accounting/data-exchange/jobs/${jobId}/download`).query({ unitId: UNIT }).set(authHeader(dono));
    expect(file.status).toBe(200);
    return String(file.text).replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.length > 0);
  };

  beforeAll(async () => {
    // Uma retenção FEITA de verdade em novembro: IRRF de 1,5% sobre R$ 2.000,00, no reconhecimento do título a pagar.
    const despesa = await conta('4.1', 'Expense');
    const irrf = await prisma.account.findFirstOrThrow({ where: { userId: dono.id, unitId: UNIT, code: '2.1.7.03' } });
    const fp = await request(app).put('/api/accounting/fiscal-profile').set(authHeader(dono)).send({
      unitId: UNIT, regimeTributario: 'REAL', icmsContribuinte: false, pisCofinsRegime: 'NAO_CUMULATIVO', retencaoIrrfRecolherAccountId: irrf.id,
      retencaoConciliarAccountId: (await conta('1.1.99.01', 'Asset')).id, pisCofinsRetencaoConciliarAccountId: (await conta('1.1.99.02', 'Asset')).id,
    });
    const f = await request(app).post('/api/counterparties').set(authHeader(dono)).send({ unitId: UNIT, type: 'SUPPLIER', name: 'Fisio Ltda', taxId: '45997418000153', regimeTributario: 'PRESUMIDO' });
    const perfil = await request(app).post('/api/accounting/withholding-profiles').set(authHeader(dono)).send({
      unitId: UNIT, counterpartyId: f.body.data.id, irrf: true, csrf: false, inss: false, issRetido: false, fonte: 'RIR/2018 art. 714 § 1º', vigenteDesde: '2026-01-01',
      naturezaServico: 'SERVICO_PROFISSIONAL', natRend: '15022',
    });
    const t = await request(app).post('/api/payables').set(authHeader(dono)).send({
      unitId: UNIT, supplierName: 'Fisio Ltda', counterpartyId: f.body.data.id, documentNumber: 'NF-F1', description: 'serviço', issueDate: '2026-11-05', dueDate: '2026-11-05',
      amountCents: 200_000, expenseAccountId: despesa.id,
    });
    expect([fp.status, f.status, perfil.status, t.status]).toEqual([200, 201, 201, 201]);
  });

  it('janela obrigatória', async () => {
    expect((await exportar({})).status).toBe(400);
  });

  it('traz as feitas e as sofridas de cada competência, com os totais na linha-meta, e só do escopo', async () => {
    // As cópias do teste do item 28 (FEITA em dezembro com o id de um título a receber) saem para não poluir a planilha.
    await prisma.taxWithholding.deleteMany({ where: { userId: dono.id, unitId: UNIT, direction: 'MADE', competencia: '2026-12' } });
    const res = await exportar({ periodStart: '2026-11-01', periodEnd: '2026-12-31' });
    expect([res.status, res.body.message]).toEqual([201, undefined]);
    const lines = await baixar(res.body.data.id);
    expect(lines[0]).toMatch(/^# kind=EXPORT_RETENCOES; periodStart=2026-11-01; periodEnd=2026-12-31; feitasCents=3000; sofridasCents=5475; geradoEm=/);
    expect(lines[1]).toBe('competencia,direcao,tributo,codigoReceita,natRend,contraparte,comprovante,titulo,data,brutoCents,baseCents,valorCents,dispensa');
    expect(lines.slice(2)).toEqual([
      '2026-11,FEITA,IRRF,170806,15022,Fisio Ltda,,NF-F1,2026-11-05,200000,200000,3000,',
      '2026-12,SOFRIDA,COFINS,,,Cliente SA,COMP-1,NF-1,2026-12-10,,,3000,',
      '2026-12,SOFRIDA,IRRF,,,Cliente SA,COMP-1,NF-1,2026-12-10,,,1500,',
      '2026-12,SOFRIDA,PIS,,,Cliente SA,COMP-1,NF-1,2026-12-10,,,650,',
      '2026-12,SOFRIDA,PIS,,,Cliente SA,COMP-1,NF-2,2026-12-15,,,325,',
    ]);
    // CNPJ/CPF da contraparte não vai para a planilha (PII só na rota de linhas).
    expect(lines.join()).not.toMatch(/45997418000153|11222333000181/);
  });

  it('outro dono não exporta a unidade alheia', async () => {
    const outro = await prisma.user.findFirstOrThrow({ where: { username: 'ret4-outro' } });
    const r = await exportar({ periodStart: '2026-11-01', periodEnd: '2026-12-31' }, outro);
    expect([403, 404]).toContain(r.status);
  });
});
