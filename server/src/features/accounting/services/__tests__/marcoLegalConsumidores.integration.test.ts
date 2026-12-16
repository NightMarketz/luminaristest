/**
 * PAIS-NA-BORDA-F3 PR-F3-3 fatia 2 (BRIEF itens 19 a 22) — cada consumidor dos marcos novos, pela rota: com a linha, o
 * mesmo resultado do literal que saiu (véspera e virada); com a linha mudada, o resultado muda; sem a linha, 400
 * PARAMETRO_LEGAL_AUSENTE, e só onde o marco é de fato usado.
 */
import request from 'supertest';
import prisma from '@/lib/prisma';
import { makeApp, pushTestSchema, authHeader, seedUnit } from '@test/helpers';
import { ApplicationFactory } from '@/lib/factory';
import { resolveAccountingScopeInternal } from '@/features/accounting/models/resolveAccountingScopeInternal';
import { LegalParameterService } from '@/features/legalParameters/services/LegalParameterService';
import type { MarcoLegal } from '../../models/marcoLegal';

const app = makeApp();
const A = '/api/accounting';
const S = `${A}/simples`;
const AUSENTE = [400, 'PARAMETRO_LEGAL_AUSENTE'];

interface Cenario {
  user: { id: string; username: string };
  unit: string;
}
let n = 0;
async function cenario(nome: string): Promise<Cenario> {
  const u = await prisma.user.create({ data: { name: nome, username: nome, email: `${nome}@test.local`, password: 'x', role: 'USER' } });
  const c: Cenario = { user: { id: u.id, username: u.username }, unit: `unit-${nome}` };
  await seedUnit({ userId: u.id, id: c.unit });
  await ApplicationFactory.getInstance().getPostingService().ensureChartOfAccounts(resolveAccountingScopeInternal({ userId: u.id }, c.unit));
  return c;
}
async function perfil(c: Cenario, ano: number, body: Record<string, unknown>): Promise<void> {
  const r = await request(app).put(`${A}/company-fiscal-profile/${ano}`).set(authHeader(c.user)).send({ unitId: c.unit, ...body });
  expect([ano, r.status]).toEqual([ano, 200]);
}
const linha = (c: Cenario, competencia: string, extra: Record<string, unknown> = {}) =>
  prisma.receitaFiscalLinha.create({
    data: { userId: c.user.id, unitId: c.unit, competencia, dia: `${competencia}-10`, saleId: `sale-mc-${++n}`, itemRef: `item-${n}`, natureza: 'SERVICO', cTribNac: '060101', receitaCents: 1_000_000n, excluir: [], ...extra },
  });
const get = (c: Cenario, rota: string, query: Record<string, unknown> = {}) => request(app).get(`${A}${rota}`).query({ unitId: c.unit, ...query }).set(authHeader(c.user));
const calcular = (c: Cenario, m: string) => request(app).post(`${S}/apuracoes/${m}/calcular`).set(authHeader(c.user)).send({ unitId: c.unit });
const erro = (r: request.Response) => [r.status, r.body.code];

/** Roda `fn` com a linha do marco trocada (`valorTexto`) ou fora da fotografia (`null`). */
async function comMarco<T>(chave: MarcoLegal, valorTexto: string | null, fn: () => Promise<T>): Promise<T> {
  const original = LegalParameterService.prototype.fotografia;
  const spy = jest.spyOn(LegalParameterService.prototype, 'fotografia').mockImplementation(async function (this: LegalParameterService, tabelas) {
    const todas = await original.call(this, tabelas);
    return todas.flatMap((l) => (l.tabela !== 'MARCO_LEGAL' || l.chave !== chave ? [l] : valorTexto === null ? [] : [{ ...l, valorTexto }]));
  });
  try {
    return await fn();
  } finally {
    spy.mockRestore();
  }
}

beforeAll(() => pushTestSchema());
afterAll(() => prisma.$disconnect());

describe('FIM_DEFIS — GET /simples/defis/:ano', () => {
  const MSG_2027 = 'A DEFIS espelho cobre até o ano-calendário 2026; a partir de 2027 a declaração muda (LC 123 art. 25, red. LC 214) e aguarda regulamentação.';
  let c: Cenario;
  beforeAll(async () => {
    c = await cenario('mcdefis');
  });
  const mensagem = async (ano: number) => {
    const r = await get(c, `/simples/defis/${ano}`);
    return [r.status, r.body.error ?? r.body.message];
  };

  it('2025 e 2026 passam do corte (param adiante, no perfil ausente); 2027 e 2028 recusam com o texto de sempre', async () => {
    for (const ano of [2025, 2026]) expect(await mensagem(ano)).toEqual([400, expect.stringContaining(`O perfil fiscal de ${ano} não é SIMPLES`)]);
    for (const ano of [2027, 2028]) expect(await mensagem(ano)).toEqual([400, MSG_2027]);
  });

  it('marco adiado para 2028: 2027 passa do corte e 2028 recusa dizendo 2027; sem a linha, 400 em qualquer ano', async () => {
    await comMarco('FIM_DEFIS', '2028-01-01', async () => {
      expect((await mensagem(2027))[1]).toContain('O perfil fiscal de 2027 não é SIMPLES');
      expect((await mensagem(2028))[1]).toContain('cobre até o ano-calendário 2027; a partir de 2028');
    });
    await comMarco('FIM_DEFIS', null, async () => {
      for (const ano of [2026, 2027]) expect(erro(await get(c, `/simples/defis/${ano}`))).toEqual(AUSENTE);
    });
  });
});

describe('INICIO_NFSE_NACIONAL_SIMPLES — alerta NFSE_DIVERGE_RECEITA da apuração', () => {
  let c: Cenario;
  beforeAll(async () => {
    c = await cenario('mcnfse');
    await perfil(c, 2026, { regime: 'SIMPLES' });
    for (const m of ['2026-10', '2026-11']) await linha(c, m);
  });
  const alerta = async (m: string) => {
    const r = await calcular(c, m);
    expect([m, r.status]).toEqual([m, 200]);
    return (r.body.data.alertas as { codigo: string; severity: string; detalhe: string }[]).find((a) => a.codigo === 'NFSE_DIVERGE_RECEITA');
  };

  it('véspera 2026-10: INFO com a data de sempre; virada 2026-11: WARNING', async () => {
    expect(await alerta('2026-10')).toMatchObject({ severity: 'INFO', motivoInformativo: 'DOCUMENTO_MUNICIPAL_TRANSIÇÃO', detalhe: expect.stringMatching(/ \(documento municipal ainda aceito até 31\/10\/2026\)$/) });
    expect(await alerta('2026-11')).toMatchObject({ severity: 'WARNING', detalhe: expect.not.stringContaining('documento municipal') });
  });

  it('marco adiado para 01/12/2026: novembro vira INFO até 30/11/2026; sem a linha, 400', async () => {
    await comMarco('INICIO_NFSE_NACIONAL_SIMPLES', '2026-12-01', async () => {
      expect(await alerta('2026-11')).toMatchObject({ severity: 'INFO', detalhe: expect.stringContaining('até 30/11/2026)') });
    });
    await comMarco('INICIO_NFSE_NACIONAL_SIMPLES', null, async () => {
      for (const m of ['2026-10', '2026-11']) expect(erro(await calcular(c, m))).toEqual(AUSENTE);
    });
  });

  it('o MEI não usa o marco: sem a linha segue WARNING', async () => {
    const mei = await cenario('mcmei');
    await perfil(mei, 2026, { regime: 'MEI', meiContribuinteIcms: false, meiContribuinteIss: true, meiOcupacoes: ['A-0050'] });
    await linha(mei, '2026-03', { tomadorTipo: 'CNPJ', receitaCents: 10_000n });
    const r = await comMarco('INICIO_NFSE_NACIONAL_SIMPLES', null, () => calcular(mei, '2026-03'));
    expect([r.status, r.body.data?.alertas.find((a: { codigo: string }) => a.codigo === 'NFSE_DIVERGE_RECEITA')?.severity]).toEqual([200, 'WARNING']);
  });
});

describe('INICIO_CGSN190_MES_SEGUINTE — GET /simples/aliquotas/:competencia', () => {
  async function comInicio(nome: string, inicio: string): Promise<Cenario> {
    const c = await cenario(nome);
    for (const ano of [2026, 2027]) await perfil(c, ano, { regime: 'SIMPLES', inicioAtividadeEm: inicio });
    await prisma.serviceFiscalProfile.create({ data: { userId: c.user.id, unitId: c.unit, serviceRef: 'srv-1', cTribNac: '060101' } });
    await linha(c, inicio.slice(0, 7));
    return c;
  }
  const regra = async (c: Cenario, m: string) => {
    const r = await get(c, `/simples/aliquotas/${m}`);
    return [r.status, r.body.data?.regra ?? r.body.code];
  };

  it('virada: início em 2026-12, prestação em 2027-01 ⇒ 2%; véspera: início em 2026-11, prestação em 2026-12 ⇒ faixa', async () => {
    const virada = await comInicio('mcvirada', '2026-12-10');
    const vespera = await comInicio('mcvespera', '2026-11-10');
    expect(await regra(virada, '2027-01')).toEqual([200, 'INICIO_ATIVIDADE']);
    expect(await regra(vespera, '2026-12')).toEqual([200, 'FAIXA_MES_ANTERIOR']);

    expect(await comMarco('INICIO_CGSN190_MES_SEGUINTE', '2027-02-01', () => regra(virada, '2027-01'))).toEqual([200, 'FAIXA_MES_PRESTACAO']);
    expect(await comMarco('INICIO_CGSN190_MES_SEGUINTE', '2026-12-01', () => regra(vespera, '2026-12'))).toEqual([200, 'INICIO_ATIVIDADE']);
    await comMarco('INICIO_CGSN190_MES_SEGUINTE', null, async () => {
      expect(await regra(virada, '2027-01')).toEqual(AUSENTE);
      expect(await regra(vespera, '2026-12')).toEqual(AUSENTE);
      // No próprio mês de início a regra de 2% não depende do marco.
      expect(await regra(virada, '2026-12')).toEqual([200, 'INICIO_ATIVIDADE']);
    });
  });
});

describe('FIM_PIS_COFINS e ANO_TESTE_IBS_CBS — simulação de regime e prévia do PIS/COFINS', () => {
  let c: Cenario;
  beforeAll(async () => {
    c = await cenario('mcregime');
    await prisma.companyFiscalProfile.create({ data: { userId: c.user.id, anoCalendario: 2026, regime: 'PRESUMIDO', ecfIndAliqCsll: '1', ecfIndRecReceita: '2', createdById: c.user.id, updatedById: c.user.id } });
    await prisma.fiscalProfile.create({ data: { userId: c.user.id, unitId: c.unit, regimeTributario: 'PRESUMIDO', pisCofinsRegime: 'CUMULATIVO' } });
    for (let m = 1; m <= 12; m += 1) await linha(c, `2026-${String(m).padStart(2, '0')}`);
  });
  const preview = () => request(app).post(`${A}/tax-assessments/pis-cofins/preview`).set(authHeader(c.user)).send({ unitId: c.unit, anoCalendario: 2026, periodo: 'M03' });
  type Memoria = { codigo: string }[];
  const temPremissa = (r: request.Response) => [r.status, (r.body.data?.pis?.memoria as Memoria | undefined)?.some((m) => m.codigo === 'PREMISSA_CBS_IBS_2026')];

  it('o cenário do Simples é calculado (antes saía sempre indisponível: a fotografia vinha sem MARCO_LEGAL)', async () => {
    const r = await get(c, '/simulacoes/regime', { ano: 2026 });
    expect(r.status).toBe(200);
    for (const s of [r.body.data.simulacao, r.body.data.projecao2027]) {
      expect(s.cenarios.find((x: { regime: string }) => x.regime === 'SIMPLES')).toMatchObject({ disponivel: true, motivoIndisponivel: null });
    }
  });

  it.each(['FIM_PIS_COFINS', 'ANO_TESTE_IBS_CBS'] as const)('simulação de regime sem a linha %s ⇒ 400', async (chave) => {
    await comMarco(chave, null, async () => expect(erro(await get(c, '/simulacoes/regime', { ano: 2026 }))).toEqual(AUSENTE));
  });

  it('prévia do PIS/COFINS: 2026 traz a premissa do ano-teste; marco em outro ano tira; sem a linha, 400', async () => {
    expect(temPremissa(await preview())).toEqual([200, true]);
    expect(temPremissa(await comMarco('ANO_TESTE_IBS_CBS', '2025-01-01', preview))).toEqual([200, false]);
    expect(erro(await comMarco('ANO_TESTE_IBS_CBS', null, preview))).toEqual(AUSENTE);
  });
});
