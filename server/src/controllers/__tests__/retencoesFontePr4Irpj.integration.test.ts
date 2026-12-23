/**
 * BE-INCR-RETENCOES-FONTE PR-4 (BRIEF item 29; F-RET-8 a) — a prévia do IRPJ/CSLL (X7) sugere o IRRF e a CSLL que os clientes
 * retiveram: trimestre = a soma dos 3 meses; mês por receita bruta = só o do mês; balancete e ajuste anual = o do período em
 * curso menos o já deduzido nos meses confirmados (BRIEF X7 B itens 7, 8 e 10; IN RFB 1.700/2017 art. 47 § 5º II e III).
 * O informado prevalece e nada se grava sozinho. As linhas sofridas são semeadas: o caminho pelo recebimento está em
 * `retencoesFontePr4.integration.test.ts`.
 */
import request from 'supertest';
import prisma from '@/lib/prisma';
import { ApplicationFactory } from '@/lib/factory';
import { resolveAccountingScopeInternal } from '@/features/accounting/models/resolveAccountingScopeInternal';
import { makeApp, pushTestSchema, authHeader, seedUnit } from '@test/helpers';

const app = makeApp();
const BASE = '/api/accounting/tax-assessments';
const TRI = { unitId: 'u-ret4-tri', ano: 2039 };
const ANUAL = { unitId: 'u-ret4-anual', ano: 2040 };
type Onde = typeof TRI;
type Deducao = { tributo: string; tipo: string; valorCents: string; retentor?: string; documento?: string };
let dono: { id: string; username: string };

const IRRF = (valorCents: string): Deducao => ({ tributo: 'IRPJ', tipo: 'IRRF', valorCents });
const CSLL = (valorCents: string): Deducao => ({ tributo: 'CSLL', tipo: 'CSLL_RETIDA', valorCents, retentor: 'PJ_PRIVADA' });
const OUTRA: Deducao = { tributo: 'IRPJ', tipo: 'OUTRA', valorCents: '7', documento: 'DOC-7' };

const sofrer = async ({ unitId }: Onde, id: string, competencia: string, tributo: string, cents: number, extra: Record<string, unknown> = {}) => {
  await prisma.taxWithholding.create({
    data: {
      id, userId: dono.id, unitId, direction: 'SUFFERED', tributo, event: 'SETTLEMENT', titleType: 'RECEIVABLE', titleId: 't', counterpartyId: 'c',
      dataFatoGerador: `${competencia}-10`, competencia, brutoCents: 0, baseCents: 0, amountCents: cents, parametrosIds: '[]', parametrosSha256: 'x', status: 'ACTIVE', ...extra,
    },
  });
};
const enviar = (o: Onde, periodo: string, extra: Record<string, unknown>) =>
  request(app).post(`${BASE}/preview`).set(authHeader(dono)).send({ unitId: o.unitId, anoCalendario: o.ano, periodo, ...extra });
const previa = async (o: Onde, periodo: string, extra: Record<string, unknown> = {}) => {
  const r = await enviar(o, periodo, extra);
  expect([r.status, r.body.message]).toEqual([200, undefined]);
  const d = r.body.data as { irpj: { deducoesCents: string }; csll: { deducoesCents: string }; avisos: string[]; retencoesSugeridas: unknown[] };
  return { deduzido: [d.irpj.deducoesCents, d.csll.deducoesCents], sugeridas: d.retencoesSugeridas, divergencias: d.avisos.filter((a) => a.startsWith('RETENCAO_INFORMADA_DIVERGE')) };
};
const confirmar = async (o: Onde, periodo: string, extra: Record<string, unknown>) => {
  const { irpj, csll } = (await enviar(o, periodo, extra)).body.data;
  const r = await request(app).post(BASE).set(authHeader(dono))
    .send({ unitId: o.unitId, anoCalendario: o.ano, periodo, expectedAPagarCents: { IRPJ: irpj.aPagarCents, CSLL: csll.aPagarCents }, ...extra });
  expect([r.status, r.body.message]).toEqual([201, undefined]);
};
const cenario = async (o: Onde, empresa: { regime: string; formaApuracaoIrpjCsll: string }) => {
  await seedUnit({ userId: dono.id, id: o.unitId });
  for (const c of [{ code: '1.1.1', name: 'Banco', nature: 'Asset' }, { code: '3.1', name: 'Receita de Serviços', nature: 'Revenue' }]) {
    await prisma.account.create({ data: { userId: dono.id, unitId: o.unitId, ...c, acceptsEntries: true } });
  }
  for (const month of [10, 11, 12]) await prisma.accountingPeriod.create({ data: { userId: dono.id, unitId: o.unitId, year: o.ano, month, status: 'OPEN', openedAt: new Date() } });
  await prisma.companyFiscalProfile.create({
    data: { userId: dono.id, anoCalendario: o.ano, ...empresa, lucroRealObrigatorio: false, inicioAtividadeEm: `${o.ano}-${empresa.regime === 'REAL' ? 11 : 10}-01`, ecfIndAliqCsll: '1', ecfIndRecReceita: '2' },
  });
  const scope = resolveAccountingScopeInternal({ userId: dono.id }, o.unitId);
  await ApplicationFactory.getInstance().getPostingService().postEntry(scope, {
    unitId: o.unitId, date: `${o.ano}-11-10`, sourceType: 'manual', description: 'receita',
    lines: [{ accountCode: '1.1.1', debitCents: 10_000_000, creditCents: 0 }, { accountCode: '3.1', debitCents: 0, creditCents: 10_000_000 }],
  });
};

describe('RETENCOES-FONTE PR-4 — retenção sofrida na prévia do IRPJ/CSLL (item 29)', () => {
  beforeAll(async () => {
    pushTestSchema();
    dono = await prisma.user.create({ data: { name: 'ret4i', username: 'ret4-irpj', email: 'ret4i@test.local', password: 'x', role: 'USER' } });
    await cenario(TRI, { regime: 'PRESUMIDO', formaApuracaoIrpjCsll: 'TRIMESTRAL' });
    await cenario(ANUAL, { regime: 'REAL', formaApuracaoIrpjCsll: 'ANUAL' });
    await sofrer(TRI, 't-out', '2039-10', 'IRRF', 10_000);
    await sofrer(TRI, 't-dez', '2039-12', 'IRRF', 5_000);
    await sofrer(TRI, 't-csll', '2039-11', 'CSLL', 7_000);
    // Fora: trimestre anterior, feita, estornada e o PIS (é do X8).
    await sofrer(TRI, 't-set', '2039-09', 'IRRF', 99_900);
    await sofrer(TRI, 't-feita', '2039-11', 'IRRF', 99_900, { direction: 'MADE' });
    await sofrer(TRI, 't-est', '2039-11', 'IRRF', 99_900, { status: 'REVERSED' });
    await sofrer(TRI, 't-pis', '2039-11', 'PIS', 99_900);
    await sofrer(ANUAL, 'a-nov', '2040-11', 'IRRF', 30_000);
    await sofrer(ANUAL, 'a-dez', '2040-12', 'IRRF', 50_000);
  }, 180000);

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('trimestre: sugere a soma dos 3 meses por tributo, com os ids, sem deduzir nada; OUTRA não é retenção informada', async () => {
    const sugeridas = [
      { tributo: 'IRPJ', tipo: 'IRRF', valorCents: '15000', jaDeduzidoCents: '0', ids: ['t-out', 't-dez'] },
      { tributo: 'CSLL', tipo: 'CSLL_RETIDA', valorCents: '7000', jaDeduzidoCents: '0', ids: ['t-csll'] },
    ];
    expect(await previa(TRI, 'T04')).toEqual({ deduzido: ['0', '0'], sugeridas, divergencias: [] });
    expect(await previa(TRI, 'T04', { deducoes: [OUTRA] })).toEqual({ deduzido: ['7', '0'], sugeridas, divergencias: [] });
    expect(await prisma.taxAssessment.count()).toBe(0);
  });

  it('informado: igual à soma não avisa; diferente avisa por tributo e prevalece', async () => {
    expect(await previa(TRI, 'T04', { deducoes: [IRRF('10000'), IRRF('5000'), CSLL('7000')] })).toEqual({ deduzido: ['15000', '7000'], sugeridas: [], divergencias: [] });
    const p = await previa(TRI, 'T04', { deducoes: [IRRF('10000')] });
    expect([p.deduzido, p.sugeridas, p.divergencias.length]).toEqual([['10000', '0'], [], 2]);
    expect(p.divergencias[0]).toMatch(/IRRF.*100,00.*150,00/);
    expect(p.divergencias[1]).toMatch(/CSLL.*0,00.*70,00/);
  });

  it('ano: receita bruta sugere só o mês; balancete e ajuste somam o que ainda não foi deduzido', async () => {
    const irrf = (valorCents: string, jaDeduzidoCents: string, ids: string[]) => [{ tributo: 'IRPJ', tipo: 'IRRF', valorCents, jaDeduzidoCents, ids }];
    expect((await previa(ANUAL, 'A11', { modoMensal: 'RECEITA_BRUTA' })).sugeridas).toEqual(irrf('30000', '0', ['a-nov']));
    await confirmar(ANUAL, 'A11', { modoMensal: 'RECEITA_BRUTA', deducoes: [IRRF('20000'), OUTRA] }); // sobram 100,00 de novembro

    expect((await previa(ANUAL, 'A12', { modoMensal: 'RECEITA_BRUTA' })).sugeridas).toEqual(irrf('50000', '0', ['a-dez']));
    expect((await previa(ANUAL, 'A12', { modoMensal: 'BALANCETE' })).sugeridas).toEqual(irrf('60000', '20000', ['a-nov', 'a-dez']));
    expect((await previa(ANUAL, 'A12', { modoMensal: 'BALANCETE', deducoes: [IRRF('60000')] })).divergencias).toEqual([]);

    await confirmar(ANUAL, 'A12', { modoMensal: 'RECEITA_BRUTA', deducoes: [IRRF('50000')] });
    await prisma.lalurParteBClosing.create({ data: { userId: dono.id, unitId: ANUAL.unitId, year: ANUAL.ano, quarter: 'A00', closedAt: new Date(), closedById: dono.id, balancesSha256: 'x' } });
    expect((await previa(ANUAL, 'A00')).sugeridas).toEqual(irrf('10000', '70000', ['a-nov', 'a-dez']));
  });
});
