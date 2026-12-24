/**
 * RETENCOES-FONTE item 25 (P1, dono 24/12/2026: "Preencher e confirmar") — receita com ISS retido na segregação do Simples e a
 * confirmação antes do DAS, pelas rotas HTTP.
 */
import request from 'supertest';
import prisma from '@/lib/prisma';
import { makeApp, pushTestSchema, authHeader, seedUnit } from '@test/helpers';
import { ApplicationFactory } from '@/lib/factory';
import { resolveAccountingScopeInternal } from '@/features/accounting/models/resolveAccountingScopeInternal';
import { SERVICE_REVENUE_ACCOUNT } from '../../domain/mappers/revenueSplit';
import { A_RECEBER_CODE } from '../../fixtures/ChartOfAccountsFixture';
import { SIMPLES_DAS_ISS_RETIDO_CONFIRMADO } from '../SimplesIssRetidoService';
import type { SimplesIssRetidoView } from '../../dtos/SimplesDto';

const app = makeApp();
const S = '/api/accounting/simples';
const MES = '2026-10';
const CAIXA = { regime: 'SIMPLES', simplesRegimeApuracao: 'CAIXA', simplesCaixaPrazoCartaoDebitoDias: 1, simplesCaixaPrazoCartaoCreditoDias: 30 };

interface Cenario { user: { id: string; username: string }; unit: string }
let n = 0;

async function cenario(nome: string, perfil: Record<string, unknown> = { regime: 'SIMPLES', inicioAtividadeEm: '2026-10-01' }): Promise<Cenario> {
  const u = await prisma.user.create({ data: { name: nome, username: nome, email: `${nome}@test.local`, password: 'x', role: 'USER' } });
  const c = { user: { id: u.id, username: u.username }, unit: `unit-${nome}` };
  await seedUnit({ userId: u.id, id: c.unit });
  await ApplicationFactory.getInstance().getPostingService().ensureChartOfAccounts(resolveAccountingScopeInternal({ userId: u.id }, c.unit));
  await prisma.accountingPeriod.create({ data: { userId: u.id, unitId: c.unit, year: 2026, month: 10, status: 'OPEN', openedAt: new Date() } });
  const r = await request(app).put('/api/accounting/company-fiscal-profile/2026').set(authHeader(c.user)).send({ unitId: c.unit, ...perfil });
  expect(r.status).toBe(200);
  return c;
}
const linha = (c: Cenario, saleId: string, dia: string, cents: number, extra: Record<string, unknown> = {}) =>
  prisma.receitaFiscalLinha.create({
    data: { userId: c.user.id, unitId: c.unit, competencia: dia.slice(0, 7), dia, saleId, itemRef: `item-${++n}`, natureza: 'SERVICO', cTribNac: '060101', receitaCents: BigInt(cents), excluir: [], ...extra },
  });
const recebimento = (c: Cenario, saleId: string, dia: string, cents: number) =>
  prisma.receitaFiscalRecebimento.create({
    data: { userId: c.user.id, unitId: c.unit, saleId, dia, competenciaCaixa: dia.slice(0, 7), valorCents: BigInt(cents), meio: 'Pix', origem: 'SALE_SETTLED' },
  });
const nota = (c: Cenario, saleId: string, cents: number, extra: Record<string, unknown> = {}) =>
  prisma.fiscalDocument.create({
    data: {
      userId: c.user.id, unitId: c.unit, kind: 'NFSE', status: 'AUTHORIZED', saleId, saleKey: `${saleId}-${++n}`, anchorEntryId: 'e', ambiente: 'producao',
      partner: 'manual', serie: 1, dCompet: `${MES}-05`, vServCents: BigInt(cents), tpRetISSQN: 2, ...extra,
    },
  });
/** Venda de serviço com nota retida, na competência. */
async function vendaRetida(c: Cenario, saleId: string, cents: number, extraNota: Record<string, unknown> = {}) {
  await linha(c, saleId, `${MES}-05`, cents);
  return nota(c, saleId, cents, extraNota);
}
/** A receita no razão: o DAS só entra quando ela fecha com o subrazão fiscal. */
const razao = (c: Cenario, cents: number) =>
  ApplicationFactory.getInstance().getPostingService().postEntry(resolveAccountingScopeInternal({ userId: c.user.id }, c.unit), {
    unitId: c.unit, date: `${MES}-05`, sourceType: 'manual', description: 'Receita de serviços',
    lines: [{ accountCode: A_RECEBER_CODE, debitCents: cents, creditCents: 0 }, { accountCode: SERVICE_REVENUE_ACCOUNT, debitCents: 0, creditCents: cents }],
  });
const obter = async (c: Cenario, mes = MES) => {
  const r = await request(app).get(`${S}/segregacao/${mes}/iss-retido`).query({ unitId: c.unit }).set(authHeader(c.user));
  expect(r.status).toBe(200);
  return r.body.data as SimplesIssRetidoView;
};
const salvar = async (c: Cenario, parcelas: unknown[]) =>
  expect((await request(app).put(`${S}/segregacao/${MES}`).set(authHeader(c.user)).send({ unitId: c.unit, parcelas })).status).toBe(200);
const calcular = async (c: Cenario) => (await request(app).post(`${S}/apuracoes/${MES}/calcular`).set(authHeader(c.user)).send({ unitId: c.unit })).body.data as { totalCalculadoCents: number };
const das = (c: Cenario, extra: Record<string, unknown> = {}) =>
  request(app).put(`${S}/apuracoes/${MES}/das`).set(authHeader(c.user)).send({ unitId: c.unit, numeroDocumento: 'DAS-1', valorCents: 500, vencimento: '2026-11-20', ...extra });
/** O que a tela manda ao confirmar: o valor e a identificação do que ela mostrou. */
const visto = async (c: Cenario, mes = MES) => {
  const v = await obter(c, mes);
  return { issRetidoConfirmadoCents: v.declaradoCents, issRetidoConferencia: v.conferencia };
};
const trilha = (c: Cenario) => prisma.auditEvent.findMany({ where: { scopeUserId: c.user.id, eventType: SIMPLES_DAS_ISS_RETIDO_CONFIRMADO } });

beforeAll(() => pushTestSchema());
afterAll(() => prisma.$disconnect());

describe('P1 — receita com ISS retido sugerida pelas notas', () => {
  it('competência: soma só nota retida válida, de produção e da própria unidade', async () => {
    const c = await cenario('ir1');
    const outro = await cenario('ir1b');
    const doc = await vendaRetida(c, 'v1', 100_000);
    await vendaRetida(c, 'v2', 50_000, { tpRetISSQN: 1 });
    await vendaRetida(c, 'v3', 50_000, { status: 'CANCELLED' });
    await vendaRetida(c, 'v4', 50_000, { ambiente: 'homologacao' });
    await vendaRetida(c, 'v5', 50_000, { status: 'REJECTED' });
    await vendaRetida(outro, 'v6', 70_000);
    expect(await obter(c)).toEqual({
      competencia: MES, regimeApuracao: 'COMPETENCIA', calculadoCents: 100_000, declaradoCents: 0, notas: 1, conferir: [],
      parcelasSugeridas: [{ natureza: 'SERVICO', receitaCents: 100_000, motivo: 'ISS_RETIDO' }], exigeConfirmacao: true,
      notasSomadas: [{ documentId: doc.id, numero: null, valorCents: 100_000 }], conferencia: expect.stringMatching(/^[0-9a-f]{64}$/),
    });
    const alheio = await request(app).get(`${S}/segregacao/${MES}/iss-retido`).query({ unitId: c.unit }).set(authHeader(outro.user));
    expect([403, 404]).toContain(alheio.status);
  });

  it('caixa: conta no mês do recebimento, na parte recebida', async () => {
    const c = await cenario('ir2', CAIXA);
    await vendaRetida(c, 'v1', 100_000);
    await recebimento(c, 'v1', '2026-11-03', 40_000);
    expect(await obter(c)).toMatchObject({ regimeApuracao: 'CAIXA', calculadoCents: 0, notas: 0, conferir: [], exigeConfirmacao: false });
    expect(await obter(c, '2026-11')).toMatchObject({ calculadoCents: 40_000, notas: 1 });
  });

  it('devolução fica para a pessoa conferir e ainda exige a confirmação', async () => {
    const c = await cenario('ir3');
    const doc = await vendaRetida(c, 'v1', 100_000);
    await linha(c, 'v1', `${MES}-20`, -30_000, { tipo: 'DEVOLUCAO' });
    expect(await obter(c)).toMatchObject({
      calculadoCents: 0, parcelasSugeridas: [], exigeConfirmacao: true,
      conferir: [{ documentId: doc.id, valorCents: 100_000, motivo: 'cancelamento_ou_devolucao' }],
    });
  });

  it('salvar a sugestão tira o ISS sem perder a segregação que vinha do NCM', async () => {
    const c = await cenario('ir4');
    await vendaRetida(c, 'v1', 100_000);
    await linha(c, 'r1', `${MES}-06`, 80_000, { natureza: 'REVENDA', cTribNac: null, excluir: ['PIS', 'COFINS'] });
    const antes = (await calcular(c)).totalCalculadoCents;
    const s = await obter(c);
    expect(s.parcelasSugeridas).toEqual([
      { natureza: 'REVENDA', receitaCents: 80_000, motivo: 'MONOFASICO' },
      { natureza: 'SERVICO', receitaCents: 100_000, motivo: 'ISS_RETIDO' },
    ]);
    await salvar(c, s.parcelasSugeridas.slice(0, 1));
    expect((await calcular(c)).totalCalculadoCents).toBe(antes);
    await salvar(c, s.parcelasSugeridas);
    expect((await calcular(c)).totalCalculadoCents).toBeLessThan(antes);
    expect(await obter(c)).toMatchObject({ calculadoCents: 100_000, declaradoCents: 100_000, parcelasSugeridas: s.parcelasSugeridas });
  });

  it('a sugestão não passa da receita de serviço que sobra das outras parcelas declaradas', async () => {
    const c = await cenario('ir8');
    await vendaRetida(c, 'v1', 100_000);
    const outra = { natureza: 'SERVICO', receitaCents: 30_000, motivo: 'MONOFASICO' };
    await salvar(c, [outra]);
    expect(await obter(c)).toMatchObject({ calculadoCents: 70_000, notas: 1, parcelasSugeridas: [outra, { natureza: 'SERVICO', receitaCents: 70_000, motivo: 'ISS_RETIDO' }] });
  });
});

describe('P1 — confirmação antes do DAS', () => {
  it('sem confirmar o valor declarado o DAS não entra; confirmado, entra e fica na trilha', async () => {
    const c = await cenario('ir5');
    await vendaRetida(c, 'v1', 100_000);
    await razao(c, 100_000);
    await salvar(c, (await obter(c)).parcelasSugeridas);
    const v = await visto(c);
    for (const extra of [{}, { issRetidoConfirmadoCents: 100_000 }, { ...v, issRetidoConfirmadoCents: 0 }, { ...v, issRetidoConfirmadoCents: 99_999 }]) {
      const r = await das(c, extra);
      expect([r.status, r.body.code]).toEqual([400, 'iss_retido_das_sem_confirmacao']);
    }
    expect(await prisma.simplesApuracao.count({ where: { userId: c.user.id } })).toBe(0);
    expect(await trilha(c)).toHaveLength(0);
    const ok = await das(c, v);
    expect(ok.status).toBe(200);
    expect(await trilha(c)).toHaveLength(1);
  });

  it('pessoa mantém o ISS no DAS: confirma zero, e a trilha guarda o calculado', async () => {
    const c = await cenario('ir6');
    await vendaRetida(c, 'v1', 100_000);
    await razao(c, 100_000);
    expect((await das(c)).status).toBe(400);
    expect((await das(c, { ...(await visto(c)), issRetidoConfirmadoCents: 0 })).status).toBe(200);
    expect(JSON.parse((await trilha(c))[0].payload)).toMatchObject({ declaradoCents: '0', calculadoCents: '100000', notas: '1' });
  });

  it('mês sem nota retida segue como hoje', async () => {
    const c = await cenario('ir7');
    await linha(c, 'v1', `${MES}-05`, 100_000);
    await razao(c, 100_000);
    expect((await das(c)).status).toBe(200);
    expect(await trilha(c)).toHaveLength(0);
  });
});

describe('P1 — a confirmação só vale para o que a pessoa viu', () => {
  /** Uma nota de R$ 1.000,00, já fora do DAS, com a tela aberta. */
  async function telaAberta(nome: string) {
    const c = await cenario(nome);
    const doc = await vendaRetida(c, 'v1', 100_000);
    await razao(c, 100_000);
    await salvar(c, (await obter(c)).parcelasSugeridas);
    return { c, doc, v: await visto(c) };
  }
  const cancelar = (id: string) => prisma.fiscalDocument.update({ where: { id }, data: { status: 'CANCELLED' } });
  async function recusa(c: Cenario, v: Record<string, unknown>) {
    const r = await das(c, v);
    expect([r.status, r.body.code]).toEqual([400, 'iss_retido_das_mudou']);
    expect(r.body.error ?? r.body.message).toMatch(/Recarregue.*confira/);
    expect(await prisma.simplesApuracao.count({ where: { userId: c.user.id } })).toBe(0);
    expect(await trilha(c)).toHaveLength(0);
  }

  it('nota cancelada depois da tela: recusa; conferida de novo, entra', async () => {
    const { c, doc, v } = await telaAberta('ic1');
    await cancelar(doc.id);
    await recusa(c, v);
    expect((await das(c, await visto(c))).status).toBe(200);
  });

  it('outra nota autorizada depois da tela: recusa', async () => {
    const { c, v } = await telaAberta('ic2');
    await vendaRetida(c, 'v2', 70_000);
    await razao(c, 70_000);
    await recusa(c, v);
  });

  it('nota trocada por outra de mesmo valor: os totais não mudam e ainda assim recusa', async () => {
    const { c, doc, v } = await telaAberta('ic3');
    const antes = await obter(c);
    await cancelar(doc.id);
    await nota(c, 'v1', 100_000);
    expect(await obter(c)).toMatchObject({ calculadoCents: antes.calculadoCents, declaradoCents: antes.declaradoCents, notas: antes.notas });
    await recusa(c, v);
  });

  it('nota que passou a exigir conferência manual, ou saiu dela: recusa', async () => {
    const c = await cenario('ic4');
    const doc = await vendaRetida(c, 'v1', 100_000);
    await linha(c, 'v1', `${MES}-20`, -30_000, { tipo: 'DEVOLUCAO' });
    await razao(c, 70_000);
    const v = await visto(c);
    await cancelar(doc.id);
    await nota(c, 'v1', 100_000);
    await recusa(c, v);
  });

  it('todas as notas sumiram depois da tela: recusa, e o mês sem nota entra sem confirmação', async () => {
    const c = await cenario('ic5');
    const doc = await vendaRetida(c, 'v1', 100_000);
    await razao(c, 100_000);
    const v = await visto(c);
    await cancelar(doc.id);
    await recusa(c, v);
    expect((await das(c)).status).toBe(200);
  });

  it('segregação do ISS mudada depois da tela, ou conferência de outro mês: recusa', async () => {
    const { c, v } = await telaAberta('ic6');
    await recusa(c, { ...v, issRetidoConferencia: (await obter(c, '2026-11')).conferencia });
    await salvar(c, [{ natureza: 'SERVICO', receitaCents: 60_000, motivo: 'ISS_RETIDO' }]);
    await recusa(c, v);
  });

  it('zero confirmado com as mesmas notas entra, mesmo com a tela aberta duas vezes', async () => {
    const c = await cenario('ic7');
    await vendaRetida(c, 'v1', 60_000);
    await vendaRetida(c, 'v2', 40_000);
    await razao(c, 100_000);
    const v = await visto(c);
    expect(v).toEqual(await visto(c));
    expect(v.issRetidoConfirmadoCents).toBe(0);
    expect((await das(c, v)).status).toBe(200);
  });

  it('registrar o mesmo DAS de novo com a tela velha também recusa', async () => {
    const { c, doc, v } = await telaAberta('ic8');
    expect((await das(c, v)).status).toBe(200);
    expect((await das(c, v)).status).toBe(200);
    await cancelar(doc.id);
    expect((await das(c, v)).body.code).toBe('iss_retido_das_mudou');
  });

  it('nota cancelada entre a confirmação e a gravação: a transação recusa e nada fica registrado', async () => {
    const { c, doc, v } = await telaAberta('ic9');
    const scope = resolveAccountingScopeInternal({ userId: c.user.id }, c.unit);
    const f = ApplicationFactory.getInstance();
    const input = { unitId: c.unit, numeroDocumento: 'DAS-1', valorCents: 500, vencimento: '2026-11-20', ...v };
    const registro = f.getSimplesApuracaoService().registrarDas(scope, MES, input, async () => {
      const reconferir = await f.getSimplesIssRetidoService().confirmarAntesDoDas(scope, MES, input);
      await cancelar(doc.id);
      return reconferir;
    });
    await expect(registro).rejects.toMatchObject({ errorCode: 'iss_retido_das_mudou' });
    expect(await prisma.simplesApuracao.count({ where: { userId: c.user.id } })).toBe(0);
  });
});
