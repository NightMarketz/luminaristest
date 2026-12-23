/**
 * BE-INCR-DRE-MAPEAMENTO item 20 (lacuna L-20261127-074909-4747, P0; F-DRM-4 a) — a base do IRPJ/CSLL do Lucro Real (LAIR)
 * não tem `reportStatus`: a conta de resultado sem seção (a 3.7 "Outra Receita" do usuário) sumia da base e o imposto saía
 * a menor sem aviso. Quem lê o LAIR agora recusa com 422 `DRE_INCOMPLETA`: prévia e confirmação (trimestral e balancete do
 * mês) e simulação de regime. Nada é gravado.
 *
 * Controle: a mesma receita na 3.1 entra na base e a prévia dá 200.
 */
import request from 'supertest';
import prisma from '@/lib/prisma';
import { makeApp, pushTestSchema, authHeader, seedUnit } from '@test/helpers';

const app = makeApp();
const ANO = 2026;
const BASE = '/api/accounting/tax-assessments';

interface Dono {
  id: string;
  username: string;
  unitId: string;
}

async function novoDono(tag: string, perfil: Record<string, unknown>): Promise<Dono> {
  const u = await prisma.user.create({ data: { name: tag, username: tag, email: `${tag}@test.local`, password: 'x', role: 'USER' } });
  await prisma.companyFiscalProfile.create({
    data: { userId: u.id, anoCalendario: ANO, regime: 'REAL', ecfIndAliqCsll: '1', createdById: u.id, updatedById: u.id, ...perfil } as never,
  });
  const unitId = `unit-${tag}`;
  await seedUnit({ userId: u.id, id: unitId });
  // A prévia do trimestre exige a Parte B fechada; com a 3.7 a rota de fechamento já recusa (item 19), então a linha entra direto.
  await prisma.lalurParteBClosing.create({ data: { userId: u.id, unitId, year: ANO, quarter: 'T01', balancesSha256: 'x' } });
  return { id: u.id, username: u.username, unitId };
}

/** Receita de R$ 100.000,00 na 3.1 e a extra, de R$ 5.000,00, em `codigo`; devolve a conta da extra. */
async function lancarReceitas(dono: Dono, codigo: string): Promise<string> {
  const conta = async (code: string, name: string, nature: string) =>
    (await prisma.account.findFirst({ where: { userId: dono.id, code } })) ??
    prisma.account.create({ data: { userId: dono.id, unitId: dono.unitId, code, name, nature, acceptsEntries: true } });
  const caixa = await conta('1.1', 'Caixa', 'Asset');
  const servico = await conta('3.1', 'Receita de Serviços', 'Revenue');
  const extra = await conta(codigo, 'Outra Receita', 'Revenue');
  for (const [receita, cents] of [[servico, 10_000_000], [extra, 500_000]] as const) {
    const e = await prisma.journalEntry.create({
      data: { userId: dono.id, unitId: dono.unitId, date: new Date(`${ANO}-02-10T12:00:00.000Z`), description: 'receita', status: 'Posted' },
    });
    await prisma.posting.createMany({
      data: [
        { userId: dono.id, unitId: dono.unitId, entryId: e.id, accountId: caixa.id, debitCents: cents, creditCents: 0 },
        { userId: dono.id, unitId: dono.unitId, entryId: e.id, accountId: receita.id, debitCents: 0, creditCents: cents },
      ],
    });
  }
  return extra.id;
}

const pedido = (dono: Dono, periodo: string, extra: Record<string, unknown> = {}) => ({ unitId: dono.unitId, anoCalendario: ANO, periodo, ...extra });
const preview = (dono: Dono, periodo: string, extra: Record<string, unknown> = {}) =>
  request(app).post(`${BASE}/preview`).set(authHeader(dono)).send(pedido(dono, periodo, extra));
const confirmar = (dono: Dono, periodo: string, extra: Record<string, unknown> = {}) =>
  request(app).post(BASE).set(authHeader(dono)).send(pedido(dono, periodo, { expectedAPagarCents: { IRPJ: '0', CSLL: '0' }, ...extra }));
const apuracoes = (dono: Dono) => prisma.taxAssessment.count({ where: { userId: dono.id } });

const RECUSA = { status: 422, code: 'DRE_INCOMPLETA', message: expect.stringContaining('3.7 Outra Receita') };
const resposta = (r: request.Response) => ({ status: r.status, code: r.body.code, message: r.body.message });

beforeAll(() => pushTestSchema());
afterAll(() => prisma.$disconnect());

describe('4747 — apuração IRPJ/CSLL do Real com conta de resultado sem seção', () => {
  it('trimestral: prévia e confirmação do T01 com saldo na 3.7 ⇒ 422 que nomeia a conta, nenhuma apuração gravada', async () => {
    const dono = await novoDono('lair-t01', { lucroRealObrigatorio: true });
    await lancarReceitas(dono, '3.7');
    expect(resposta(await preview(dono, 'T01'))).toEqual(RECUSA);
    expect(resposta(await confirmar(dono, 'T01'))).toEqual(RECUSA);
    expect(await apuracoes(dono)).toBe(0);
  });

  it('anual: o balancete do mês (A02) recusa do mesmo jeito', async () => {
    const dono = await novoDono('lair-a02', { formaApuracaoIrpjCsll: 'ANUAL', lucroRealObrigatorio: false });
    await lancarReceitas(dono, '3.7');
    expect(resposta(await preview(dono, 'A02', { modoMensal: 'BALANCETE' }))).toEqual(RECUSA);
    expect(await apuracoes(dono)).toBe(0);
  });

  it('CONTROLE: a mesma receita na 3.1 ⇒ 200 e o LAIR tem as duas', async () => {
    const dono = await novoDono('lair-controle', { lucroRealObrigatorio: true });
    await lancarReceitas(dono, '3.1');
    const r = await preview(dono, 'T01');
    expect({ status: r.status, message: r.body.message }).toEqual({ status: 200, message: undefined });
    expect(r.body.data.irpj.memoria.find((m: { codigo: string }) => m.codigo === 'LAIR').valorCents).toBe('10500000');
  });

  it('zero × histórico: a 3.7 só tem saldo no T01 ⇒ a prévia do T02, sem movimento, não recusa', async () => {
    const dono = await novoDono('lair-historico', { lucroRealObrigatorio: true });
    await prisma.lalurParteBClosing.create({ data: { userId: dono.id, unitId: dono.unitId, year: ANO, quarter: 'T02', balancesSha256: 'x' } });
    await lancarReceitas(dono, '3.7');
    const r = await preview(dono, 'T02');
    expect({ status: r.status, message: r.body.message }).toEqual({ status: 200, message: undefined });
  });
});

describe('4747 — simulação de regime (F-DRM-4 a: o leitor recusa, a simulação também)', () => {
  const simular = (dono: Dono) => request(app).get('/api/accounting/simulacoes/regime').query({ unitId: dono.unitId, ano: ANO }).set(authHeader(dono));

  it('3.7 analítica: o gate da receita bruta recusa antes, com 400; se ele não a vê (conta sintética), o LAIR recusa com 422', async () => {
    const dono = await novoDono('lair-simulacao', { lucroRealObrigatorio: true });
    const outraReceita = await lancarReceitas(dono, '3.7');
    expect((await simular(dono)).status).toBe(400);
    // `receitaBrutaPorAtividade` só olha conta analítica; o razão soma qualquer conta com partida.
    await prisma.account.update({ where: { id: outraReceita }, data: { acceptsEntries: false } });
    expect(resposta(await simular(dono))).toEqual(RECUSA);
  });
});
