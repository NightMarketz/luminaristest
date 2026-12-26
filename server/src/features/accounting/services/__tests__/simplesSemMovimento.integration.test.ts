/**
 * Teste-guarda da lacuna L-20261127-075358-b535 (fiscal G3): o mês sem receita no Simples sai com RBT12 zero.
 *
 * Norma: Res. CGSN 140/2018 art. 22 § 1º: "o sujeito passivo utilizará a receita bruta total acumulada auferida nos 12 (doze)
 * meses anteriores ao do período de apuração" (texto oficial em `docs/accounting/fontes-oficiais/Res-CGSN-140-2018.txt`,
 * Normas RFB ato 92278, baixado em 28/11/2026). O RBT12 não depende da receita do próprio PA.
 * Decisão: dono, chat, 28/11/2026: "09b7 e b535: DEFEITO. Corrija pela letra da norma". O resultado é "assumido com
 * lastro" e está na lista do contador (`docs/accounting/PEDIDO-CONTADOR-2026-11-28-SIMPLES-ASSUMIDOS.md`, item 1).
 *
 * Causa: no PA sem venda e sem catálogo, `SimplesApuracaoService.montar` monta uma atividade de fachada
 * `{SERVICO, cTribNac:null}`, `apurar` lança ATIVIDADE_SEM_ANEXO e o catch devolve `rbt12Cents: 0` com o alerta
 * ATIVIDADE_SEM_ANEXO, que bloqueia o registro (BLOQUEANTES) e não descreve o caso.
 *
 * Cenário: Simples desde a pré-adoção, histórico declarado nos 12 meses da janela de 2026-07 (2025-07..2026-06): 11 × R$
 * 50.000 + R$ 40.000 = R$ 590.000 (o valor do cenário da lacuna). Nenhuma venda em 2026-07.
 */
import request from 'supertest';
import prisma from '@/lib/prisma';
import { makeApp, pushTestSchema, authHeader } from '@test/helpers';
import { ApplicationFactory } from '@/lib/factory';
import type { AccountingScope } from '@/features/platform/public/accountingScope.types';
import { resolveAccountingScopeInternal } from '@/features/platform/public/resolveAccountingScopeInternal';

const app = makeApp();
let user: { id: string; username: string };
let UNIT: string;
const scope = (): AccountingScope => resolveAccountingScopeInternal({ userId: user.id }, UNIT);
const f = () => ApplicationFactory.getInstance();

// Síncrono à parte: o build a frio do banco-modelo passa de 5 s e estouraria o timeout de um hook async.
beforeAll(() => pushTestSchema());
beforeAll(async () => {
  const u = await prisma.user.create({ data: { name: 'lb535', username: 'lb535', email: 'lb535@test.local', password: 'x', role: 'USER' } });
  user = { id: u.id, username: u.username };
  const created = await request(app).post('/api/dashboard/create').set(authHeader(user)).send({ suiteKey: 'beautySalon', unit: { name: 'Matriz' } });
  expect(created.status).toBe(201);
  const units = (await prisma.dynamicTable.findFirstOrThrow({ where: { userId: user.id, internalName: 'units' } })).id;
  UNIT = (await prisma.dynamicTableData.create({ data: { dynamicTableId: units, data: { name: 'Matriz', cnpj: '11222333000181' } as never } })).id;
  await f().getPostingService().ensureChartOfAccounts(scope());
  await prisma.accountingPeriod.create({ data: { userId: user.id, unitId: UNIT, year: 2026, month: 7, status: 'OPEN', openedAt: new Date() } });
  const perfil = await request(app).put('/api/accounting/company-fiscal-profile/2026').set(authHeader(user)).send({ unitId: UNIT, regime: 'SIMPLES' });
  expect(perfil.status).toBe(200);
  for (let i = 0; i < 12; i++) {
    const m = new Date(Date.UTC(2025, 6 + i, 1)).toISOString().slice(0, 7);
    await f().getSimplesEntradasService().upsertHistorico(scope(), m, { unitId: UNIT, receitaBrutaCents: i === 11 ? 4_000_000 : 5_000_000 });
  }
});
afterAll(() => prisma.$disconnect());

describe('L-20261127-075358-b535 — PA sem receita no Simples (Res. CGSN 140 art. 22 § 1º)', () => {
  it('2026-07 sem venda, janela 2025-07..2026-06 completa ⇒ RBT12 = R$ 590.000, DAS zero e sem o alerta ATIVIDADE_SEM_ANEXO', async () => {
    const r = await request(app).post('/api/accounting/simples/apuracoes/2026-07/calcular').set(authHeader(user)).send({ unitId: UNIT });
    expect(r.status).toBe(200);
    const a = r.body.data;
    expect({
      rbt12Cents: a.rbt12Cents,
      totalCalculadoCents: a.totalCalculadoCents,
      alertas: a.alertas.map((x: { codigo: string }) => x.codigo).filter((c: string) => c === 'ATIVIDADE_SEM_ANEXO' || c === 'RBT12_INCOMPLETO'),
    }).toEqual({ rbt12Cents: 59_000_000, totalCalculadoCents: 0, alertas: [] });
  });

  // A1 da revisão de 03/12 (#1455): "sem receita" se decide pela receita do PA, não pela lista de atividades vazia. Art. 22
  // caput: o valor devido sai da alíquota efetiva "sobre a receita bruta total mensal". Os dois casos gravam estado em 2026-07
  // e por isso vêm depois do caso sem receita.
  const calcularERegistrar = async (numeroDocumento: string) => {
    const calc = await request(app).post('/api/accounting/simples/apuracoes/2026-07/calcular').set(authHeader(user)).send({ unitId: UNIT });
    expect(calc.status).toBe(200);
    const das = await request(app).put('/api/accounting/simples/apuracoes/2026-07/das').set(authHeader(user)).send({ unitId: UNIT, numeroDocumento, valorCents: 100, vencimento: '2026-08-20' });
    const a = calc.body.data;
    return {
      rbt12Cents: a.rbt12Cents,
      alertas: a.alertas.map((x: { codigo: string }) => x.codigo).filter((c: string) => c === 'ATIVIDADE_SEM_ANEXO' || c === 'RBT12_INCOMPLETO'),
      das: [das.status, das.body.code ?? null],
    };
  };

  it('A1 — receita do PA só no histórico (sem linha no subrazão) ⇒ ATIVIDADE_SEM_ANEXO bloqueia o DAS, com o RBT12 mantido', async () => {
    const h = await request(app).put('/api/accounting/simples/historico/2026-07').set(authHeader(user)).send({ unitId: UNIT, receitaBrutaCents: 5_000_000 });
    expect(h.status).toBe(200);
    expect(await calcularERegistrar('A1-COMPETENCIA')).toEqual({ rbt12Cents: 59_000_000, alertas: ['ATIVIDADE_SEM_ANEXO'], das: [400, 'VALIDATION_ERROR'] });
  });

  it('A1 — o mesmo no regime de caixa: a base recebida é zero, mas o PA tem receita declarada sem subrazão ⇒ bloqueia', async () => {
    const perfil = await request(app).put('/api/accounting/company-fiscal-profile/2026').set(authHeader(user)).send({ unitId: UNIT, regime: 'SIMPLES', simplesRegimeApuracao: 'CAIXA', simplesCaixaPrazoCartaoDebitoDias: 1, simplesCaixaPrazoCartaoCreditoDias: 30 });
    expect(perfil.status).toBe(200);
    expect(await calcularERegistrar('A1-CAIXA')).toEqual({ rbt12Cents: 59_000_000, alertas: ['ATIVIDADE_SEM_ANEXO'], das: [400, 'VALIDATION_ERROR'] });
  });
});
