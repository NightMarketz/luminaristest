/**
 * BE-INCR-RETENCOES-FONTE item 31 (F-RET-14 a) — a provisão do X7 reconhece o IRRF/CSLL retido (D retido a compensar /
 * C retenções a conciliar) e baixa a parte abatida (D a recolher / C retido a compensar), com o excedente no ativo.
 *
 * Conta de mão (Presumido, serviço, sem LC 224): receita 100.000,00 → IRPJ 4.800,00; CSLL 2.880,00.
 * Real anual, só nov e dez: A11 por receita bruta → IRPJ 6.000,00.
 */
import request from 'supertest';
import prisma from '@/lib/prisma';
import { ApplicationFactory } from '@/lib/factory';
import { resolveAccountingScopeInternal } from '@/features/accounting/models/resolveAccountingScopeInternal';
import { makeApp, pushTestSchema, authHeader, seedUnit } from '@test/helpers';

const app = makeApp();
const BASE = '/api/accounting/tax-assessments';
const PROVISION = 'tax.assessment.provision';
const CONCILIAR = '1.1.99.01';
const IRRF = '1.2.8.1';
const CSLL_RET = '1.2.8.2';

let dono: { id: string; username: string };
const scopeOf = (unitId: string) => resolveAccountingScopeInternal({ userId: dono.id }, unitId);

const CONTAS = [
  { code: '1.1.1', name: 'Banco', nature: 'Asset' },
  { code: CONCILIAR, name: 'Retenções a conciliar', nature: 'Asset' },
  { code: IRRF, name: 'IRRF retido a compensar', nature: 'Asset' },
  { code: CSLL_RET, name: 'CSLL retida a compensar', nature: 'Asset' },
  { code: '1.2.9.1', name: 'IRPJ saldo negativo a compensar', nature: 'Asset' },
  { code: '1.2.9.2', name: 'CSLL saldo negativo a compensar', nature: 'Asset' },
  { code: '2.3.1', name: 'Lucros ou Prejuízos Acumulados', nature: 'Equity' },
  { code: '3.1', name: 'Receita de Serviços', nature: 'Revenue' },
  { code: '4.1', name: 'Despesas gerais', nature: 'Expense' },
  { code: '4.9.1', name: 'IRPJ', nature: 'Expense' },
  { code: '4.9.2', name: 'CSLL', nature: 'Expense' },
  { code: '2.1.9.1', name: 'IRPJ a recolher', nature: 'Liability' },
  { code: '2.1.9.2', name: 'CSLL a recolher', nature: 'Liability' },
];

const lancar = (unitId: string, date: string, debito: string, credito: string, cents: number) =>
  ApplicationFactory.getInstance().getPostingService().postEntry(scopeOf(unitId), {
    unitId, date, sourceType: 'manual', description: `${debito}/${credito}`,
    lines: [{ accountCode: debito, debitCents: cents, creditCents: 0 }, { accountCode: credito, debitCents: 0, creditCents: cents }],
  });

/** Cada cenário usa um ano próprio (F-X7-7 a). */
async function cenario(unitId: string, ano: number, opts: { anual?: boolean; contasRetencao?: boolean } = {}) {
  await seedUnit({ userId: dono.id, id: unitId });
  const ids: Record<string, string> = {};
  for (const c of CONTAS) ids[c.code] = (await prisma.account.create({ data: { userId: dono.id, unitId, ...c, acceptsEntries: true } })).id;
  for (let month = 1; month <= 12; month++) {
    await prisma.accountingPeriod.create({ data: { userId: dono.id, unitId, year: ano, month, status: 'OPEN', openedAt: new Date() } });
  }
  await prisma.companyFiscalProfile.create({
    data: {
      userId: dono.id, anoCalendario: ano, ecfIndAliqCsll: '1', ecfIndRecReceita: '2',
      ...(opts.anual ? { regime: 'REAL', formaApuracaoIrpjCsll: 'ANUAL', lucroRealObrigatorio: false, inicioAtividadeEm: `${ano}-11-01` } : { regime: 'PRESUMIDO' }),
    },
  });
  const contasRetencao = { retencaoIrrfCompensarAccountId: ids[IRRF], retencaoCsllCompensarAccountId: ids[CSLL_RET], retencaoConciliarAccountId: ids[CONCILIAR] };
  await prisma.fiscalProfile.create({
    data: {
      userId: dono.id, unitId, regimeTributario: opts.anual ? 'REAL' : 'PRESUMIDO', pisCofinsRegime: opts.anual ? 'NAO_CUMULATIVO' : 'CUMULATIVO',
      irpjDespesaAccountId: ids['4.9.1'], csllDespesaAccountId: ids['4.9.2'], irpjRecolherAccountId: ids['2.1.9.1'], csllRecolherAccountId: ids['2.1.9.2'],
      irpjSaldoNegativoAccountId: ids['1.2.9.1'], csllSaldoNegativoAccountId: ids['1.2.9.2'],
      ...(opts.contasRetencao === false ? {} : contasRetencao),
    },
  });
  await lancar(unitId, `${ano}-${opts.anual ? '11' : '02'}-10`, '1.1.1', '3.1', 10_000_000);
  return contasRetencao;
}

type Deducao = { tributo: 'IRPJ' | 'CSLL'; tipo: 'IRRF' | 'CSLL_RETIDA' | 'OUTRA'; valorCents: string; retentor?: string; documento?: string };
const irrf = (cents: number): Deducao => ({ tributo: 'IRPJ', tipo: 'IRRF', valorCents: String(cents) });
const csllRetida = (cents: number): Deducao => ({ tributo: 'CSLL', tipo: 'CSLL_RETIDA', valorCents: String(cents), retentor: 'PJ_PRIVADA' });

const preview = (unitId: string, ano: number, periodo: string, extra: Record<string, unknown> = {}) =>
  request(app).post(`${BASE}/preview`).set(authHeader(dono)).send({ unitId, anoCalendario: ano, periodo, ...extra });

async function confirmar(unitId: string, ano: number, periodo: string, extra: Record<string, unknown> = {}) {
  const { supersedesIds: _s, ...doPreview } = extra;
  const p = await preview(unitId, ano, periodo, doPreview);
  expect(p.status).toBe(200);
  const r = await request(app).post(BASE).set(authHeader(dono)).send({
    unitId, anoCalendario: ano, periodo, expectedAPagarCents: { IRPJ: p.body.data.irpj.aPagarCents, CSLL: p.body.data.csll.aPagarCents }, ...extra,
  });
  expect(r.status).toBe(201);
  return r.body.data as Record<'irpj' | 'csll', { id: string; aPagarCents: string; provisaoPendente: boolean; memoria: Array<{ codigo: string; valorCents: string }> }>;
}

const reconcile = (unitId: string, id: string) => request(app).post(`${BASE}/${id}/provisao`).set(authHeader(dono)).send({ unitId });
const provisoes = (unitId: string) =>
  prisma.journalEntry.findMany({ where: { unitId, sourceType: PROVISION }, include: { postings: { include: { account: true } } }, orderBy: { createdAt: 'asc' } });
async function partidas(unitId: string, id: string): Promise<Array<[string, number, number]> | undefined> {
  const e = (await provisoes(unitId)).find((x) => x.sourceId === id);
  if (!e) return undefined;
  const linhas = e.postings.map((p): [string, number, number] => [p.account.code, Number(p.debitCents), Number(p.creditCents)]);
  expect(linhas.reduce((s, [, d, c]) => s + d - c, 0)).toBe(0); // todo lançamento balanceia
  expect(linhas.every(([, d, c]) => d + c > 0)).toBe(true); // sem linha zerada
  return linhas.sort((a, b) => a[0].localeCompare(b[0]) || a[1] - b[1]);
}
/** Saldo devedor da conta em todo o razão da unidade (estornos inclusive). */
async function saldo(unitId: string, code: string): Promise<number> {
  const ps = await prisma.posting.findMany({ where: { unitId, account: { code } } });
  return ps.reduce((s, p) => s + Number(p.debitCents) - Number(p.creditCents), 0);
}

describe('RETENCOES-FONTE item 31 — baixa do IRRF/CSLL retido na provisão do X7', () => {
  beforeAll(async () => {
    pushTestSchema();
    dono = await prisma.user.create({ data: { name: 'ret31', username: 'ret31', email: 'ret31@test.local', password: 'x', role: 'USER' } });
  }, 120000);

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('retido menor que o devido: reconhece, baixa, zera a transitória e deixa no a recolher só o a pagar; reconcile não lança de novo', async () => {
    const U = 'u-ret31-parcial';
    await cenario(U, 2030);
    await lancar(U, '2030-02-20', CONCILIAR, '1.1.1', 128_800); // o que o recebimento debitou na transitória
    const { irpj, csll } = await confirmar(U, 2030, 'T01', { deducoes: [irrf(100_000), csllRetida(28_800)] });
    expect([irpj.provisaoPendente, csll.provisaoPendente]).toEqual([false, false]);
    expect(await partidas(U, irpj.id)).toEqual([
      [CONCILIAR, 0, 100_000],
      [IRRF, 0, 100_000],
      [IRRF, 100_000, 0],
      ['2.1.9.1', 0, 480_000],
      ['2.1.9.1', 100_000, 0],
      ['4.9.1', 480_000, 0],
    ]);
    expect(await partidas(U, csll.id)).toEqual([
      [CONCILIAR, 0, 28_800],
      [CSLL_RET, 0, 28_800],
      [CSLL_RET, 28_800, 0],
      ['2.1.9.2', 0, 288_000],
      ['2.1.9.2', 28_800, 0],
      ['4.9.2', 288_000, 0],
    ]);
    const saldos = async () => Promise.all([CONCILIAR, IRRF, CSLL_RET, '2.1.9.1', '2.1.9.2'].map((c) => saldo(U, c)));
    expect(await saldos()).toEqual([0, 0, 0, -Number(irpj.aPagarCents), -Number(csll.aPagarCents)]);
    // idempotência: com o vínculo e com o vínculo perdido (crash entre o razão e o CAS)
    expect((await reconcile(U, irpj.id)).status).toBe(200);
    await prisma.taxAssessment.update({ where: { id: irpj.id }, data: { provisaoEntryId: null } });
    expect((await reconcile(U, irpj.id)).status).toBe(200);
    expect(await provisoes(U)).toHaveLength(2);
    expect(await saldos()).toEqual([0, 0, 0, -380_000, -259_200]);
  }, 30_000);

  it('retido maior que o devido: baixa só até o devido e o excedente fica no ativo; OUTRA abate antes e não entra no retido', async () => {
    const U = 'u-ret31-excedente';
    await cenario(U, 2031);
    const { irpj } = await confirmar(U, 2031, 'T01', { deducoes: [irrf(600_000), { tributo: 'IRPJ', tipo: 'OUTRA', valorCents: '80000', documento: 'acordo' }] });
    expect(irpj.aPagarCents).toBe('0');
    expect(await saldo(U, CONCILIAR)).toBe(-600_000);
    expect(await saldo(U, IRRF)).toBe(200_000); // 6.000 retidos − (4.800 − 800 de outra dedução)
    expect(await saldo(U, '2.1.9.1')).toBe(-80_000); // a outra dedução se baixa fora desta provisão, como antes
  }, 30_000);

  it('substituir a apuração estorna a provisão inteira, com o retido, e lança só a nova', async () => {
    const U = 'u-ret31-estorno';
    await cenario(U, 2032);
    const v1 = await confirmar(U, 2032, 'T01', { deducoes: [irrf(100_000)] });
    const v2 = await confirmar(U, 2032, 'T01', { deducoes: [irrf(150_000)], supersedesIds: [v1.irpj.id, v1.csll.id] });
    const antiga = (await provisoes(U)).find((e) => e.sourceId === v1.irpj.id)!;
    expect(antiga.reversedById).not.toBeNull();
    expect(await partidas(U, v2.irpj.id)).toHaveLength(6);
    expect([await saldo(U, CONCILIAR), await saldo(U, IRRF), await saldo(U, '2.1.9.1'), await saldo(U, '4.9.1')]).toEqual([-150_000, 0, -330_000, 480_000]);
  }, 30_000);

  it('contas de retenção não configuradas: avisa na prévia, provisão do tributo com retido pendente, 400 até configurar; sem retido nada muda', async () => {
    const U = 'u-ret31-contas';
    const contas = await cenario(U, 2033, { contasRetencao: false });
    const semRetido = (await preview(U, 2033, 'T01')).body.data;
    expect(semRetido.provisaoContasConfiguradas).toBe(true);
    const p = (await preview(U, 2033, 'T01', { deducoes: [irrf(100_000)] })).body.data;
    expect(p.provisaoContasConfiguradas).toBe(false);
    expect(p.avisos.join(' ')).toContain('contas de retenção sofrida');
    // Com retido do próprio período, falta só da conta "a conciliar" também pende.
    await prisma.fiscalProfile.updateMany({ where: { unitId: U }, data: { ...contas, retencaoConciliarAccountId: null } });
    expect((await preview(U, 2033, 'T01', { deducoes: [irrf(100_000)] })).body.data.provisaoContasConfiguradas).toBe(false);
    await prisma.fiscalProfile.updateMany({ where: { unitId: U }, data: { retencaoIrrfCompensarAccountId: null, retencaoCsllCompensarAccountId: null } });
    const { irpj, csll } = await confirmar(U, 2033, 'T01', { deducoes: [irrf(100_000)] });
    expect([irpj.provisaoPendente, csll.provisaoPendente]).toEqual([true, false]);
    expect((await reconcile(U, irpj.id)).status).toBe(400);
    expect(await partidas(U, irpj.id)).toBeUndefined();
    await prisma.fiscalProfile.updateMany({ where: { unitId: U }, data: contas });
    const r = await reconcile(U, irpj.id);
    expect([r.status, r.body.data.provisaoPendente]).toEqual([200, false]);
    expect(await partidas(U, irpj.id)).toHaveLength(6);
  }, 30_000);

  it('apuração confirmada antes do item 31 (memória sem as linhas) provisiona como antes, sem mexer no retido', async () => {
    const U = 'u-ret31-antiga';
    const contas = await cenario(U, 2034, { contasRetencao: false });
    const { irpj } = await confirmar(U, 2034, 'T01', { deducoes: [irrf(100_000)] });
    await prisma.taxAssessment.update({ where: { id: irpj.id }, data: { memoria: irpj.memoria.filter((l) => !l.codigo.startsWith('RETIDO_')) } });
    await prisma.fiscalProfile.updateMany({ where: { unitId: U }, data: contas });
    expect((await reconcile(U, irpj.id)).status).toBe(200);
    expect(await partidas(U, irpj.id)).toEqual([['2.1.9.1', 0, 480_000], ['4.9.1', 480_000, 0]]);
  }, 30_000);

  it('anual: sobra dos meses (inclusive do mês suspenso) fica no ativo e o ajuste a consome; no fim o a recolher é o a pagar do ajuste', async () => {
    const U = 'u-ret31-anual';
    const ANO = 2045;
    await cenario(U, ANO, { anual: true });
    await lancar(U, `${ANO}-11-20`, '4.1', '1.1.1', 9_000_000);
    await confirmar(U, ANO, 'A11', { modoMensal: 'RECEITA_BRUTA', deducoes: [irrf(700_000)] });
    expect(await saldo(U, IRRF)).toBe(100_000); // 7.000 − 6.000
    await prisma.accountingPeriod.updateMany({ where: { unitId: U, year: ANO, month: 11 }, data: { status: 'SOFT_CLOSED' } });
    const a12 = await confirmar(U, ANO, 'A12', { modoMensal: 'BALANCETE', deducoes: [irrf(50_000)] });
    expect(a12.irpj.provisaoPendente).toBe(false);
    expect(await partidas(U, a12.irpj.id)).toEqual([[CONCILIAR, 0, 50_000], [IRRF, 50_000, 0]]); // suspenso: só reconhece
    await lancar(U, `${ANO}-12-20`, '1.1.1', '3.1', 6_000_000); // LAIR do ano 70.000 ⇒ 10.500 + adicional 3.000
    expect((await request(app).post('/api/lalur/parte-b/close').set(authHeader(dono)).send({ unitId: U, year: ANO, quarter: 'A00' })).status).toBe(200);
    const a00 = await confirmar(U, ANO, 'A00', { deducoes: [irrf(20_000)] });
    expect(a00.irpj.aPagarCents).toBe('580000'); // 13.500 − 7.700 retidos no ano
    expect(await partidas(U, a00.irpj.id)).toEqual([
      [CONCILIAR, 0, 20_000],
      [IRRF, 0, 170_000],
      [IRRF, 20_000, 0],
      ['2.1.9.1', 0, 750_000],
      ['2.1.9.1', 170_000, 0],
      ['4.9.1', 750_000, 0],
    ]);
    expect([await saldo(U, CONCILIAR), await saldo(U, IRRF), await saldo(U, '2.1.9.1')]).toEqual([-770_000, 0, -580_000]);
  }, 60000);

  it('anual sem as contas de retido: a prévia do A00 avisa mesmo quando a baixa vem só da sobra dos meses', async () => {
    const U = 'u-ret31-sobra';
    const ANO = 2046;
    const contas = await cenario(U, ANO, { anual: true, contasRetencao: false });
    await confirmar(U, ANO, 'A11', { modoMensal: 'RECEITA_BRUTA', deducoes: [irrf(700_000)] });
    await prisma.accountingPeriod.updateMany({ where: { unitId: U, year: ANO, month: 11 }, data: { status: 'SOFT_CLOSED' } });
    await confirmar(U, ANO, 'A12', { modoMensal: 'BALANCETE' });
    await lancar(U, `${ANO}-12-20`, '1.1.1', '3.1', 1_000_000); // o ajuste passa do que os meses pagaram
    expect((await request(app).post('/api/lalur/parte-b/close').set(authHeader(dono)).send({ unitId: U, year: ANO, quarter: 'A00' })).status).toBe(200);
    const sem = (await preview(U, ANO, 'A00')).body.data;
    expect(sem.irpj.memoria.find((l: { codigo: string }) => l.codigo === 'RETIDO_ABATIDO')?.valorCents).toBe('100000');
    expect(sem.provisaoContasConfiguradas).toBe(false);
    expect(sem.avisos.join(' ')).toContain('contas de retenção sofrida');
    // Só a sobra é baixada: a conta "a conciliar" não entra neste lançamento e a falta dela não pende a provisão.
    await prisma.fiscalProfile.updateMany({ where: { unitId: U }, data: { retencaoIrrfCompensarAccountId: contas.retencaoIrrfCompensarAccountId } });
    const com = (await preview(U, ANO, 'A00')).body.data;
    expect(com.provisaoContasConfiguradas).toBe(true);
    expect(com.avisos.join(' ')).not.toContain('contas de retenção sofrida');
  }, 60000);
});
