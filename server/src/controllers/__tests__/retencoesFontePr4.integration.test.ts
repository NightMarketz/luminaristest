/**
 * BE-INCR-RETENCOES-FONTE PR-4 — a retenção SOFRIDA gravada no recebimento chega à apuração (F-RET-8 a).
 * Item 28: a prévia do PIS/Cofins (X8) sugere a soma do mês; o que o usuário informa prevalece e nada se grava sozinho.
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
