/**
 * BE-INCR-IRRF-DISTRIBUICAO PR-2 (BRIEF itens 10–21; F-IRD-3..10) — distribuição de lucros com IRRF, ponta a ponta, com o
 * lançamento real (memória "sintético ≠ formato real"). Os nomes dos casos do item 17 são os que o cabeçalho
 * `atomicUntil` do ProfitDistributionService cita.
 */
import request from 'supertest';
import prisma from '@/lib/prisma';
import { getFactory } from '@/lib/factory';
import { ProfitDistributionRepository } from '@/features/accounting/repositories/ProfitDistributionRepository';
import { resolveAccountingScopeInternal } from '@/features/accounting/models/resolveAccountingScopeInternal';
import { AccountingPolicy } from '@/features/accounting/policies/AccountingPolicy';
import { calcularMes, STATUS_LANCADO, type EventoDoMes } from '@/features/accounting/models/profitDistribution';
import { PostingService } from '@/features/accounting/services/PostingService';
import { retryOneReconcilePendingItem } from '@/jobs/accountingSyncReconcile.job';
import { runSubledgerRedrive } from '@/jobs/subledgerRedrive.job';
import { makeApp, pushTestSchema, authHeader, seedUnit } from '@test/helpers';

const app = makeApp();
const BASE = '/api/accounting/profit-distributions';
const FONTE = 'profit.distribution';
const CPF = '52998224725';
const CPF_EXTERIOR = '39053344705';
const CNPJ = '11222333000181';

const CONTAS = [
  { code: '1.1.1.01', name: 'Banco', nature: 'Asset' },
  { code: '2.1.7.01', name: 'Dividendos a Pagar', nature: 'Liability' },
  { code: '2.1.7.03', name: 'IRRF a Recolher', nature: 'Liability' },
  { code: '2.3.1.01', name: 'Lucros Acumulados', nature: 'Equity' },
  { code: '2.3.2.01', name: 'Capital Social Integralizado', nature: 'Equity' },
  { code: '3.1', name: 'Receita de Serviços', nature: 'Revenue' },
];

type Unidade = { unitId: string; ids: Record<string, string> };
type Dono = { id: string; username: string; unitId: string; ids: Record<string, string>; socio: string; socioPj: string; socioExterior: string };

let seq = 0;
async function unidade(userId: string, unitId: string, opts: { marcoFechado?: boolean; regime?: string } = {}): Promise<Unidade> {
  await seedUnit({ userId, id: unitId });
  const ids: Record<string, string> = {};
  for (const c of CONTAS) ids[c.code] = (await prisma.account.create({ data: { userId, unitId, ...c, acceptsEntries: true } })).id;
  for (let month = 1; month <= 12; month++) {
    const fechado = opts.marcoFechado && month === 3;
    await prisma.accountingPeriod.create({ data: { userId, unitId, year: 2026, month, status: fechado ? 'HARD_CLOSED' : 'OPEN', openedAt: new Date() } });
  }
  const regime = opts.regime ?? 'PRESUMIDO';
  await prisma.fiscalProfile.create({
    data: {
      userId,
      unitId,
      regimeTributario: regime,
      pisCofinsRegime: regime === 'SIMPLES' ? 'SIMPLES' : 'CUMULATIVO',
      dividendosPagarAccountId: ids['2.1.7.01'],
      irrfRecolherAccountId: ids['2.1.7.03'],
    },
  });
  return { unitId, ids };
}

async function cenario(opts: { marcoFechado?: boolean; regime?: string } = {}): Promise<Dono> {
  seq += 1;
  const u = await prisma.user.create({ data: { name: `pd-${seq}`, username: `pd-${seq}`, email: `pd-${seq}@test.local`, password: 'x', role: 'USER' } });
  const un = await unidade(u.id, `unit-pd-${seq}`, opts);
  const socio = async (taxId: string, residenteBrasil = true) =>
    (await prisma.partner.create({ data: { userId: u.id, nome: 'Sócio Teste', taxId, tipoPessoa: taxId.length === 11 ? 'PF' : 'PJ', residenteBrasil, participacaoBp: 3000, entradaEm: '2026-01-01' } })).id;
  return { ...u, ...un, socio: await socio(CPF), socioPj: await socio(CNPJ), socioExterior: await socio(CPF_EXTERIOR, false) };
}

const corpo = (d: { unitId: string; ids: Record<string, string> }, partnerId: string, extra: Record<string, unknown> = {}) => ({
  unitId: d.unitId,
  partnerId,
  evento: 'PAGAMENTO',
  dataEvento: '2026-03-10',
  brutoCents: 3_000_000,
  debitoAccountId: d.ids['2.3.1.01'],
  contraAccountId: d.ids['1.1.1.01'],
  origemLucro: 'CORRENTE',
  ...extra,
});
const criar = (dono: Dono, body: Record<string, unknown>) => request(app).post(BASE).set(authHeader(dono)).send(body);
const lancamentos = (dono: Dono) =>
  prisma.journalEntry.findMany({ where: { userId: dono.id, sourceType: FONTE }, include: { postings: { include: { account: true } } }, orderBy: { createdAt: 'asc' } });
const pernas = (e: { postings: Array<{ debitCents: bigint; creditCents: bigint; account: { code: string } }> }) =>
  e.postings.map((p) => [p.account.code, Number(p.debitCents), Number(p.creditCents)]).sort();

describe('IRRF-DISTRIBUICAO PR-2 — distribuição de lucros com IRRF', () => {
  beforeAll(async () => {
    pushTestSchema();
  }, 120000);

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('itens 12 e 17: 30k + 30k ⇒ o 2º retém 6k; D lucros 30k / C banco 24k / C IRRF 6k; memória e auditoria sem CPF', async () => {
    const dono = await cenario();
    const a = await criar(dono, corpo(dono, dono.socio));
    expect([a.status, a.body.data.status, a.body.data.irrfCents]).toEqual([201, 'POSTED', 0]);
    const b = await criar(dono, corpo(dono, dono.socio, { dataEvento: '2026-03-20' }));
    expect([b.status, b.body.data.status, b.body.data.irrfCents, b.body.data.liquidoCents]).toEqual([201, 'POSTED', 600_000, 2_400_000]);
    expect(b.body.data.memoria).toMatchObject({
      somaMesCents: 6_000_000,
      baseMesCents: 6_000_000,
      devidoMesCents: 600_000,
      jaRetidoCents: 0,
      irrfEventoCents: 600_000,
      eventos: [{ id: a.body.data.id, brutoCents: 3_000_000, irrfCents: 0, origemLucro: 'CORRENTE' }],
    });
    const es = await lancamentos(dono);
    expect(es).toHaveLength(2);
    expect(es[1].id).toBe(b.body.data.entryId);
    expect(pernas(es[0])).toEqual([['1.1.1.01', 0, 3_000_000], ['2.3.1.01', 3_000_000, 0]]); // sem IRRF, sem a perna
    expect(pernas(es[1])).toEqual([['1.1.1.01', 0, 2_400_000], ['2.1.7.03', 0, 600_000], ['2.3.1.01', 3_000_000, 0]]);
    const ev = await prisma.auditEvent.findFirst({ where: { eventType: 'profit_distribution.created', targetId: b.body.data.id } });
    expect(JSON.parse(ev?.payload ?? '{}')).toMatchObject({ distributionId: b.body.data.id, partnerId: dono.socio, irrfCents: '600000' });
    expect(ev?.payload).not.toContain(CPF);
  });

  it('item 12: três unidades da mesma PJ somam no mês do mesmo CPF (20k + 20k + 20k ⇒ o 3º retém 6k)', async () => {
    const dono = await cenario();
    const u2 = await unidade(dono.id, `${dono.unitId}-b`);
    const u3 = await unidade(dono.id, `${dono.unitId}-c`);
    const r: number[] = [];
    for (const u of [dono, u2, u3]) {
      const x = await criar(dono, corpo(u, dono.socio, { brutoCents: 2_000_000 }));
      expect(x.status).toBe(201);
      r.push(x.body.data.irrfCents);
    }
    expect(r).toEqual([0, 0, 600_000]);
  });

  it('itens 12 e 14: 30k de transição + 30k corrente ⇒ retém 3k; aprovação até 31/01/2026 aceita, depois → 400; sem a liminar, 20/01 → 400', async () => {
    const dono = await cenario();
    const ato = await prisma.sourceDocument.create({ data: { userId: dono.id, unitId: dono.unitId, sourceType: 'ato.aprovacao.lucros', description: 'ata' } });
    const transicao = { origemLucro: 'TRANSICAO', anoResultado: 2025, aprovadoEm: '2026-01-20', atoSourceDocumentId: ato.id };
    const t = await criar(dono, corpo(dono, dono.socio, transicao));
    expect([t.status, t.body.data.irrfCents]).toEqual([201, 0]);
    expect(t.body.data.memoria.transicaoAprovacaoAte).toEqual({ linhaId: 'ird-transicao-2026-01-31', valor: '2026-01-31' });
    const c = await criar(dono, corpo(dono, dono.socio, { dataEvento: '2026-03-11' }));
    expect([c.status, c.body.data.irrfCents]).toEqual([201, 300_000]);
    expect(c.body.data.memoria).toMatchObject({ somaMesCents: 6_000_000, baseMesCents: 3_000_000, devidoMesCents: 300_000 });

    const tarde = await criar(dono, corpo(dono, dono.socio, { ...transicao, aprovadoEm: '2026-02-02' }));
    expect([tarde.status, tarde.body.code]).toEqual([400, 'TRANSICAO_FORA_DO_PRAZO']);
    const outroDono = await criar(dono, corpo(dono, dono.socio, { ...transicao, atoSourceDocumentId: 'ato-que-nao-existe' }));
    expect(outroDono.status).toBe(404);

    // Se o plenário cassar a liminar, a linha de 31/01/2026 é revogada e a de 31/12/2025 volta a valer.
    const legal = getFactory().getLegalParameterService();
    await prisma.legalParameter.update({ where: { id: 'ird-transicao-2026-01-31' }, data: { status: 'REVOKED' } });
    try {
      await legal.aquecer();
      const semLiminar = await criar(dono, corpo(dono, dono.socio, { ...transicao, dataEvento: '2026-04-10' }));
      expect([semLiminar.status, semLiminar.body.code]).toEqual([400, 'TRANSICAO_FORA_DO_PRAZO']);
    } finally {
      await prisma.legalParameter.update({ where: { id: 'ird-transicao-2026-01-31' }, data: { status: 'PUBLISHED' } });
      await legal.aquecer();
    }
  });

  it('PAIS-NA-BORDA-F3 item 22 (FIM_RESULTADO_TRANSICAO_LUCROS): 2025 aceita, 2026 → 400 com a mensagem de antes; sem a linha → 400 PARAMETRO_LEGAL_AUSENTE, e o corrente segue', async () => {
    const dono = await cenario();
    const ato = await prisma.sourceDocument.create({ data: { userId: dono.id, unitId: dono.unitId, sourceType: 'ato.aprovacao.lucros', description: 'ata' } });
    const transicao = { origemLucro: 'TRANSICAO', anoResultado: 2025, aprovadoEm: '2026-01-20', atoSourceDocumentId: ato.id };
    const fora = await criar(dono, corpo(dono, dono.socio, { ...transicao, anoResultado: 2026 }));
    expect([fora.status, JSON.stringify(fora.body)]).toEqual([400, expect.stringContaining('TRANSICAO exige anoResultado ≤ 2025')]);
    const legal = getFactory().getLegalParameterService();
    await prisma.legalParameter.update({ where: { id: 'lp-marco-lucros-fim-transicao' }, data: { status: 'REVOKED' } });
    try {
      await legal.aquecer();
      const semLinha = await criar(dono, corpo(dono, dono.socio, transicao));
      expect([semLinha.status, semLinha.body.code]).toEqual([400, 'PARAMETRO_LEGAL_AUSENTE']);
      expect(await lancamentos(dono)).toHaveLength(0);
      expect((await criar(dono, corpo(dono, dono.socio))).status).toBe(201);
    } finally {
      await prisma.legalParameter.update({ where: { id: 'lp-marco-lucros-fim-transicao' }, data: { status: 'PUBLISHED' } });
      await legal.aquecer();
    }
    expect((await criar(dono, corpo(dono, dono.socio, transicao))).status).toBe(201);
  });

  it('PAIS-NA-BORDA-F3 item 22 (A1 da revisão): o teto do ano é número, não texto — 10000, 20250 e 202500 → 400 na prévia e no create, como na main; 999, 0 e -1 seguem aceitos', async () => {
    const dono = await cenario();
    const ato = await prisma.sourceDocument.create({ data: { userId: dono.id, unitId: dono.unitId, sourceType: 'ato.aprovacao.lucros', description: 'ata' } });
    const transicao = { origemLucro: 'TRANSICAO', aprovadoEm: '2026-01-20', atoSourceDocumentId: ato.id };
    for (const anoResultado of [10000, 20250, 202500]) {
      const entrada = corpo(dono, dono.socio, { ...transicao, anoResultado });
      const previa = await request(app).post(`${BASE}/preview`).set(authHeader(dono)).send(entrada);
      for (const fora of [previa, await criar(dono, entrada)]) {
        expect([anoResultado, fora.status, JSON.stringify(fora.body)]).toEqual([anoResultado, 400, expect.stringContaining('TRANSICAO exige anoResultado ≤ 2025')]);
      }
    }
    expect(await lancamentos(dono)).toHaveLength(0);
    for (const anoResultado of [999, 0, -1]) {
      expect([anoResultado, (await criar(dono, corpo(dono, dono.socio, { ...transicao, anoResultado }))).status]).toEqual([anoResultado, 201]);
    }
  });

  it('item 13 (L5): sócio PJ residente ⇒ IRRF 0 em 60k, sem somar com ninguém', async () => {
    const dono = await cenario();
    const r = await criar(dono, corpo(dono, dono.socioPj, { brutoCents: 6_000_000 }));
    expect([r.status, r.body.data.irrfCents, r.body.data.memoria.tipoPessoa]).toEqual([201, 0, 'PJ']);
  });

  it('item 4 (F-IRD-7): sócio não residente ⇒ 400 SOCIO_NAO_RESIDENTE_FORA_DO_ESCOPO, na prévia e na gravação', async () => {
    const dono = await cenario();
    const r = await criar(dono, corpo(dono, dono.socioExterior));
    expect([r.status, r.body.code]).toEqual([400, 'SOCIO_NAO_RESIDENTE_FORA_DO_ESCOPO']);
    const p = await request(app).post(`${BASE}/preview`).set(authHeader(dono)).send(corpo(dono, dono.socioExterior));
    expect([p.status, p.body.code]).toEqual([400, 'SOCIO_NAO_RESIDENTE_FORA_DO_ESCOPO']);
  });

  it('item 11 (F-IRD-9): CREDITO credita dividendos a pagar do perfil; natureza errada → 400; EMPREGO credita o capital', async () => {
    const dono = await cenario();
    const { contraAccountId: _c, ...semContra } = corpo(dono, dono.socio, { evento: 'CREDITO', brutoCents: 6_000_000 });
    const cr = await criar(dono, semContra);
    expect([cr.status, cr.body.data.contraAccountId, cr.body.data.irrfCents]).toEqual([201, dono.ids['2.1.7.01'], 600_000]);
    expect(pernas((await lancamentos(dono))[0])).toEqual([['2.1.7.01', 0, 5_400_000], ['2.1.7.03', 0, 600_000], ['2.3.1.01', 6_000_000, 0]]);

    expect((await criar(dono, corpo(dono, dono.socio, { debitoAccountId: dono.ids['1.1.1.01'] }))).status).toBe(400);
    expect((await criar(dono, corpo(dono, dono.socio, { evento: 'EMPREGO' }))).status).toBe(400); // banco não é capital
    const emp = await criar(dono, corpo(dono, dono.socio, { evento: 'EMPREGO', contraAccountId: dono.ids['2.3.2.01'], dataEvento: '2026-04-10' }));
    expect([emp.status, emp.body.data.contraAccountId]).toEqual([201, dono.ids['2.3.2.01']]);
  });

  it('item 15 (F-IRD-5R): 40k já no mês → teto 10k e sugestão de mover o excedente; a prévia não grava', async () => {
    const dono = await cenario();
    await criar(dono, corpo(dono, dono.socio, { brutoCents: 4_000_000 }));
    const antes = await prisma.profitDistributionEvent.count({ where: { userId: dono.id } });
    const p = await request(app).post(`${BASE}/preview`).set(authHeader(dono)).send(corpo(dono, dono.socio, { brutoCents: 2_000_000 }));
    expect(p.status).toBe(200);
    expect(p.body.data).toMatchObject({ tetoSemRetencaoCents: 1_000_000, irrfEventoCents: 600_000, sugestao: 'MOVER_EXCEDENTE_MES_SEGUINTE', brutoMinimoCents: null });
    expect(await prisma.profitDistributionEvent.count({ where: { userId: dono.id } })).toBe(antes);
  });

  it('item 16: 49k + 2k → 422 RETENCAO_EXCEDE_PAGAMENTO com o bruto mínimo; nada grava', async () => {
    const dono = await cenario();
    await criar(dono, corpo(dono, dono.socio, { brutoCents: 4_900_000 }));
    const r = await criar(dono, corpo(dono, dono.socio, { brutoCents: 200_000 }));
    expect([r.status, r.body.code, r.body.details]).toEqual([422, 'RETENCAO_EXCEDE_PAGAMENTO', { brutoMinimoCents: 544_444, irrfEventoCents: 510_000 }]);
    expect(await prisma.profitDistributionEvent.count({ where: { userId: dono.id } })).toBe(1);
    const p = await request(app).post(`${BASE}/preview`).set(authHeader(dono)).send(corpo(dono, dono.socio, { brutoCents: 200_000 }));
    expect(p.body.data).toMatchObject({ sugestao: 'AUMENTAR_BRUTO', brutoMinimoCents: 544_444 });
  });

  it('item 17: período fechado ⇒ ACCOUNTING_PERIOD_NOT_OPEN e nada grava (nem evento, nem lançamento)', async () => {
    const dono = await cenario({ marcoFechado: true });
    const r = await criar(dono, corpo(dono, dono.socio));
    expect(r.body.code).toBe('ACCOUNTING_PERIOD_NOT_OPEN');
    expect(await prisma.profitDistributionEvent.count({ where: { userId: dono.id } })).toBe(0);
    expect(await lancamentos(dono)).toHaveLength(0);
  });

  it('item 17 (commit 2 — CAS): crash entre o postEntry e o CAS ⇒ pendente; reconcile reaproveita o lançamento (sem 2º)', async () => {
    const dono = await cenario();
    const spy = jest.spyOn(ProfitDistributionRepository.prototype, 'markPosted').mockRejectedValueOnce(new Error('crash entre commits'));
    const r = await criar(dono, corpo(dono, dono.socio, { brutoCents: 6_000_000 }));
    spy.mockRestore();
    expect([r.status, r.body.data.status, r.body.data.entryId]).toEqual([201, 'PENDING_POST', null]);
    expect(await lancamentos(dono)).toHaveLength(1); // o commit 1 do razão aconteceu
    const rec = await request(app).post(`${BASE}/${r.body.data.id}/lancamento`).set(authHeader(dono)).send({ unitId: dono.unitId });
    expect([rec.status, rec.body.data.status]).toEqual([200, 'POSTED']);
    const es = await lancamentos(dono);
    expect(es).toHaveLength(1);
    expect(rec.body.data.entryId).toBe(es[0].id);
  });

  it('item 17 (reconcile): 2ª chamada não lança de novo e devolve o mesmo entryId', async () => {
    const dono = await cenario();
    const spy = jest.spyOn(ProfitDistributionRepository.prototype, 'markPosted').mockRejectedValueOnce(new Error('crash entre commits'));
    const r = await criar(dono, corpo(dono, dono.socio));
    spy.mockRestore();
    const rec = () => request(app).post(`${BASE}/${r.body.data.id}/lancamento`).set(authHeader(dono)).send({ unitId: dono.unitId });
    const um = await rec();
    const dois = await rec();
    expect([um.body.data.status, dois.body.data.status]).toEqual(['POSTED', 'POSTED']);
    expect(dois.body.data.entryId).toBe(um.body.data.entryId);
    expect(await lancamentos(dono)).toHaveLength(1);
  });

  it('item 18 (F-IRD-10): sem lucro no razão ⇒ aviso, sem bloquear; com receita do ano que cobre ⇒ sem aviso', async () => {
    const dono = await cenario();
    const sem = await criar(dono, corpo(dono, dono.socio, { brutoCents: 1_000_000 }));
    expect([sem.status, sem.body.data.status]).toEqual([201, 'POSTED']);
    expect(sem.body.data.avisoSaldoLucro).toContain('IN 1.500 art. 8º § 1º');

    const scope = resolveAccountingScopeInternal({ userId: dono.id }, dono.unitId);
    await getFactory().getPostingService().postEntry(scope, {
      unitId: dono.unitId,
      date: '2026-02-10',
      description: 'receita',
      sourceType: 'manual',
      lines: [{ accountCode: '1.1.1.01', debitCents: 5_000_000, creditCents: 0 }, { accountCode: '3.1', debitCents: 0, creditCents: 5_000_000 }],
    });
    // 10k já distribuídos + 20k novos = 30k ≤ 50k de resultado (o débito do 1º em lucros acumulados não conta duas vezes)
    const com = await criar(dono, corpo(dono, dono.socio, { brutoCents: 2_000_000, dataEvento: '2026-03-11' }));
    expect(com.body.data.avisoSaldoLucro).toBeNull();
    const demais = await criar(dono, corpo(dono, dono.socio, { brutoCents: 2_100_000, dataEvento: '2026-03-12' }));
    expect(demais.body.data.avisoSaldoLucro).not.toBeNull(); // 51k > 50k
  });

  it('item 19 (L6, F-IRD-3): no Simples retém igual — 60k ⇒ 6k', async () => {
    const dono = await cenario({ regime: 'SIMPLES' });
    const r = await criar(dono, corpo(dono, dono.socio, { brutoCents: 6_000_000 }));
    expect([r.status, r.body.data.irrfCents]).toEqual([201, 600_000]);
  });

  it('item 20 (F-IRD-8): cancelar o do meio → 409 nomeando o último pelo sócio + data; o último → estorno e CANCELLED', async () => {
    const dono = await cenario();
    const a = await criar(dono, corpo(dono, dono.socio));
    const b = await criar(dono, corpo(dono, dono.socio, { dataEvento: '2026-03-20' }));
    const cancelar = (id: string) => request(app).post(`${BASE}/${id}/cancel`).set(authHeader(dono)).send({ unitId: dono.unitId, motivo: 'erro de digitação' });
    const meio = await cancelar(a.body.data.id);
    expect([meio.status, meio.body.code]).toEqual([409, 'NAO_E_O_ULTIMO_DO_MES']);
    expect(meio.body.message).toContain('distribuição a Sócio Teste em 20/03/2026'); // sem o cuid (FIX-MENSAGENS-ID-INTERNO lote 3)
    expect((await prisma.journalEntry.findUnique({ where: { id: a.body.data.entryId } }))?.status).toBe('Posted');

    const ult = await cancelar(b.body.data.id);
    expect([ult.status, ult.body.data.status]).toEqual([200, 'CANCELLED']);
    expect((await prisma.journalEntry.findUnique({ where: { id: b.body.data.entryId } }))?.status).toBe('Reversed');
    // depois de cancelado o último, o anterior vira o último e pode ser cancelado
    expect((await cancelar(a.body.data.id)).status).toBe(200);
    expect((await cancelar(a.body.data.id)).status).toBe(409); // já cancelado
  });

  it('item 21 (L8): resumo do DARF 1841 da competência — total retido, eventos com retenção e vencimento 20/04/2026', async () => {
    const dono = await cenario();
    await criar(dono, corpo(dono, dono.socio));
    const b = await criar(dono, corpo(dono, dono.socio, { dataEvento: '2026-03-20' }));
    const r = await request(app).get(`${BASE}/irrf`).set(authHeader(dono)).query({ unitId: dono.unitId, competencia: '2026-03' });
    expect(r.status).toBe(200);
    expect(r.body.data).toEqual({ competencia: '2026-03', codigoReceita: '1841', totalCents: 600_000, vencimento: '2026-04-20', eventos: [b.body.data.id] });
  });

  it('tenancy: id de outra PJ → 404', async () => {
    const dono = await cenario();
    const outro = await cenario();
    const a = await criar(dono, corpo(dono, dono.socio));
    expect((await request(app).get(`${BASE}/${a.body.data.id}`).set(authHeader(outro)).query({ unitId: outro.unitId })).status).toBe(404);
    expect((await criar(outro, corpo(outro, dono.socio))).status).toBe(404);
  });

  // FIX-MENSAGENS-ID-INTERNO lote 3 (FIX-TESTES item 5; F-MSG-1 a, F-MSG-2 a1). Rótulo ratificado pelo dono (chat, 05/11, regra 5:
  // a distribuição não tem tela): "distribuição a <nome do sócio> em dd/mm/aaaa". Conta do perfil fiscal sumida nomeia o papel dela.
  describe('FIX-MENSAGENS-ID-INTERNO lote 3 — a mensagem nomeia a distribuição por sócio + data, nunca pelo cuid', () => {
    /** Status certo, a mensagem contém o rótulo e não contém nenhum dos cuids. A `msg` vai no objeto para o diff mostrá-la. */
    const nomeiaSemId = (res: request.Response, status: number, rotulo: string, ...ids: string[]) => {
      const msg = String(res.body.message);
      expect({ status: res.status, nomeiaRotulo: msg.includes(rotulo), cuidNaMensagem: ids.filter((id) => msg.includes(id)), msg }).toEqual({
        status,
        nomeiaRotulo: true,
        cuidNaMensagem: [],
        msg,
      });
    };
    const cancelar = (dono: Dono, id: string) => request(app).post(`${BASE}/${id}/cancel`).set(authHeader(dono)).send({ unitId: dono.unitId, motivo: 'erro de digitação' });

    it('ProfitDistributionService:269 — distribuição que mudou de status durante o cancelamento (409) nomeia a distribuição, não o cuid', async () => {
      const dono = await cenario();
      const a = await criar(dono, corpo(dono, dono.socio));
      expect(a.status).toBe(201);
      const spy = jest.spyOn(ProfitDistributionRepository.prototype, 'markCancelled').mockResolvedValueOnce(false);
      try {
        const res = await cancelar(dono, a.body.data.id);
        nomeiaSemId(res, 409, 'distribuição a Sócio Teste em 10/03/2026', a.body.data.id);
      } finally {
        spy.mockRestore();
      }
    });

    it('ProfitDistributionService:408 — lançamento da distribuição estornado fora do fluxo (400) nomeia a distribuição, não o cuid do evento nem do lançamento', async () => {
      const dono = await cenario();
      const spy = jest.spyOn(ProfitDistributionRepository.prototype, 'markPosted').mockRejectedValueOnce(new Error('crash entre commits'));
      const r = await criar(dono, corpo(dono, dono.socio));
      spy.mockRestore();
      expect(r.body.data.status).toBe('PENDING_POST');
      const [lancamento] = await lancamentos(dono);
      await prisma.journalEntry.update({ where: { id: lancamento.id }, data: { status: 'Reversed' } });
      const res = await request(app).post(`${BASE}/${r.body.data.id}/lancamento`).set(authHeader(dono)).send({ unitId: dono.unitId });
      nomeiaSemId(res, 400, 'distribuição a Sócio Teste em 10/03/2026', r.body.data.id, lancamento.id);
    });

    it('ProfitDistributionService:455 — cancelar o do meio (409) nomeia a distribuição que tem de ser cancelada antes, não o cuid dela', async () => {
      const dono = await cenario();
      const a = await criar(dono, corpo(dono, dono.socio));
      const b = await criar(dono, corpo(dono, dono.socio, { dataEvento: '2026-03-20' }));
      const res = await cancelar(dono, a.body.data.id);
      expect(res.body.code).toBe('NAO_E_O_ULTIMO_DO_MES');
      nomeiaSemId(res, 409, 'distribuição a Sócio Teste em 20/03/2026', a.body.data.id, b.body.data.id);
    });

    it('ProfitDistributionService:464 — conta de dividendos a pagar do perfil fiscal apagada (404) nomeia o papel da conta, não o cuid', async () => {
      const dono = await cenario();
      await prisma.account.update({ where: { id: dono.ids['2.1.7.01'] }, data: { deletedAt: new Date() } });
      const { contraAccountId: _c, ...semContra } = corpo(dono, dono.socio, { evento: 'CREDITO' });
      const res = await criar(dono, semContra);
      nomeiaSemId(res, 404, 'dividendos a pagar', dono.ids['2.1.7.01']);
    });
  });

  // BE-INCR-CANCELAMENTO-CANCELLING PR-1 (lacuna L-20261124-060501-c4d3; forks F-CX-2 a e F-CX-3 a, dono, 25/11). A queda é
  // injetada nas costuras reais (o estorno e o `markCancelled`), com serviços, repositórios e SQLite reais.
  describe('CANCELLING PR-1 — o cancelamento da distribuição grava a intenção antes do estorno e retoma de onde parou', () => {
    const PRAZO = 20_000; // vários lançamentos por caso: folga para a máquina lenta do CI (L-20261217-012810-7cae)
    const cancelar = (dono: Dono, id: string, motivo?: string) => request(app).post(`${BASE}/${id}/cancel`).set(authHeader(dono)).send({ unitId: dono.unitId, ...(motivo ? { motivo } : {}) });
    const linha = (id: string) => prisma.profitDistributionEvent.findUniqueOrThrow({ where: { id } });
    const estornos = (entryId: string) => prisma.journalEntry.findMany({ where: { sourceType: 'reversal', sourceId: entryId } });
    const eventos = (id: string) =>
      prisma.auditEvent.findMany({ where: { targetId: id, eventType: { in: ['profit_distribution.cancel_requested', 'profit_distribution.cancelled'] } }, orderBy: { seq: 'asc' } });
    const trilha = async (id: string) => (await eventos(id)).map((e) => e.eventType);
    const COMPLETA = ['profit_distribution.cancel_requested', 'profit_distribution.cancelled'];
    const pendencia = (dono: Dono, id: string) => prisma.reconcilePendingItem.findFirst({ where: { userId: dono.id, unitId: dono.unitId, sourceType: 'profit_distribution.cancel', sourceId: id } });
    const escopo = (dono: Dono) => resolveAccountingScopeInternal({ userId: dono.id }, dono.unitId);
    const marco = (dono: Dono, status: 'OPEN' | 'HARD_CLOSED') => prisma.accountingPeriod.updateMany({ where: { userId: dono.id, year: 2026, month: 3 }, data: { status } });
    const quedaNoEstorno = () => jest.spyOn(PostingService.prototype, 'reverseEntry').mockRejectedValueOnce(new Error('queda antes do estorno'));
    const quedaNaConclusao = () => jest.spyOn(ProfitDistributionRepository.prototype, 'markCancelled').mockRejectedValueOnce(new Error('queda depois do estorno'));
    const estornar = PostingService.prototype.reverseEntry;
    afterEach(() => jest.restoreAllMocks());

    it('item 1.3: gate ⇒ nada persiste (não é o último, período fechado e lançamento conciliado recusam antes da intenção e do estorno)', async () => {
      const dono = await cenario();
      const a = (await criar(dono, corpo(dono, dono.socio))).body.data;
      const b = (await criar(dono, corpo(dono, dono.socio, { dataEvento: '2026-03-20' }))).body.data;
      const intacto = async (x: { id: string; entryId: string }) => [(await linha(x.id)).status, (await estornos(x.entryId)).length, await trilha(x.id), await pendencia(dono, x.id)];

      expect((await cancelar(dono, a.id)).body.code).toBe('NAO_E_O_ULTIMO_DO_MES');
      expect(await intacto(a)).toEqual(['POSTED', 0, [], null]);

      await prisma.journalEntry.update({ where: { id: b.entryId }, data: { status: 'Reconciled' } });
      const conciliado = await cancelar(dono, b.id);
      expect([conciliado.status, conciliado.body.message]).toEqual([400, expect.stringContaining('conciliado')]);
      expect(await intacto(b)).toEqual(['POSTED', 0, [], null]);
      await prisma.journalEntry.update({ where: { id: b.entryId }, data: { status: 'Posted' } });

      await marco(dono, 'HARD_CLOSED');
      const fechado = await cancelar(dono, b.id);
      expect([fechado.status, fechado.body.code]).toEqual([422, 'ACCOUNTING_PERIOD_NOT_OPEN']);
      expect(await intacto(b)).toEqual(['POSTED', 0, [], null]);
    }, PRAZO);

    it('item 1.3: queda ENTRE a intenção e o estorno ⇒ CANCELLING com o razão intacto; a nova chamada estorna uma vez e conclui com a data e o motivo gravados', async () => {
      const dono = await cenario();
      const { id, entryId } = (await criar(dono, corpo(dono, dono.socio))).body.data;
      quedaNoEstorno();
      expect((await cancelar(dono, id, 'erro de digitação')).status).toBe(500);
      const presa = await linha(id);
      expect([presa.status, presa.cancelledById, presa.cancelReason, presa.cancelledAt, (await estornos(entryId)).length]).toEqual(['CANCELLING', dono.id, 'erro de digitação', null, 0]);
      const [pedido] = await eventos(id);
      expect(JSON.parse(pedido.payload)).toEqual({ distributionId: id, reversalDate: '2026-03-10', reasonPresent: 'true' }); // sem o texto do motivo
      expect(await pendencia(dono, id)).toMatchObject({ reasonCode: 'CANCEL_REDRIVE_FAILED', resolvedAt: null, alertedAt: null });

      const de2 = await cancelar(dono, id, 'outro motivo');
      expect([de2.status, de2.body.data.status]).toEqual([200, 'CANCELLED']);
      const [estorno, ...mais] = await estornos(entryId);
      expect([estorno.date.toISOString().slice(0, 10), mais.length]).toEqual(['2026-03-10', 0]);
      expect([(await linha(id)).cancelReason, await trilha(id)]).toEqual(['erro de digitação', COMPLETA]);
      expect((await pendencia(dono, id))?.resolvedAt).not.toBeNull();
    }, PRAZO);

    it('item 1.3: queda ENTRE o estorno e a conclusão ⇒ CANCELLING; com o período já fechado, a nova chamada conclui sem 2º estorno', async () => {
      const dono = await cenario();
      const { id, entryId } = (await criar(dono, corpo(dono, dono.socio))).body.data;
      quedaNaConclusao();
      expect((await cancelar(dono, id)).status).toBe(500);
      expect([(await linha(id)).status, (await estornos(entryId)).length, await trilha(id)]).toEqual(['CANCELLING', 1, ['profit_distribution.cancel_requested']]);

      await marco(dono, 'HARD_CLOSED');
      const de2 = await cancelar(dono, id);
      expect([de2.status, de2.body.data.status, (await estornos(entryId)).length, await trilha(id)]).toEqual([200, 'CANCELLED', 1, COMPLETA]);
      const de3 = await cancelar(dono, id); // F-CX-2, pergunta derivada: o 409 de hoje fica
      expect([de3.status, de3.body.code]).toEqual([409, 'DISTRIBUICAO_NAO_POSTADA']);
    }, PRAZO);

    it('dois cancelamentos simultâneos ⇒ um só estorno, uma só trilha e nenhuma pendência aberta, mesmo que o 1º falhe depois de o 2º concluir', async () => {
      for (const primeiroFalha of [false, true]) {
        const dono = await cenario();
        const { id, entryId } = (await criar(dono, corpo(dono, dono.socio))).body.data;
        let segundo: request.Response | undefined;
        // O 2º cancelamento entra inteiro entre a intenção e o estorno do 1º: intercalação fixa, não depende do relógio.
        jest.spyOn(PostingService.prototype, 'reverseEntry').mockImplementationOnce(async function (this: PostingService, ...args) {
          segundo = await cancelar(dono, id);
          if (primeiroFalha) throw new Error('banco ocupado');
          return estornar.apply(this, args);
        });
        const primeiro = await cancelar(dono, id);
        expect([primeiro.status, primeiro.body.data?.status, segundo?.status, segundo?.body.data?.status]).toEqual([200, 'CANCELLED', 200, 'CANCELLED']);
        expect([(await estornos(entryId)).length, await trilha(id), await pendencia(dono, id)]).toEqual([1, COMPLETA, null]);
      }
    }, PRAZO);

    it('itens 1.6 e 1.7: em CANCELLING o evento ainda é o último e segue na soma e no DARF do mês; reconcileLancamento não relança', async () => {
      const dono = await cenario();
      const a = (await criar(dono, corpo(dono, dono.socio))).body.data;
      const b = (await criar(dono, corpo(dono, dono.socio, { dataEvento: '2026-03-20' }))).body.data; // 30k + 30k ⇒ este retém 6k
      quedaNaConclusao();
      await cancelar(dono, b.id);
      const anterior = await cancelar(dono, a.id);
      expect([anterior.status, anterior.body.code, (await linha(a.id)).status]).toEqual([409, 'NAO_E_O_ULTIMO_DO_MES', 'POSTED']);
      const rec = await request(app).post(`${BASE}/${b.id}/lancamento`).set(authHeader(dono)).send({ unitId: dono.unitId });
      expect([rec.status, rec.body.data.status, (await lancamentos(dono)).length]).toEqual([200, 'CANCELLING', 2]);

      const leituras = async () => {
        const darf = await request(app).get(`${BASE}/irrf`).set(authHeader(dono)).query({ unitId: dono.unitId, competencia: '2026-03' });
        const previa = await request(app).post(`${BASE}/preview`).set(authHeader(dono)).send(corpo(dono, dono.socio, { dataEvento: '2026-03-25', brutoCents: 100_000 }));
        return [darf.body.data.totalCents, previa.body.data.somaMesCents];
      };
      expect(await leituras()).toEqual([600_000, 6_100_000]);
      await cancelar(dono, b.id);
      expect(await leituras()).toEqual([0, 3_100_000]);
      expect((await cancelar(dono, a.id)).status).toBe(200); // só agora o anterior virou o último
    }, PRAZO);

    it('F-IRD-8: evento lançado durante o CANCELLING (somou o preso no IRRF dele) trava a retomada antes do estorno e na conclusão; cancelado ele, a retomada conclui', async () => {
      for (const estornoJaFeito of [false, true]) {
        const dono = await cenario();
        const a = (await criar(dono, corpo(dono, dono.socio))).body.data;
        if (estornoJaFeito) quedaNaConclusao();
        else quedaNoEstorno();
        await cancelar(dono, a.id);
        const b = (await criar(dono, corpo(dono, dono.socio, { dataEvento: '2026-03-20' }))).body.data;
        expect(b.irrfCents).toBe(600_000);

        const presa = await cancelar(dono, a.id);
        expect([presa.status, presa.body.code, (await linha(a.id)).status, (await estornos(a.entryId)).length]).toEqual([409, 'NAO_E_O_ULTIMO_DO_MES', 'CANCELLING', estornoJaFeito ? 1 : 0]);
        expect(await pendencia(dono, a.id)).toMatchObject({ reasonCode: 'CANCEL_REDRIVE_FAILED', resolvedAt: null, alertedAt: null });

        expect((await cancelar(dono, b.id)).status).toBe(200);
        expect([(await cancelar(dono, a.id)).body.data?.status, (await estornos(a.entryId)).length, await trilha(a.id)]).toEqual(['CANCELLED', 1, COMPLETA]);
      }
    }, PRAZO);

    it('item 1.8: redriveCancelling conclui, classifica a falha e é no-op fora de CANCELLING; o rescan da bandeja o despacha por profit_distribution.cancel', async () => {
      const dono = await cenario();
      const { id, entryId } = (await criar(dono, corpo(dono, dono.socio))).body.data;
      const servico = getFactory().getProfitDistributionService();
      expect(await servico.redriveCancelling(escopo(dono), id)).toEqual({ outcome: 'completed' }); // POSTED: nada a concluir
      expect([(await linha(id)).status, (await estornos(entryId)).length]).toEqual(['POSTED', 0]);

      const espiao = jest.spyOn(PostingService.prototype, 'reverseEntry').mockRejectedValue(new Error('queda antes do estorno'));
      await cancelar(dono, id);
      expect(await servico.redriveCancelling(escopo(dono), id)).toEqual({ outcome: 'still_pending' });
      espiao.mockRestore();
      await marco(dono, 'HARD_CLOSED');
      expect(await servico.redriveCancelling(escopo(dono), id)).toEqual({ outcome: 'blocked', code: 'ACCOUNTING_PERIOD_NOT_OPEN' });
      const item = { sourceType: 'profit_distribution.cancel', sourceId: id };
      expect(await retryOneReconcilePendingItem(escopo(dono), item)).toEqual({ outcome: 'still_pending' });
      expect(await pendencia(dono, id)).toMatchObject({ reasonCode: 'ACCOUNTING_PERIOD_NOT_OPEN', resolvedAt: null, alertedAt: null });

      await marco(dono, 'OPEN');
      expect(await retryOneReconcilePendingItem(escopo(dono), item)).toEqual({ outcome: 'resolved' });
      expect(await servico.redriveCancelling(escopo(dono), id)).toEqual({ outcome: 'completed' }); // 2ª passada: idempotente
      expect([(await linha(id)).status, (await estornos(entryId)).length, await trilha(id)]).toEqual(['CANCELLED', 1, COMPLETA]);
      expect((await pendencia(dono, id))?.resolvedAt).not.toBeNull();
    }, PRAZO);
  });

  // Lacuna L-20261223-045240-411e; emenda de 23/12/2026 à F-IRD-8 (dono): "Só pode cancelar a última registrada, e não a de
  // data mais recente. Uma distribuição ainda em lançamento também conta."
  describe('F-IRD-8, emenda de 23/12 — só cancela a última distribuição registrada do sócio no mês', () => {
    const PRAZO = 30_000; // vários lançamentos por caso: folga para a máquina lenta do CI (L-20261217-012810-7cae)
    const cancelar = (dono: Dono, id: string) => request(app).post(`${BASE}/${id}/cancel`).set(authHeader(dono)).send({ unitId: dono.unitId });
    const lancar = (dono: Dono, id: string) => request(app).post(`${BASE}/${id}/lancamento`).set(authHeader(dono)).send({ unitId: dono.unitId });
    const nova = async (dono: Dono, dataEvento: string, extra: Record<string, unknown> = {}, partnerId = dono.socio) => {
      const r = await criar(dono, corpo(dono, partnerId, { dataEvento, ...extra }));
      expect(r.status).toBe(201);
      return r.body.data as { id: string; status: string; irrfCents: number };
    };
    const semLancar = async (dono: Dono, dataEvento: string) => {
      const queda = jest.spyOn(PostingService.prototype, 'postEntry').mockRejectedValueOnce(new Error('queda antes do lançamento'));
      const r = await nova(dono, dataEvento);
      queda.mockRestore();
      expect(r.status).toBe('PENDING_POST');
      return r;
    };
    const resposta = (r: request.Response) => [r.status, r.body.code ?? r.body.data.status];
    const RECUSA = [409, 'NAO_E_O_ULTIMO_DO_MES'];
    const CANCELADA = [200, 'CANCELLED'];
    const status = async (id: string) => (await prisma.profitDistributionEvent.findUniqueOrThrow({ where: { id } })).status;
    afterEach(() => jest.restoreAllMocks());

    it('30 mil em 20/03 e depois 30 mil em 10/03: a de 20/03 é recusada nomeando a de 10/03; cancelada a de 10/03, a de 20/03 cancela', async () => {
      const dono = await cenario();
      const primeira = await nova(dono, '2026-03-20');
      const retroativa = await nova(dono, '2026-03-10');
      expect([primeira.irrfCents, retroativa.irrfCents]).toEqual([0, 600_000]);
      const recusa = await cancelar(dono, primeira.id);
      expect(resposta(recusa)).toEqual(RECUSA);
      expect(recusa.body.message).toContain('distribuição a Sócio Teste em 10/03/2026');
      expect(await status(primeira.id)).toBe('POSTED');
      expect(resposta(await cancelar(dono, retroativa.id))).toEqual(CANCELADA);
      expect(resposta(await cancelar(dono, primeira.id))).toEqual(CANCELADA);
    }, PRAZO);

    it('a última registrada presa em PENDING_POST conta: a recusa diz para concluir o lançamento e cancelá-la, e esse caminho destrava', async () => {
      const dono = await cenario();
      const anterior = await nova(dono, '2026-03-10');
      const presa = await semLancar(dono, '2026-03-20');
      const recusa = await cancelar(dono, anterior.id);
      expect(resposta(recusa)).toEqual(RECUSA);
      expect(recusa.body.message).toContain('conclua o lançamento da distribuição a Sócio Teste em 20/03/2026 e depois a cancele');
      expect(await status(anterior.id)).toBe('POSTED');
      expect(resposta(await lancar(dono, presa.id))).toEqual([200, 'POSTED']);
      expect(resposta(await cancelar(dono, presa.id))).toEqual(CANCELADA);
      expect(resposta(await cancelar(dono, anterior.id))).toEqual(CANCELADA);
    }, PRAZO);

    it('sócio PJ: a mesma regra (a 2ª registrada, com data anterior, sai primeiro), com IRRF 0 em tudo', async () => {
      const dono = await cenario();
      const primeira = await nova(dono, '2026-03-20', { brutoCents: 6_000_000 }, dono.socioPj);
      const segunda = await nova(dono, '2026-03-10', { brutoCents: 6_000_000 }, dono.socioPj);
      expect([primeira.irrfCents, segunda.irrfCents]).toEqual([0, 0]);
      expect(resposta(await cancelar(dono, primeira.id))).toEqual(RECUSA);
      expect(resposta(await cancelar(dono, segunda.id))).toEqual(CANCELADA);
      expect(resposta(await cancelar(dono, primeira.id))).toEqual(CANCELADA);
      expect(await prisma.profitDistributionEvent.count({ where: { userId: dono.id, irrfCents: { gt: 0 } } })).toBe(0);
    }, PRAZO);

    it('outro sócio, outra competência e outro dono não bloqueiam', async () => {
      const [dono, vizinho] = [await cenario(), await cenario()];
      const minha = await nova(dono, '2026-03-20');
      await nova(dono, '2026-03-10', {}, dono.socioPj);
      await nova(dono, '2026-04-10');
      await nova(vizinho, '2026-03-10'); // o mesmo CPF, noutra empresa
      expect(resposta(await cancelar(dono, minha.id))).toEqual(CANCELADA);
    }, PRAZO);

    it('mesmo `createdAt`: o desempate é estável (id) e só uma das duas é a última', async () => {
      const dono = await cenario();
      const ids = [(await nova(dono, '2026-03-20')).id, (await nova(dono, '2026-03-10')).id].sort();
      await prisma.profitDistributionEvent.updateMany({ where: { id: { in: ids } }, data: { createdAt: new Date('2026-03-20T12:00:00Z') } });
      expect(resposta(await cancelar(dono, ids[0]))).toEqual(RECUSA);
      expect(resposta(await cancelar(dono, ids[1]))).toEqual(CANCELADA);
      expect(resposta(await cancelar(dono, ids[0]))).toEqual(CANCELADA);
    }, PRAZO);

    it('retomada do CANCELLING: a de data maior registrada antes não trava; a registrada depois (que a somou) trava, mesmo em PENDING_POST, até sair', async () => {
      const dono = await cenario();
      await nova(dono, '2026-03-20'); // registrada antes: não somou a próxima
      const presa = await nova(dono, '2026-03-10');
      jest.spyOn(ProfitDistributionRepository.prototype, 'markCancelled').mockRejectedValueOnce(new Error('queda depois do estorno'));
      expect((await cancelar(dono, presa.id)).status).toBe(500);
      const depois = await semLancar(dono, '2026-03-05');
      expect(resposta(await cancelar(dono, presa.id))).toEqual(RECUSA);
      expect(await status(presa.id)).toBe('CANCELLING');
      expect(resposta(await lancar(dono, depois.id))).toEqual([200, 'POSTED']);
      expect(resposta(await cancelar(dono, depois.id))).toEqual(CANCELADA);
      expect(resposta(await cancelar(dono, presa.id))).toEqual(CANCELADA); // sobrou só a de 20/03, registrada antes
    }, PRAZO);

    it('sócio PF, com TRANSICAO no meio: depois de cada cancelamento aceito, o IRRF das que ficaram é o de recalcular o mês do zero na ordem de registro', async () => {
      const MARCO = [
        { dataEvento: '2026-03-25', brutoCents: 3_000_000 },
        { dataEvento: '2026-03-10', brutoCents: 1_500_000, transicao: true },
        { dataEvento: '2026-03-20', brutoCents: 3_000_000 },
        { dataEvento: '2026-03-05', brutoCents: 2_000_000 },
      ];
      // Cada sequência tenta cancelar pelos índices de registro; a recusada não muda nada, e uma aceita tem de manter a conta certa.
      for (const tentativas of [[0, 1, 2, 3], [2, 0, 3, 1, 2, 0], [3, 2, 1, 0]]) {
        const dono = await cenario();
        const ato = await prisma.sourceDocument.create({ data: { userId: dono.id, unitId: dono.unitId, sourceType: 'ato.aprovacao.lucros', description: 'ata' } });
        const TRANSICAO = { origemLucro: 'TRANSICAO', anoResultado: 2025, aprovadoEm: '2026-01-20', atoSourceDocumentId: ato.id };
        const ids: string[] = [];
        for (const { dataEvento, brutoCents, transicao } of MARCO) ids.push((await nova(dono, dataEvento, { brutoCents, ...(transicao ? TRANSICAO : {}) })).id);

        const conferir = async (): Promise<number[]> => {
          const vivas = (await prisma.profitDistributionEvent.findMany({ where: { id: { in: ids }, status: { not: 'CANCELLED' } } })).sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
          const doZero: EventoDoMes[] = [];
          for (const { id, brutoCents, origemLucro } of vivas) {
            const { irrfEventoCents } = calcularMes(doZero, { brutoCents, origemLucro }, { aliquotaBp: 1000, limiteMensalCents: 5_000_000n }, 'PF');
            doZero.push({ id, brutoCents, origemLucro, irrfCents: irrfEventoCents });
          }
          expect(vivas.map((e) => e.irrfCents)).toEqual(doZero.map((e) => e.irrfCents));
          return vivas.map((e) => Number(e.irrfCents));
        };
        // 30 + 15 (transição) = 45 mil, sem retenção; a 3ª cruza os 50 mil e retém 10% de 60 mil; a 4ª, 10% de 20 mil.
        expect(await conferir()).toEqual([0, 0, 600_000, 200_000]);
        const aceitas: number[] = [];
        for (const i of tentativas) {
          if ((await cancelar(dono, ids[i])).status === 200) aceitas.push(i);
          await conferir();
        }
        expect(aceitas).toEqual([...aceitas].sort((a, b) => b - a)); // sempre da última registrada para trás
        expect(aceitas).toContain(3);
      }
    }, 60_000);

    // Lacuna L-20261223-051806-bfe4; dono, 23/12/2026, "Pode liberar": o lançamento já foi desfeito, o cancelamento sai sem novo estorno.
    describe('presa em PENDING_POST com o lançamento estornado à mão — cancela direto, sem novo estorno', () => {
      const razao = (dono: Dono) => prisma.journalEntry.count({ where: { userId: dono.id } });
      const linha = (id: string) => prisma.profitDistributionEvent.findUniqueOrThrow({ where: { id } });
      const trilhas = (id: string) =>
        prisma.auditEvent.findMany({ where: { targetId: id, eventType: { in: ['profit_distribution.cancel_requested', 'profit_distribution.cancelled'] } }, orderBy: { seq: 'asc' } });
      const estornarNoRazao = async (dono: Dono, lancamentoId: string, data = '2026-03-21') =>
        (await getFactory().getPostingService().reverseEntry(resolveAccountingScopeInternal({ userId: dono.id }, dono.unitId), { unitId: dono.unitId, lancamentoId, reversalPostingDate: data, reason: 'à mão' })).reversal;
      /** O lançamento entra e a queda impede o vínculo. */
      const semVinculo = async (dono: Dono, dataEvento = '2026-03-20', extra: Record<string, unknown> = {}) => {
        const queda = jest.spyOn(ProfitDistributionRepository.prototype, 'markPosted').mockRejectedValueOnce(new Error('queda antes do vínculo'));
        const { id, irrfCents } = await nova(dono, dataEvento, extra);
        queda.mockRestore();
        expect(await status(id)).toBe('PENDING_POST');
        return { id, irrfCents, entryId: (await prisma.journalEntry.findFirstOrThrow({ where: { userId: dono.id, sourceType: FONTE, sourceId: id } })).id };
      };
      const presaEstornada = async (dono: Dono, dataEvento?: string, extra?: Record<string, unknown>) => {
        const presa = await semVinculo(dono, dataEvento, extra);
        return { ...presa, estorno: await estornarNoRazao(dono, presa.entryId) };
      };

      // CANCELLING PR-2, item 2.11 (F-RD-3 b; dono, 25/11): o que a queda deixou, o job conclui; o estornado à mão só sai pela pessoa.
      describe('redriveLancamento — o re-drive do PENDING_POST que o job chama', () => {
        const escopo = (dono: Dono) => resolveAccountingScopeInternal({ userId: dono.id }, dono.unitId);
        const redrive = (dono: Dono, id: string) => getFactory().getProfitDistributionService().redriveLancamento(escopo(dono), id);
        const bandeja = (dono: Dono, id: string) => prisma.reconcilePendingItem.findMany({ where: { userId: dono.id, sourceType: 'profit_distribution.lancamento', sourceId: id } });
        const noRazao = (dono: Dono) => prisma.journalEntry.findMany({ where: { userId: dono.id }, include: { postings: { orderBy: { id: 'asc' } } }, orderBy: { createdAt: 'asc' } });

        it('queda antes do lançamento: lança uma vez, na data gravada, e vincula; repetir não lança de novo', async () => {
          const dono = await cenario();
          const id = (await semLancar(dono, '2026-03-20')).id;
          expect(await lancamentos(dono)).toHaveLength(0);
          expect(await redrive(dono, id)).toEqual({ outcome: 'completed' });
          const [l, ...resto] = await lancamentos(dono);
          expect([l.date.toISOString().slice(0, 10), resto.length]).toEqual(['2026-03-20', 0]);
          expect(await linha(id)).toMatchObject({ status: 'POSTED', entryId: l.id });
          expect(await redrive(dono, id)).toEqual({ outcome: 'completed' });
          expect(await lancamentos(dono)).toHaveLength(1);
          expect(await bandeja(dono, id)).toEqual([]);
        }, PRAZO);

        it('queda depois do lançamento: só vincula o que já está no razão, sem tocar nele', async () => {
          const dono = await cenario();
          const { id, entryId } = await semVinculo(dono);
          const antes = await noRazao(dono);
          expect(await redrive(dono, id)).toEqual({ outcome: 'completed' });
          expect(await linha(id)).toMatchObject({ status: 'POSTED', entryId });
          expect(await noRazao(dono)).toEqual(antes);
        }, PRAZO);

        it('estornado à mão: três ciclos depois o registro e o razão estão iguais e nada foi à bandeja; a pessoa ainda cancela', async () => {
          const dono = await cenario();
          const { id } = await presaEstornada(dono);
          const antes = [await linha(id), await noRazao(dono)];
          for (let i = 0; i < 3; i++) expect(await redrive(dono, id)).toEqual({ outcome: 'completed' });
          expect([await linha(id), await noRazao(dono)]).toEqual(antes);
          expect(await bandeja(dono, id)).toEqual([]);
          expect((await cancelar(dono, id)).status).toBe(200);
        }, PRAZO);

        it('o estorno manual chega entre a leitura e a gravação: a releitura na tx recusa o vínculo, e nada vai à bandeja', async () => {
          const dono = await cenario();
          const { id, entryId } = await semVinculo(dono);
          const real = ProfitDistributionRepository.prototype.runTransaction;
          jest.spyOn(ProfitDistributionRepository.prototype, 'runTransaction').mockImplementationOnce(async function (this: ProfitDistributionRepository, fn) {
            await estornarNoRazao(dono, entryId);
            return real.call(this, fn);
          } as typeof real);
          expect(await redrive(dono, id)).toEqual({ outcome: 'completed' });
          expect(await linha(id)).toMatchObject({ status: 'PENDING_POST', entryId: null });
          expect(await bandeja(dono, id)).toEqual([]);
        }, PRAZO);

        it('período fechado: blocked com pendência transitória, sem lançar; reaberto, conclui e fecha a pendência', async () => {
          const dono = await cenario();
          const id = (await semLancar(dono, '2026-03-20')).id;
          const periodo = (status: 'HARD_CLOSED' | 'OPEN') => prisma.accountingPeriod.updateMany({ where: { userId: dono.id, year: 2026, month: 3 }, data: { status } });
          await periodo('HARD_CLOSED');
          expect(await redrive(dono, id)).toEqual({ outcome: 'blocked', code: 'ACCOUNTING_PERIOD_NOT_OPEN' });
          expect(await bandeja(dono, id)).toMatchObject([{ reasonCode: 'ACCOUNTING_PERIOD_NOT_OPEN', resolvedAt: null, alertedAt: null }]);
          expect(await lancamentos(dono)).toHaveLength(0);
          await periodo('OPEN');
          expect(await redrive(dono, id)).toEqual({ outcome: 'completed' });
          expect(await bandeja(dono, id)).toMatchObject([{ resolvedAt: expect.any(Date) }]);
        }, PRAZO);

        it('estornado à mão com a pendência já aberta: ela fecha, e a pessoa ainda cancela', async () => {
          const dono = await cenario();
          const { id, entryId } = await semVinculo(dono);
          jest.spyOn(ProfitDistributionRepository.prototype, 'markPosted').mockRejectedValueOnce(new Error('queda no vínculo'));
          expect(await redrive(dono, id)).toEqual({ outcome: 'still_pending' });
          expect(await bandeja(dono, id)).toMatchObject([{ resolvedAt: null }]);
          await estornarNoRazao(dono, entryId);
          expect(await redrive(dono, id)).toEqual({ outcome: 'completed' });
          expect(await bandeja(dono, id)).toMatchObject([{ resolvedAt: expect.any(Date) }]);
          expect((await cancelar(dono, id)).status).toBe(200);
        }, PRAZO);

        it('a releitura depois da falha também cai: a pendência sai com o erro original', async () => {
          const dono = await cenario();
          const { id } = await semVinculo(dono);
          jest.spyOn(ProfitDistributionRepository.prototype, 'markPosted').mockImplementationOnce(async () => {
            jest.spyOn(ProfitDistributionRepository.prototype, 'findById').mockRejectedValueOnce(new Error('banco fora na releitura'));
            throw new Error('queda no vínculo');
          });
          expect(await redrive(dono, id)).toEqual({ outcome: 'still_pending' });
          expect(await bandeja(dono, id)).toMatchObject([{ reasonDetail: expect.stringContaining('queda no vínculo'), resolvedAt: null }]);
        }, PRAZO);

        it('outra chamada conclui enquanto esta falha: nada vai à bandeja', async () => {
          const dono = await cenario();
          const { id } = await semVinculo(dono);
          jest.spyOn(ProfitDistributionRepository.prototype, 'runTransaction').mockImplementationOnce(async () => {
            expect((await lancar(dono, id)).status).toBe(200);
            throw new Error('queda depois que a outra concluiu');
          });
          expect(await redrive(dono, id)).toEqual({ outcome: 'completed' });
          expect(await linha(id)).toMatchObject({ status: 'POSTED' });
          expect(await bandeja(dono, id)).toEqual([]);
        }, PRAZO);

        it('o job: já concluído por outra via com a pendência ainda aberta — um ciclo a fecha, sem tocar no razão', async () => {
          const dono = await cenario();
          const { id } = await semVinculo(dono);
          jest.spyOn(ProfitDistributionRepository.prototype, 'markPosted').mockRejectedValueOnce(new Error('queda no vínculo'));
          expect(await redrive(dono, id)).toEqual({ outcome: 'still_pending' });
          expect((await lancar(dono, id)).status).toBe(200);
          await prisma.reconcilePendingItem.updateMany({ where: { sourceId: id }, data: { resolvedAt: null, lastSeenAt: new Date(Date.now() - 10 * 60_000) } });
          const antes = await noRazao(dono);
          expect(await redrive(dono, id)).toEqual({ outcome: 'completed' }); // a saída antecipada não olha a bandeja: quem fecha é o rescan, por onde o job passa
          expect(await bandeja(dono, id)).toMatchObject([{ resolvedAt: null }]);
          expect(await runSubledgerRedrive()).toMatchObject({ scanned: 1, resolved: 1, stillPending: 0 });
          expect(await bandeja(dono, id)).toMatchObject([{ resolvedAt: expect.any(Date) }]);
          expect([(await linha(id)).status, await noRazao(dono)]).toEqual(['POSTED', antes]);
        }, PRAZO);

        it('o job: carência, um ciclo vincula o lançamento vivo; o estornado à mão não é nem candidato em 3 ciclos', async () => {
          const dono = await cenario();
          const vivo = await semVinculo(dono);
          const estornado = await presaEstornada(dono, '2026-04-10');
          const envelhecer = () => prisma.profitDistributionEvent.updateMany({ where: { id: { in: [vivo.id, estornado.id] } }, data: { updatedAt: new Date(Date.now() - 10 * 60_000) } });
          await runSubledgerRedrive();
          expect((await linha(vivo.id)).status).toBe('PENDING_POST');
          await envelhecer();
          const antes = await noRazao(dono);
          for (let i = 0; i < 3; i++) await runSubledgerRedrive();
          expect([await linha(vivo.id), await linha(estornado.id)]).toMatchObject([{ status: 'POSTED', entryId: vivo.entryId }, { status: 'PENDING_POST', entryId: null }]);
          expect(await noRazao(dono)).toEqual(antes);
          expect([(await bandeja(dono, vivo.id)).length, await bandeja(dono, estornado.id)]).toEqual([1, []]);
        }, PRAZO);

        it('o job: preso em CANCELLING com o razão já estornado conclui em um ciclo, sem 2º estorno', async () => {
          const dono = await cenario();
          const { id } = await semVinculo(dono);
          await redrive(dono, id);
          jest.spyOn(ProfitDistributionRepository.prototype, 'markCancelled').mockRejectedValueOnce(new Error('queda'));
          expect((await cancelar(dono, id)).status).toBe(500);
          expect((await linha(id)).status).toBe('CANCELLING');
          const antes = (await noRazao(dono)).length;
          await prisma.profitDistributionEvent.update({ where: { id }, data: { updatedAt: new Date(Date.now() - 10 * 60_000) } });
          await prisma.reconcilePendingItem.updateMany({ where: { sourceId: id }, data: { lastSeenAt: new Date(Date.now() - 10 * 60_000) } });
          await runSubledgerRedrive();
          expect([(await linha(id)).status, (await noRazao(dono)).length]).toEqual(['CANCELLED', antes]);
        }, PRAZO);
      });

      it('200, um lançamento e um estorno antes e depois, vínculo, autor, motivo e uma trilha de cada; período fechado não impede; repetir dá o 409 de sempre', async () => {
        const dono = await cenario();
        const { id, entryId } = await presaEstornada(dono);
        await prisma.accountingPeriod.updateMany({ where: { userId: dono.id, year: 2026, month: 3 }, data: { status: 'HARD_CLOSED' } });
        const antes = await razao(dono);
        const c = await request(app).post(`${BASE}/${id}/cancel`).set(authHeader(dono)).send({ unitId: dono.unitId, motivo: 'lançada em dobro' });
        expect(resposta(c)).toEqual(CANCELADA);
        expect([antes, await razao(dono)]).toEqual([2, 2]);
        expect(await linha(id)).toMatchObject({ entryId, cancelledById: dono.id, cancelReason: 'lançada em dobro', cancelledAt: expect.any(Date) });
        const [pedido, ...resto] = await trilhas(id);
        expect(JSON.parse(pedido.payload)).toEqual({ distributionId: id, reversalDate: '2026-03-21', reasonPresent: 'true' }); // a data do estorno que existe
        expect([pedido.eventType, ...resto.map((e) => e.eventType)]).toEqual(['profit_distribution.cancel_requested', 'profit_distribution.cancelled']);
        expect(resposta(await cancelar(dono, id))).toEqual([409, 'DISTRIBUICAO_NAO_POSTADA']);
      }, PRAZO);

      it('sem lançamento, ou com lançamento vivo ou conciliado ⇒ 409 que manda concluir o lançamento; nada muda', async () => {
        for (const caso of ['sem lançamento', 'vivo', 'conciliado']) {
          const dono = await cenario();
          const id = caso === 'sem lançamento' ? (await semLancar(dono, '2026-03-20')).id : (await semVinculo(dono)).id;
          if (caso === 'conciliado') await prisma.journalEntry.updateMany({ where: { sourceId: id }, data: { status: 'Reconciled' } });
          const c = await cancelar(dono, id);
          expect([caso, ...resposta(c)]).toEqual([caso, 409, 'DISTRIBUICAO_NAO_POSTADA']);
          expect(c.body.message).toContain('distribuição a Sócio Teste em 20/03/2026 ainda não foi lançada: conclua o lançamento dela e depois a cancele');
          expect([await status(id), (await trilhas(id)).length]).toEqual(['PENDING_POST', 0]);
          if (caso !== 'conciliado') continue;
          const l = await lancar(dono, id); // o lançamento conciliado vale no razão: a saída não é cancelar
          expect([l.status, l.body.message]).toEqual([400, expect.stringContaining('está conciliado: desfaça a conciliação')]);
        }
      }, PRAZO);

      it('a ordem de registro vale para a presa; a anterior manda cancelá-la antes; cancelada, sai da soma, do DARF e da leitura da EFD-Reinf', async () => {
        const dono = await cenario();
        const anterior = await nova(dono, '2026-03-10', { brutoCents: 6_000_000 });
        const presa = await presaEstornada(dono);
        const posterior = await nova(dono, '2026-03-05');
        expect([anterior.irrfCents, presa.irrfCents, posterior.irrfCents]).toEqual([600_000, 300_000, 300_000]);
        expect(resposta(await cancelar(dono, presa.id))).toEqual(RECUSA); // a posterior a somou
        expect([await status(presa.id), (await linha(presa.id)).entryId]).toEqual(['PENDING_POST', null]);
        expect(resposta(await cancelar(dono, posterior.id))).toEqual(CANCELADA);

        const recusa = await cancelar(dono, anterior.id);
        expect(resposta(recusa)).toEqual(RECUSA);
        expect(recusa.body.message).toContain('cancele antes a distribuição a Sócio Teste em 20/03/2026');
        const concluir = await lancar(dono, presa.id);
        expect([concluir.status, concluir.body.message]).toEqual([400, expect.stringContaining('foi estornado fora do fluxo: cancele a distribuição')]);

        const leituras = async () => {
          const darf = await request(app).get(`${BASE}/irrf`).set(authHeader(dono)).query({ unitId: dono.unitId, competencia: '2026-03' });
          const previa = await request(app).post(`${BASE}/preview`).set(authHeader(dono)).send(corpo(dono, dono.socio, { dataEvento: '2026-03-25', brutoCents: 100_000 }));
          const reinf = await new ProfitDistributionRepository().listDaCompetencia(dono.id, '2026-03', STATUS_LANCADO);
          return [darf.body.data.totalCents, previa.body.data.somaMesCents, reinf.map((e) => e.id)];
        };
        expect(await leituras()).toEqual([900_000, 9_100_000, [anterior.id]]);
        expect(resposta(await cancelar(dono, presa.id))).toEqual(CANCELADA);
        expect(await leituras()).toEqual([600_000, 6_100_000, [anterior.id]]); // 10% de 60 mil: o mesmo de recalcular o mês do zero
        expect(resposta(await cancelar(dono, anterior.id))).toEqual(CANCELADA);
      }, PRAZO);

      it('estorno também estornado (o valor voltou ao razão) ⇒ recusa, e a saída indicada destrava', async () => {
        const dono = await cenario();
        const anterior = await nova(dono, '2026-03-10');
        const { id, estorno } = await presaEstornada(dono);
        const voltou = await estornarNoRazao(dono, estorno.id);
        const saida = `o estorno do lançamento foi estornado e o valor voltou ao razão: estorne o lançamento ${voltou.fiscalYear}/${String(voltou.entryNumber).padStart(4, '0')} e depois a cancele`;
        const [c, l] = [await cancelar(dono, id), await lancar(dono, id)];
        expect([...resposta(c), c.body.message]).toEqual([409, 'DISTRIBUICAO_NAO_POSTADA', expect.stringContaining(saida)]);
        expect([l.status, l.body.message]).toEqual([400, expect.stringContaining(saida)]);
        expect((await cancelar(dono, anterior.id)).body.message).toContain('cancele antes a distribuição'); // concluir não é saída
        expect([await status(id), (await trilhas(id)).length]).toEqual(['PENDING_POST', 0]);
        await estornarNoRazao(dono, voltou.id, '2026-03-23');
        expect(resposta(await cancelar(dono, id))).toEqual(CANCELADA);
      }, PRAZO);

      it('corrida com o lançamento: só um vence, e nunca sobra lançamento vivo com a distribuição cancelada', async () => {
        const vincular = ProfitDistributionRepository.prototype.markPosted;
        const abrirTx = ProfitDistributionRepository.prototype.runTransaction;
        // 1. O /lancamento leu o lançamento vivo; antes do vínculo dele, alguém estorna no razão e cancela.
        const dono = await cenario();
        const a = await semVinculo(dono);
        jest.spyOn(ProfitDistributionRepository.prototype, 'runTransaction').mockImplementationOnce(async function (this: ProfitDistributionRepository, fn) {
          await estornarNoRazao(dono, a.entryId);
          expect(resposta(await cancelar(dono, a.id))).toEqual(CANCELADA);
          return abrirTx.call(this, fn);
        } as typeof abrirTx);
        expect((await lancar(dono, a.id)).body.data.status).toBe('CANCELLED');
        expect([await status(a.id), await razao(dono), (await trilhas(a.id)).length]).toEqual(['CANCELLED', 2, 2]);
        // 2. O vínculo entra entre a leitura e a transação do cancelamento: recusa, e repetir conclui pelo caminho comum.
        const b = await presaEstornada(dono, '2026-04-10');
        jest.spyOn(ProfitDistributionRepository.prototype, 'runTransaction').mockImplementationOnce(async function (this: ProfitDistributionRepository, fn) {
          await vincular.call(this, dono.id, b.id, b.entryId);
          return abrirTx.call(this, fn);
        } as typeof abrirTx);
        const perdeu = await cancelar(dono, b.id);
        expect([perdeu.status, perdeu.body.message, await status(b.id)]).toEqual([409, expect.stringContaining('mudou de status durante o cancelamento'), 'POSTED']);
        expect(resposta(await cancelar(dono, b.id))).toEqual(CANCELADA);
        expect([await razao(dono), (await trilhas(b.id)).length]).toEqual([4, 2]);
        // 3. Dois cancelamentos juntos: uma trilha só.
        const c = await presaEstornada(dono, '2026-05-10');
        await Promise.all([cancelar(dono, c.id), cancelar(dono, c.id)]);
        expect([await status(c.id), await razao(dono), (await trilhas(c.id)).length]).toEqual(['CANCELLED', 6, 2]);
      }, PRAZO);

      it('outro dono recebe 404 e quem não pode gerir recebe 403; nada muda', async () => {
        const [dono, vizinho] = [await cenario(), await cenario()];
        const { id } = await presaEstornada(dono);
        expect((await cancelar(vizinho, id)).status).toBe(404);
        jest.spyOn(AccountingPolicy.prototype, 'canManageTaxAssessment').mockReturnValueOnce(false);
        expect((await cancelar(dono, id)).status).toBe(403);
        expect([await status(id), (await trilhas(id)).length]).toEqual(['PENDING_POST', 0]);
      }, PRAZO);

      it('POSTED com o lançamento estornado à mão já cancelava antes e segue igual, sem 2º estorno', async () => {
        const dono = await cenario();
        const { id } = await nova(dono, '2026-03-20');
        await estornarNoRazao(dono, (await linha(id)).entryId!);
        expect(resposta(await cancelar(dono, id))).toEqual(CANCELADA);
        expect([await razao(dono), (await trilhas(id)).length]).toEqual([2, 2]);
      }, PRAZO);
    });
  });
});
