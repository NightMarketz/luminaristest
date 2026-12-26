/**
 * BE-INCR-IRRF-DISTRIBUICAO PR-4 (BRIEF itens 27–31; F-IRD-11; lacunas L-IRD-4/5/6 de 23/10) — confirmação do JCP,
 * lançamento real, Parte A `system` do e-Lalur/e-Lacs, cancelamento e DARF 5706. Os nomes dos casos do item 27/28 são os
 * que o cabeçalho `atomicUntil` do InterestOnEquityService cita.
 *
 * Números: capital 1.000.000,00 + lucros acumulados 100.000,00 em 31/12/2025 ⇒ juros pela TJLP no T01 ≈ 25,2 mil;
 * sem receita no período, o limite é 50% dos lucros acumulados (50.000,00) ou os juros, o menor.
 */
import request from 'supertest';
import prisma from '@/lib/prisma';
import { getFactory } from '@/lib/factory';
import { JCP_STATUS_LANCADO } from '@/features/accounting/models/interestOnEquity';
import { AccountingPolicy } from '@/features/accounting/policies/AccountingPolicy';
import { InterestOnEquityRepository } from '@/features/accounting/repositories/InterestOnEquityRepository';
import { PostingService } from '@/features/accounting/services/PostingService';
import { retryOneReconcilePendingItem } from '@/jobs/accountingSyncReconcile.job';
import { runSubledgerRedrive } from '@/jobs/subledgerRedrive.job';
import { resolveAccountingScopeInternal } from '@/features/accounting/models/resolveAccountingScopeInternal';
import { makeApp, pushTestSchema, authHeader, seedUnit } from '@test/helpers';

const app = makeApp();
const BASE = '/api/accounting/jcp';
const FONTE = 'jcp.credit';
const CONTAS = [
  { code: '1.1.1.01', name: 'Banco', nature: 'Asset' },
  { code: '2.1.7.02', name: 'JCP a Pagar', nature: 'Liability' },
  { code: '2.1.7.03', name: 'IRRF a Recolher', nature: 'Liability' },
  { code: '2.3.1.01', name: 'Lucros Acumulados', nature: 'Equity' },
  { code: '2.3.2.01', name: 'Capital Social Integralizado', nature: 'Equity' },
  { code: '2.3.3.01', name: 'Reserva Legal', nature: 'Equity' },
  { code: '4.3.4', name: 'Juros sobre o Capital Próprio', nature: 'Expense' },
];
type Dono = { id: string; username: string; unitId: string; ids: Record<string, string>; socios: string[] };

let seq = 0;
async function cenario(opts: { marcoFechado?: boolean } = {}): Promise<Dono> {
  seq += 1;
  const u = await prisma.user.create({ data: { name: `jcpc-${seq}`, username: `jcpc-${seq}`, email: `jcpc-${seq}@test.local`, password: 'x', role: 'USER' } });
  const unitId = `unit-jcpc-${seq}`;
  await seedUnit({ userId: u.id, id: unitId });
  const ids: Record<string, string> = {};
  for (const c of CONTAS) ids[c.code] = (await prisma.account.create({ data: { userId: u.id, unitId, ...c, acceptsEntries: true } })).id;
  for (const year of [2025, 2026]) {
    for (let month = 1; month <= 12; month++) {
      await prisma.accountingPeriod.create({ data: { userId: u.id, unitId, year, month, status: 'OPEN', openedAt: new Date() } });
    }
  }
  await prisma.companyFiscalProfile.create({
    data: {
      userId: u.id,
      anoCalendario: 2026,
      regime: 'REAL',
      ecfIndAliqCsll: '1',
      ecfIndRecReceita: '2',
      jcpBaseContas: {
        CAPITAL_INTEGRALIZADO: [ids['2.3.2.01']],
        RESERVAS_CAPITAL: [],
        RESERVAS_LUCROS: [ids['2.3.3.01']],
        ACOES_TESOURARIA: [],
        LUCROS_ACUMULADOS: [ids['2.3.1.01']],
      },
    },
  });
  await prisma.fiscalProfile.create({
    data: {
      userId: u.id,
      unitId,
      regimeTributario: 'REAL',
      pisCofinsRegime: 'NAO_CUMULATIVO',
      jcpDespesaAccountId: ids['4.3.4'],
      jcpPagarAccountId: ids['2.1.7.02'],
      irrfRecolherAccountId: ids['2.1.7.03'],
    },
  });
  const socios: string[] = [];
  for (const [i, [taxId, bp]] of ([['52998224725', 6000], ['39053344705', 4000]] as const).entries()) {
    socios.push((await prisma.partner.create({ data: { userId: u.id, nome: `S${i}`, taxId, tipoPessoa: 'PF', residenteBrasil: true, participacaoBp: bp, entradaEm: '2025-01-01' } })).id);
  }
  const dono = { ...u, unitId, ids, socios };
  await lancar(dono, '2025-12-31', '1.1.1.01', '2.3.2.01', 100_000_000);
  await lancar(dono, '2025-12-31', '1.1.1.01', '2.3.1.01', 10_000_000);
  if (opts.marcoFechado) await prisma.accountingPeriod.updateMany({ where: { userId: u.id, year: 2026, month: 3 }, data: { status: 'HARD_CLOSED' } });
  return dono;
}

async function lancar(dono: Dono, date: string, debito: string, credito: string, cents: number): Promise<void> {
  seq += 1;
  await getFactory().getPostingService().postEntry(resolveAccountingScopeInternal({ userId: dono.id }, dono.unitId), {
    unitId: dono.unitId,
    date,
    description: `teste ${seq}`,
    sourceType: 'manual',
    lines: [{ accountCode: debito, debitCents: cents, creditCents: 0 }, { accountCode: credito, debitCents: 0, creditCents: cents }],
  });
}

const corpo = (dono: Dono, extra: Record<string, unknown> = {}) => ({
  unitId: dono.unitId,
  anoCalendario: 2026,
  periodo: 'T01',
  dataCredito: '2026-03-25',
  forma: 'DESPESA',
  totalCents: 1_000_000,
  ...extra,
});
const previa = (dono: Dono, extra: Record<string, unknown> = {}) => request(app).post(`${BASE}/preview`).set(authHeader(dono)).send(corpo(dono, extra));
async function confirmar(dono: Dono, extra: Record<string, unknown> = {}) {
  const p = await previa(dono, extra);
  expect(p.status).toBe(200);
  return { previa: p.body.data, r: await request(app).post(BASE).set(authHeader(dono)).send({ ...corpo(dono, extra), previaSha256: p.body.data.previaSha256 }) };
}
const lancamentos = (dono: Dono) =>
  prisma.journalEntry.findMany({ where: { userId: dono.id, sourceType: FONTE }, include: { postings: { include: { account: true } } }, orderBy: { createdAt: 'asc' } });
const pernas = (e: { postings: Array<{ debitCents: bigint; creditCents: bigint; account: { code: string } }> }) =>
  e.postings.map((p) => [p.account.code, Number(p.debitCents), Number(p.creditCents)]).sort();
const parteA = (dono: Dono, vivas = true) =>
  prisma.lalurEntry.findMany({ where: { userId: dono.id, ...(vivas ? { deletedAt: null } : {}) }, include: { journalLinks: true }, orderBy: { livro: 'asc' } });

describe('IRRF-DISTRIBUICAO PR-4 — confirmação, lançamento, e-Lalur e cancelamento do JCP', () => {
  beforeAll(async () => {
    pushTestSchema();
  }, 120000);

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('itens 27 e 28 (DESPESA sem excesso): D despesa total / C JCP a pagar líquido / C IRRF; alocações gravadas; Parte A vazia', async () => {
    const dono = await cenario();
    const { r } = await confirmar(dono);
    expect(r.status).toBe(201);
    expect(r.body.data).toMatchObject({ status: 'POSTED', totalCents: 1_000_000, irrfCents: 175_000, liquidoCents: 825_000, excessoCents: 0, lalurEntryIds: [] });
    expect(r.body.data.alocacoes).toEqual([
      { partnerId: dono.socios[0], participacaoBp: 6000, brutoCents: 600_000, irrfCents: 105_000, liquidoCents: 495_000 },
      { partnerId: dono.socios[1], participacaoBp: 4000, brutoCents: 400_000, irrfCents: 70_000, liquidoCents: 330_000 },
    ]);
    const es = await lancamentos(dono);
    expect(es.map((e) => e.id)).toEqual([r.body.data.entryId]);
    expect(pernas(es[0])).toEqual([['2.1.7.02', 0, 825_000], ['2.1.7.03', 0, 175_000], ['4.3.4', 1_000_000, 0]]);
    expect(await parteA(dono)).toHaveLength(0);
  });

  it.each([
    ['DESPESA com excesso: adição "20" pelo excesso, ligada à despesa e ao lançamento', 'DESPESA', 6_000_000, '20', 'excesso'],
    ['PL sem excesso: exclusão "166.03" pelo total, ligada à conta de PL', 'PL', 1_000_000, '166.03', 'total'],
    ['PL com excesso: exclusão "166.03" só pelo limite, sem adição', 'PL', 6_000_000, '166.03', 'limite'],
  ] as const)('item 29 — %s; despesa líquida de ajustes = limite', async (_n, forma, total, codigo, valor) => {
    const dono = await cenario();
    const extra = { forma, totalCents: total, ...(forma === 'PL' ? { debitoPlAccountId: dono.ids['2.3.1.01'] } : {}) };
    const { r, previa: p } = await confirmar(dono, extra);
    expect([r.status, r.body.data.status]).toEqual([201, 'POSTED']);
    const lim = p.limiteDedutivelCents;
    const esperado = valor === 'excesso' ? total - lim : valor === 'total' ? total : lim;
    const linhas = await parteA(dono);
    expect(linhas.map((l) => [l.livro, l.codigo, Number(l.valorCents), l.origem, l.indRelacao, l.accountId, l.journalLinks.map((j) => j.journalEntryId)])).toEqual(
      ['lacs', 'lalur'].map((livro) => [livro, codigo, esperado, 'system', '2', forma === 'PL' ? dono.ids['2.3.1.01'] : dono.ids['4.3.4'], [r.body.data.entryId]]),
    );
    expect(r.body.data.lalurEntryIds.sort()).toEqual(linhas.map((l) => l.id).sort());
    // DESPESA: despesa − adição = limite; PL: exclusão = min(total, limite).
    const deducao = forma === 'DESPESA' ? total - esperado : esperado;
    expect(deducao).toBe(Math.min(total, lim));
    if (forma === 'PL') expect(pernas((await lancamentos(dono))[0])[2]).toEqual(['2.3.1.01', total, 0]);
  });

  it('item 27: a confirmação recalcula na tx — prévia velha → 409 PREVIA_DESATUALIZADA; outra no mesmo período → 409', async () => {
    const dono = await cenario();
    const p = await previa(dono);
    await lancar(dono, '2026-02-10', '1.1.1.01', '2.3.2.01', 1_000_000); // aumento de capital muda a base
    const velha = await request(app).post(BASE).set(authHeader(dono)).send({ ...corpo(dono), previaSha256: p.body.data.previaSha256 });
    expect([velha.status, velha.body.code]).toEqual([409, 'PREVIA_DESATUALIZADA']);
    expect(await prisma.interestOnEquityCalculation.count({ where: { userId: dono.id } })).toBe(0);
    expect((await confirmar(dono)).r.status).toBe(201);
    const outra = await confirmar(dono, { totalCents: 500_000 });
    expect([outra.r.status, outra.r.body.code]).toEqual([409, 'JCP_JA_CONFIRMADO_NO_PERIODO']);
  });

  it('item 28: período fechado ⇒ ACCOUNTING_PERIOD_NOT_OPEN e nada grava (nem cálculo, nem lançamento)', async () => {
    const dono = await cenario({ marcoFechado: true });
    const { r } = await confirmar(dono);
    expect(r.body.code).toBe('ACCOUNTING_PERIOD_NOT_OPEN');
    expect(await prisma.interestOnEquityCalculation.count({ where: { userId: dono.id } })).toBe(0);
    expect(await lancamentos(dono)).toHaveLength(0);
  });

  it('item 28 (commit 2 — CAS): crash entre o postEntry e o CAS ⇒ pendente; reconcile reaproveita o lançamento e grava a Parte A', async () => {
    const dono = await cenario();
    const spy = jest.spyOn(InterestOnEquityRepository.prototype, 'markPosted').mockRejectedValueOnce(new Error('crash entre commits'));
    const { r } = await confirmar(dono, { totalCents: 6_000_000 });
    spy.mockRestore();
    expect([r.status, r.body.data.status, r.body.data.entryId, r.body.data.lalurEntryIds]).toEqual([201, 'PENDING_POST', null, null]);
    expect(await lancamentos(dono)).toHaveLength(1);
    expect(await parteA(dono)).toHaveLength(0);
    const rec = await request(app).post(`${BASE}/${r.body.data.id}/lancamento`).set(authHeader(dono)).send({ unitId: dono.unitId });
    expect([rec.status, rec.body.data.status]).toEqual([200, 'POSTED']);
    const es = await lancamentos(dono);
    expect(es).toHaveLength(1);
    expect(rec.body.data.entryId).toBe(es[0].id);
    expect(await parteA(dono)).toHaveLength(2);
  });

  it('item 28 (reconcile): 2ª chamada não lança nem grava a Parte A de novo', async () => {
    const dono = await cenario();
    const spy = jest.spyOn(InterestOnEquityRepository.prototype, 'setLalurEntryIds').mockRejectedValueOnce(new Error('crash na Parte A'));
    const { r } = await confirmar(dono, { totalCents: 6_000_000 });
    spy.mockRestore();
    expect([r.body.data.status, r.body.data.lalurEntryIds]).toEqual(['POSTED', null]);
    expect(await parteA(dono)).toHaveLength(0); // a tx da Parte A desfez as linhas junto com o CAS
    const rec = () => request(app).post(`${BASE}/${r.body.data.id}/lancamento`).set(authHeader(dono)).send({ unitId: dono.unitId });
    const um = await rec();
    const dois = await rec();
    expect(dois.body.data.lalurEntryIds).toEqual(um.body.data.lalurEntryIds);
    expect(um.body.data.lalurEntryIds).toHaveLength(2);
    expect(await parteA(dono)).toHaveLength(2);
    expect(await lancamentos(dono)).toHaveLength(1);
  });

  it('item 30: cancelar estorna e arquiva a Parte A, e libera o período; JCP pago (baixa no JCP a pagar) → 409', async () => {
    const dono = await cenario();
    const { r } = await confirmar(dono, { totalCents: 6_000_000 });
    const cancelar = (id: string) => request(app).post(`${BASE}/${id}/cancel`).set(authHeader(dono)).send({ unitId: dono.unitId });
    const c = await cancelar(r.body.data.id);
    expect([c.status, c.body.data.status]).toEqual([200, 'CANCELLED']);
    expect((await prisma.journalEntry.findUnique({ where: { id: r.body.data.entryId } }))?.status).toBe('Reversed');
    expect(await parteA(dono)).toHaveLength(0);
    expect((await parteA(dono, false)).every((l) => l.deletedAt !== null && l.codigo.startsWith('deleted:'))).toBe(true);

    const de2 = await confirmar(dono); // o período ficou livre
    expect(de2.r.status).toBe(201);
    await lancar(dono, '2026-04-05', '2.1.7.02', '1.1.1.01', 100_000); // pagamento ao sócio
    const pago = await cancelar(de2.r.body.data.id);
    expect([pago.status, pago.body.code]).toEqual([409, 'JCP_JA_PAGO']);
    expect((await prisma.journalEntry.findUnique({ where: { id: de2.r.body.data.entryId } }))?.status).toBe('Posted');
  });

  it('item 31 (L13, L16): DARF 5706 por decêndio — crédito em 25/03 vence em 03/04/2026', async () => {
    const dono = await cenario();
    const { r } = await confirmar(dono);
    const s = await request(app).get(`${BASE}/irrf`).set(authHeader(dono)).query({ unitId: dono.unitId, competencia: '2026-03' });
    expect(s.status).toBe(200);
    expect(s.body.data).toEqual({ competencia: '2026-03', codigoReceita: '5706', totalCents: 175_000, darfs: [{ decendio: 3, vencimento: '2026-04-03', totalCents: 175_000, calculos: [r.body.data.id] }] });
  });

  // FIX-MENSAGENS-ID-INTERNO lote 3 (FIX-TESTES item 5; F-MSG-1 a, F-MSG-2 a1). Rótulo ratificado pelo dono (chat, 05/11, regra 5:
  // o JCP não tem tela): "JCP <período>/<ano> (<forma>)" — o mesmo texto do histórico do lançamento. O cuid do cálculo e o do
  // lançamento nunca entram na mensagem; conta do perfil fiscal sumida nomeia o papel dela, não o cuid.
  describe('FIX-MENSAGENS-ID-INTERNO lote 3 — a mensagem nomeia o JCP por período/ano/forma, nunca pelo cuid', () => {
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
    const reconciliar = (dono: Dono, id: string) => request(app).post(`${BASE}/${id}/lancamento`).set(authHeader(dono)).send({ unitId: dono.unitId });

    it('InterestOnEquityService:166 — 2º JCP no mesmo período (409) nomeia o JCP vivo, não o cuid do cálculo', async () => {
      const dono = await cenario();
      const primeiro = await confirmar(dono);
      expect(primeiro.r.status).toBe(201);
      const { r } = await confirmar(dono, { totalCents: 500_000 });
      expect(r.body.code).toBe('JCP_JA_CONFIRMADO_NO_PERIODO');
      nomeiaSemId(r, 409, 'JCP T01/2026 (DESPESA)', primeiro.r.body.data.id);
    });

    it('InterestOnEquityService:261 — JCP que mudou de status durante o cancelamento (409) nomeia o JCP, não o cuid', async () => {
      const dono = await cenario();
      const { r } = await confirmar(dono, { totalCents: 6_000_000 });
      const spy = jest.spyOn(InterestOnEquityRepository.prototype, 'markCancelled').mockResolvedValueOnce(false);
      try {
        const res = await request(app).post(`${BASE}/${r.body.data.id}/cancel`).set(authHeader(dono)).send({ unitId: dono.unitId });
        nomeiaSemId(res, 409, 'JCP T01/2026 (DESPESA)', r.body.data.id);
      } finally {
        spy.mockRestore();
      }
    });

    it('InterestOnEquityService:320 — conta de JCP a pagar do perfil fiscal apagada (404) nomeia o papel da conta, não o cuid', async () => {
      const dono = await cenario();
      await prisma.account.update({ where: { id: dono.ids['2.1.7.02'] }, data: { deletedAt: new Date() } });
      const { r } = await confirmar(dono); // a validação do lançamento antes de gravar o cálculo já lê a conta
      nomeiaSemId(r, 404, 'JCP a pagar', dono.ids['2.1.7.02']);
    });

    it('InterestOnEquityService:339 — lançamento do JCP estornado fora do fluxo (400) nomeia o JCP, não o cuid do cálculo nem do lançamento', async () => {
      const dono = await cenario();
      const spy = jest.spyOn(InterestOnEquityRepository.prototype, 'markPosted').mockRejectedValueOnce(new Error('crash entre commits'));
      const { r } = await confirmar(dono);
      spy.mockRestore();
      expect(r.body.data.status).toBe('PENDING_POST');
      const [lancamento] = await lancamentos(dono);
      await prisma.journalEntry.update({ where: { id: lancamento.id }, data: { status: 'Reversed' } });
      const res = await reconciliar(dono, r.body.data.id);
      nomeiaSemId(res, 400, 'JCP T01/2026 (DESPESA)', r.body.data.id, lancamento.id);
    });

    it('InterestOnEquityService:391 — Parte A do JCP já gravada por outra chamada (409) nomeia o JCP, não o cuid', async () => {
      const dono = await cenario();
      const crash = jest.spyOn(InterestOnEquityRepository.prototype, 'setLalurEntryIds').mockRejectedValueOnce(new Error('crash na Parte A'));
      const { r } = await confirmar(dono, { totalCents: 6_000_000 });
      crash.mockRestore();
      expect(r.body.data.status).toBe('POSTED');
      const spy = jest.spyOn(InterestOnEquityRepository.prototype, 'setLalurEntryIds').mockResolvedValueOnce(false);
      try {
        const res = await reconciliar(dono, r.body.data.id);
        nomeiaSemId(res, 409, 'JCP T01/2026 (DESPESA)', r.body.data.id);
      } finally {
        spy.mockRestore();
      }
    });
  });

  // BE-INCR-CANCELAMENTO-CANCELLING PR-1 (lacuna L-20261124-060501-c4d3; forks F-CX-2 a e F-CX-3 a, dono, 25/11). A queda é
  // injetada nas costuras reais (o estorno e o `markCancelled`), com serviços, repositórios e SQLite reais.
  describe('CANCELLING PR-1 — o cancelamento do JCP grava a intenção antes do estorno e retoma de onde parou', () => {
    const PRAZO = 20_000; // vários lançamentos por caso: folga para a máquina lenta do CI (L-20261217-012810-7cae)
    const cancelar = (dono: Dono, id: string) => request(app).post(`${BASE}/${id}/cancel`).set(authHeader(dono)).send({ unitId: dono.unitId });
    const linha = (id: string) => prisma.interestOnEquityCalculation.findUniqueOrThrow({ where: { id } });
    const estornos = (entryId: string) => prisma.journalEntry.findMany({ where: { sourceType: 'reversal', sourceId: entryId } });
    const trilha = async (id: string) =>
      (await prisma.auditEvent.findMany({ where: { targetId: id, eventType: { in: ['jcp.cancel_requested', 'interest_on_equity.cancelled'] } }, orderBy: { seq: 'asc' } })).map((e) => e.eventType);
    const pendencia = (dono: Dono, id: string) => prisma.reconcilePendingItem.findFirst({ where: { userId: dono.id, unitId: dono.unitId, sourceType: 'jcp.cancel', sourceId: id } });
    const escopo = (dono: Dono) => resolveAccountingScopeInternal({ userId: dono.id }, dono.unitId);
    const estornar = PostingService.prototype.reverseEntry;
    afterEach(() => jest.restoreAllMocks());

    it('item 1.3: gate ⇒ nada persiste (JCP pago, período fechado e lançamento conciliado recusam antes da intenção e do estorno)', async () => {
      const dono = await cenario();
      const { r } = await confirmar(dono);
      const { id, entryId } = r.body.data;
      const intacto = async () => [(await linha(id)).status, (await estornos(entryId)).length, await trilha(id), await pendencia(dono, id)];

      await prisma.journalEntry.update({ where: { id: entryId }, data: { status: 'Reconciled' } });
      const conciliado = await cancelar(dono, id);
      expect([conciliado.status, conciliado.body.message]).toEqual([400, expect.stringContaining('conciliado')]);
      expect(await intacto()).toEqual(['POSTED', 0, [], null]);
      await prisma.journalEntry.update({ where: { id: entryId }, data: { status: 'Posted' } });

      await prisma.accountingPeriod.updateMany({ where: { userId: dono.id, year: 2026, month: 3 }, data: { status: 'HARD_CLOSED' } });
      const fechado = await cancelar(dono, id);
      expect([fechado.status, fechado.body.code]).toEqual([422, 'ACCOUNTING_PERIOD_NOT_OPEN']);
      expect(await intacto()).toEqual(['POSTED', 0, [], null]);
      await prisma.accountingPeriod.updateMany({ where: { userId: dono.id, year: 2026, month: 3 }, data: { status: 'OPEN' } });

      await lancar(dono, '2026-04-05', '2.1.7.02', '1.1.1.01', 100_000); // pagamento ao sócio
      const pago = await cancelar(dono, id);
      expect([pago.status, pago.body.code]).toEqual([409, 'JCP_JA_PAGO']);
      expect(await intacto()).toEqual(['POSTED', 0, [], null]);
    }, PRAZO);

    it('item 1.3: queda ENTRE a intenção e o estorno ⇒ CANCELLING com o razão intacto; a nova chamada estorna uma vez e conclui', async () => {
      const dono = await cenario();
      const { r } = await confirmar(dono, { totalCents: 6_000_000 });
      const { id, entryId } = r.body.data;
      jest.spyOn(PostingService.prototype, 'reverseEntry').mockRejectedValueOnce(new Error('queda antes do estorno'));
      expect((await cancelar(dono, id)).status).toBe(500);
      const presa = await linha(id);
      expect([presa.status, presa.cancelledById, presa.cancelledAt, (await estornos(entryId)).length]).toEqual(['CANCELLING', dono.id, null, 0]);
      expect(await trilha(id)).toEqual(['jcp.cancel_requested']);
      expect(await pendencia(dono, id)).toMatchObject({ reasonCode: 'CANCEL_REDRIVE_FAILED', resolvedAt: null, alertedAt: null });

      const de2 = await cancelar(dono, id);
      expect([de2.status, de2.body.data.status, (await estornos(entryId)).length]).toEqual([200, 'CANCELLED', 1]);
      expect(await trilha(id)).toEqual(['jcp.cancel_requested', 'interest_on_equity.cancelled']);
      expect(await parteA(dono)).toHaveLength(0);
      expect((await pendencia(dono, id))?.resolvedAt).not.toBeNull(); // concluir pela retomada fecha a bandeja, sem rescan
    }, PRAZO);

    it('item 1.3: queda ENTRE o estorno e a conclusão ⇒ CANCELLING com a Parte A viva; com o período já fechado, a nova chamada conclui sem 2º estorno', async () => {
      const dono = await cenario();
      const { r } = await confirmar(dono, { totalCents: 6_000_000 });
      const { id, entryId } = r.body.data;
      jest.spyOn(InterestOnEquityRepository.prototype, 'markCancelled').mockRejectedValueOnce(new Error('queda depois do estorno'));
      expect((await cancelar(dono, id)).status).toBe(500);
      expect([(await linha(id)).status, (await estornos(entryId)).length, (await parteA(dono)).length]).toEqual(['CANCELLING', 1, 2]);
      expect(await trilha(id)).toEqual(['jcp.cancel_requested']);

      await prisma.accountingPeriod.updateMany({ where: { userId: dono.id, year: 2026, month: 3 }, data: { status: 'HARD_CLOSED' } });
      const de2 = await cancelar(dono, id);
      expect([de2.status, de2.body.data.status, (await estornos(entryId)).length]).toEqual([200, 'CANCELLED', 1]);
      expect(await trilha(id)).toEqual(['jcp.cancel_requested', 'interest_on_equity.cancelled']);
      expect(await parteA(dono)).toHaveLength(0);
      const fim = await linha(id);
      expect([fim.vivoKey, fim.cancelledById, fim.cancelledAt === null]).toEqual([id, dono.id, false]);

      const de3 = await cancelar(dono, id); // F-CX-2, pergunta derivada: o 409 de hoje fica
      expect([de3.status, de3.body.code]).toEqual([409, 'JCP_NAO_POSTADO']);
      expect(await trilha(id)).toHaveLength(2);
    }, PRAZO);

    it('dois cancelamentos simultâneos ⇒ um só estorno, uma só trilha e nenhuma pendência aberta, mesmo que o 1º falhe depois de o 2º concluir', async () => {
      for (const primeiroFalha of [false, true]) {
        const dono = await cenario();
        const { r } = await confirmar(dono);
        const { id, entryId } = r.body.data;
        // O 2º cancelamento entra inteiro entre a intenção e o estorno do 1º: intercalação fixa, não depende do relógio.
        let segundo: request.Response | undefined;
        jest.spyOn(PostingService.prototype, 'reverseEntry').mockImplementationOnce(async function (this: PostingService, ...args) {
          segundo = await cancelar(dono, id);
          if (primeiroFalha) throw new Error('banco ocupado');
          return estornar.apply(this, args);
        });
        const primeiro = await cancelar(dono, id);
        expect([primeiro.status, primeiro.body.data?.status, segundo?.status, segundo?.body.data?.status]).toEqual([200, 'CANCELLED', 200, 'CANCELLED']);
        expect(await estornos(entryId)).toHaveLength(1);
        expect(await trilha(id)).toEqual(['jcp.cancel_requested', 'interest_on_equity.cancelled']);
        expect(await pendencia(dono, id)).toBeNull();
      }
    }, PRAZO);

    it('dois cancelamentos disparados juntos (a corrida real é a do CI Linux; o SQLite serializa no Windows) ⇒ um só estorno e uma só trilha', async () => {
      const dono = await cenario();
      const alvo = (await confirmar(dono)).r.body.data;
      const juntos = await Promise.all([cancelar(dono, alvo.id), cancelar(dono, alvo.id)]);
      expect(juntos.map((x) => x.status).every((s) => s === 200 || s === 409)).toBe(true);
      expect([(await linha(alvo.id)).status, (await estornos(alvo.entryId)).length, (await trilha(alvo.id)).length]).toEqual(['CANCELLED', 1, 2]);
    }, PRAZO);

    it('item 1.4: baixa lançada entre o estorno e a conclusão ⇒ 409, pendência permanente e nenhum CANCELLED; estornada a baixa, a retomada conclui', async () => {
      const dono = await cenario();
      const { r } = await confirmar(dono);
      const { id, entryId } = r.body.data;
      jest.spyOn(PostingService.prototype, 'reverseEntry').mockImplementationOnce(async function (this: PostingService, ...args) {
        const feito = await estornar.apply(this, args);
        await lancar(dono, '2026-04-05', '2.1.7.02', '1.1.1.01', 100_000);
        return feito;
      });
      const um = await cancelar(dono, id);
      expect([um.status, um.body.code, (await linha(id)).status, (await estornos(entryId)).length]).toEqual([409, 'JCP_JA_PAGO', 'CANCELLING', 1]);
      const p = await pendencia(dono, id);
      expect([p?.reasonCode, p?.resolvedAt, p?.alertedAt === null, p?.attempts]).toEqual(['JCP_JA_PAGO', null, false, 1]);

      const dois = await cancelar(dono, id);
      expect([dois.status, dois.body.code, (await linha(id)).status, (await estornos(entryId)).length]).toEqual([409, 'JCP_JA_PAGO', 'CANCELLING', 1]);
      expect(await trilha(id)).toEqual(['jcp.cancel_requested']);

      const baixa = await prisma.journalEntry.findFirstOrThrow({ where: { userId: dono.id, sourceType: 'manual', date: new Date('2026-04-05') } });
      await getFactory().getPostingService().reverseEntry(escopo(dono), { unitId: dono.unitId, lancamentoId: baixa.id, reversalPostingDate: '2026-04-05', reason: 'baixa indevida' });
      const tres = await cancelar(dono, id);
      expect([tres.status, tres.body.data?.status, (await estornos(entryId)).length]).toEqual([200, 'CANCELLED', 1]);
      expect(await pendencia(dono, id)).toMatchObject({ alertedAt: null, resolvedAt: expect.any(Date) });
    }, PRAZO);

    it('item 1.4: baixa lançada com a intenção gravada e o razão ainda intacto ⇒ a retomada recusa ANTES do estorno', async () => {
      const dono = await cenario();
      const { r } = await confirmar(dono);
      const { id, entryId } = r.body.data;
      jest.spyOn(PostingService.prototype, 'reverseEntry').mockRejectedValueOnce(new Error('queda antes do estorno'));
      await cancelar(dono, id);
      await lancar(dono, '2026-04-05', '2.1.7.02', '1.1.1.01', 100_000);
      const res = await cancelar(dono, id);
      expect([res.status, res.body.code, (await linha(id)).status, (await estornos(entryId)).length]).toEqual([409, 'JCP_JA_PAGO', 'CANCELLING', 0]);
    }, PRAZO);

    it('item 1.6: reconcileLancamento sobre CANCELLING devolve a view e não relança; item 1.7: o DARF do mês segue contando o JCP até CANCELLED', async () => {
      const dono = await cenario();
      const { r } = await confirmar(dono);
      const { id } = r.body.data;
      const darf = async () => (await request(app).get(`${BASE}/irrf`).set(authHeader(dono)).query({ unitId: dono.unitId, competencia: '2026-03' })).body.data.totalCents;
      jest.spyOn(InterestOnEquityRepository.prototype, 'markCancelled').mockRejectedValueOnce(new Error('queda depois do estorno'));
      await cancelar(dono, id);
      const rec = await request(app).post(`${BASE}/${id}/lancamento`).set(authHeader(dono)).send({ unitId: dono.unitId });
      expect([rec.status, rec.body.data.status, (await lancamentos(dono)).length, await darf()]).toEqual([200, 'CANCELLING', 1, 175_000]);
      expect((await confirmar(dono)).r.body.code).toBe('JCP_JA_CONFIRMADO_NO_PERIODO'); // o período só abre no CANCELLED
      await cancelar(dono, id);
      expect(await darf()).toBe(0);
    }, PRAZO);

    it('item 1.8: redriveCancelling conclui, classifica a falha e é no-op fora de CANCELLING; o rescan da bandeja o despacha por jcp.cancel', async () => {
      const dono = await cenario();
      const { r } = await confirmar(dono);
      const { id, entryId } = r.body.data;
      const servico = getFactory().getInterestOnEquityService();
      expect(await servico.redriveCancelling(escopo(dono), id)).toEqual({ outcome: 'completed' }); // POSTED: nada a concluir
      expect([(await linha(id)).status, (await estornos(entryId)).length]).toEqual(['POSTED', 0]);

      const espiao = jest.spyOn(PostingService.prototype, 'reverseEntry').mockRejectedValue(new Error('queda antes do estorno'));
      await cancelar(dono, id);
      expect(await servico.redriveCancelling(escopo(dono), id)).toEqual({ outcome: 'still_pending' });
      espiao.mockRestore();
      await prisma.accountingPeriod.updateMany({ where: { userId: dono.id, year: 2026, month: 3 }, data: { status: 'HARD_CLOSED' } });
      expect(await servico.redriveCancelling(escopo(dono), id)).toEqual({ outcome: 'blocked', code: 'ACCOUNTING_PERIOD_NOT_OPEN' });
      expect(await retryOneReconcilePendingItem(escopo(dono), { sourceType: 'jcp.cancel', sourceId: id })).toEqual({ outcome: 'still_pending' });
      expect(await pendencia(dono, id)).toMatchObject({ reasonCode: 'ACCOUNTING_PERIOD_NOT_OPEN', resolvedAt: null, alertedAt: null });

      await prisma.accountingPeriod.updateMany({ where: { userId: dono.id, year: 2026, month: 3 }, data: { status: 'OPEN' } });
      expect(await retryOneReconcilePendingItem(escopo(dono), { sourceType: 'jcp.cancel', sourceId: id })).toEqual({ outcome: 'resolved' });
      expect(await servico.redriveCancelling(escopo(dono), id)).toEqual({ outcome: 'completed' }); // 2ª passada: idempotente
      expect([(await linha(id)).status, (await estornos(entryId)).length, await trilha(id)]).toEqual(['CANCELLED', 1, ['jcp.cancel_requested', 'interest_on_equity.cancelled']]);
      expect((await pendencia(dono, id))?.resolvedAt).not.toBeNull();
    }, PRAZO);
  });

  // Lacuna L-20261223-045238-0347; emenda de 23/12/2026 à L-IRD-4 (dono): "O estorno de outro JCP deixa de contar como pagamento."
  describe('L-IRD-4, emenda de 23/12 — estorno de JCP não é baixa; baixa de verdade segue bloqueando', () => {
    const PRAZO = 20_000; // vários lançamentos por caso: folga para a máquina lenta do CI (L-20261217-012810-7cae)
    const T02 = { periodo: 'T02', dataCredito: '2026-06-25' };
    const cancelar = (dono: Dono, id: string) => request(app).post(`${BASE}/${id}/cancel`).set(authHeader(dono)).send({ unitId: dono.unitId });
    const id = async (dono: Dono, extra: Record<string, unknown> = {}) => {
      const { r } = await confirmar(dono, extra);
      expect([r.status, r.body.data.status]).toEqual([201, 'POSTED']);
      return r.body.data.id as string;
    };
    const situacao = async (jcpId: string) => {
      const j = await prisma.interestOnEquityCalculation.findUniqueOrThrow({ where: { id: jcpId } });
      return [j.status, await prisma.journalEntry.count({ where: { sourceType: 'reversal', sourceId: j.entryId ?? '' } })];
    };

    it('confirmar, cancelar, confirmar de novo e cancelar ⇒ os dois cancelamentos dão 200', async () => {
      const dono = await cenario();
      const um = await id(dono);
      expect((await cancelar(dono, um)).status).toBe(200);
      const dois = await id(dono);
      const c = await cancelar(dono, dois);
      expect([c.status, c.body.code]).toEqual([200, undefined]);
      expect([await situacao(um), await situacao(dois)]).toEqual([['CANCELLED', 1], ['CANCELLED', 1]]);
    }, PRAZO);

    it.each([
      ['o de junho e depois o de março', [1, 0]],
      ['o de março e depois o de junho', [0, 1]],
    ] as const)('dois períodos: cancelar %s ⇒ os dois dão 200', async (_n, ordem) => {
      const dono = await cenario();
      const jcps = [await id(dono), await id(dono, T02)];
      for (const i of ordem) {
        const c = await cancelar(dono, jcps[i]);
        expect([c.status, c.body.code]).toEqual([200, undefined]);
      }
    }, PRAZO);

    it('baixa de verdade junto com o estorno de outro JCP ⇒ 409 antes da intenção e do estorno, e o valor é só o da baixa', async () => {
      const dono = await cenario();
      const marco = await id(dono);
      const junho = await id(dono, T02);
      expect((await cancelar(dono, junho)).status).toBe(200);
      await lancar(dono, '2026-04-05', '2.1.7.02', '1.1.1.01', 100_000);
      const c = await cancelar(dono, marco);
      expect([c.status, c.body.code, c.body.message]).toEqual([409, 'JCP_JA_PAGO', expect.stringContaining('baixa de 100000 centavos')]);
      expect(await situacao(marco)).toEqual(['POSTED', 0]);
    }, PRAZO);

    it('estorno de lançamento que NÃO é de JCP na mesma conta segue contando como baixa (comportamento de antes da emenda)', async () => {
      const dono = await cenario();
      const jcp = await id(dono);
      const s = resolveAccountingScopeInternal({ userId: dono.id }, dono.unitId);
      await lancar(dono, '2026-04-01', '2.3.1.01', '2.1.7.02', 70_000);
      const manual = await prisma.journalEntry.findFirstOrThrow({ where: { userId: dono.id, sourceType: 'manual' }, orderBy: { createdAt: 'desc' } });
      await getFactory().getPostingService().reverseEntry(s, { unitId: dono.unitId, lancamentoId: manual.id, reversalPostingDate: '2026-04-02', reason: 'teste' });
      const c = await cancelar(dono, jcp);
      expect([c.status, c.body.code, c.body.message]).toEqual([409, 'JCP_JA_PAGO', expect.stringContaining('baixa de 70000 centavos')]);
    }, PRAZO);

    it('isolamento: JCP cancelado e baixa de outro dono não interferem', async () => {
      const [dono, vizinho] = [await cenario(), await cenario()];
      const meu = await id(dono);
      const dele = await id(vizinho);
      const deleJunho = await id(vizinho, T02);
      expect((await cancelar(vizinho, deleJunho)).status).toBe(200);
      await lancar(vizinho, '2026-04-05', '2.1.7.02', '1.1.1.01', 100_000);
      expect((await cancelar(dono, dele)).status).toBe(404);
      expect((await cancelar(dono, meu)).status).toBe(200);
      expect((await cancelar(vizinho, dele)).body.code).toBe('JCP_JA_PAGO');
    }, PRAZO);
  });

  // Lacuna L-20261223-052226-ec75; dono, 23/12/2026, "Pode liberar": o lançamento já foi desfeito, o cancelamento sai sem novo estorno.
  describe('preso em PENDING_POST com o lançamento estornado à mão — cancela direto, sem novo estorno', () => {
    const PRAZO = 30_000; // vários lançamentos por caso: folga para a máquina lenta do CI (L-20261217-012810-7cae)
    const T02 = { periodo: 'T02', dataCredito: '2026-06-25' };
    const cancelar = (dono: Dono, id: string) => request(app).post(`${BASE}/${id}/cancel`).set(authHeader(dono)).send({ unitId: dono.unitId });
    const concluir = (dono: Dono, id: string) => request(app).post(`${BASE}/${id}/lancamento`).set(authHeader(dono)).send({ unitId: dono.unitId });
    const resposta = (r: request.Response) => [r.status, r.body.code ?? r.body.data.status];
    const CANCELADO = [200, 'CANCELLED'];
    const linha = (id: string) => prisma.interestOnEquityCalculation.findUniqueOrThrow({ where: { id } });
    const status = async (id: string) => (await linha(id)).status;
    const razao = (dono: Dono) => prisma.journalEntry.count({ where: { userId: dono.id, sourceType: { in: [FONTE, 'reversal'] } } });
    const trilhas = (id: string) =>
      prisma.auditEvent.findMany({ where: { targetId: id, eventType: { in: ['jcp.cancel_requested', 'interest_on_equity.cancelled'] } }, orderBy: { seq: 'asc' } });
    const estornarNoRazao = async (dono: Dono, lancamentoId: string, data = '2026-03-26') =>
      (await getFactory().getPostingService().reverseEntry(resolveAccountingScopeInternal({ userId: dono.id }, dono.unitId), { unitId: dono.unitId, lancamentoId, reversalPostingDate: data, reason: 'à mão' })).reversal;
    /** O lançamento entra (ou nem isso) e a queda impede o vínculo. */
    const pendente = async (dono: Dono, queda: jest.SpyInstance, extra: Record<string, unknown> = {}) => {
      const { r } = await confirmar(dono, extra);
      queda.mockRestore();
      expect([r.status, r.body.data.status]).toEqual([201, 'PENDING_POST']);
      return r.body.data.id as string;
    };
    const semVinculo = async (dono: Dono, extra?: Record<string, unknown>) => {
      const id = await pendente(dono, jest.spyOn(InterestOnEquityRepository.prototype, 'markPosted').mockRejectedValueOnce(new Error('queda antes do vínculo')), extra);
      return { id, entryId: (await prisma.journalEntry.findFirstOrThrow({ where: { userId: dono.id, sourceType: FONTE, sourceId: id } })).id };
    };
    const presoEstornado = async (dono: Dono, extra?: Record<string, unknown>) => {
      const preso = await semVinculo(dono, extra);
      return { ...preso, estorno: await estornarNoRazao(dono, preso.entryId) };
    };
    afterEach(() => jest.restoreAllMocks());

    // CANCELLING PR-2, item 2.11 (F-RD-3 b; dono, 25/11): o que a queda deixou, o job conclui; o estornado à mão só sai pela pessoa.
    describe('redriveLancamento — o re-drive do PENDING_POST que o job chama', () => {
      const escopo = (dono: Dono) => resolveAccountingScopeInternal({ userId: dono.id }, dono.unitId);
      const redrive = (dono: Dono, id: string) => getFactory().getInterestOnEquityService().redriveLancamento(escopo(dono), id);
      const bandeja = (dono: Dono, id: string) => prisma.reconcilePendingItem.findMany({ where: { userId: dono.id, sourceType: 'jcp.lancamento', sourceId: id } });
      const noRazao = (dono: Dono) => prisma.journalEntry.findMany({ where: { userId: dono.id }, include: { postings: { orderBy: { id: 'asc' } } }, orderBy: { createdAt: 'asc' } });

      it('queda antes do lançamento: lança uma vez, na data gravada, e vincula; repetir não lança de novo', async () => {
        const dono = await cenario();
        const id = await pendente(dono, jest.spyOn(PostingService.prototype, 'postEntry').mockRejectedValueOnce(new Error('queda antes do lançamento')));
        expect(await lancamentos(dono)).toHaveLength(0);
        expect(await redrive(dono, id)).toEqual({ outcome: 'completed' });
        const [l, ...resto] = await lancamentos(dono);
        expect([l.date.toISOString().slice(0, 10), resto.length]).toEqual(['2026-03-25', 0]);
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
        const { id } = await presoEstornado(dono);
        const antes = [await linha(id), await noRazao(dono)];
        for (let i = 0; i < 3; i++) expect(await redrive(dono, id)).toEqual({ outcome: 'completed' });
        expect([await linha(id), await noRazao(dono)]).toEqual(antes);
        expect(await bandeja(dono, id)).toEqual([]);
        expect((await cancelar(dono, id)).status).toBe(200);
      }, PRAZO);

      it('o estorno manual chega entre a leitura e a gravação: a releitura na tx recusa o vínculo, e nada vai à bandeja', async () => {
        const dono = await cenario();
        const { id, entryId } = await semVinculo(dono);
        const real = InterestOnEquityRepository.prototype.runTransaction;
        jest.spyOn(InterestOnEquityRepository.prototype, 'runTransaction').mockImplementationOnce(async function (this: InterestOnEquityRepository, fn) {
          await estornarNoRazao(dono, entryId);
          return real.call(this, fn);
        } as typeof real);
        expect(await redrive(dono, id)).toEqual({ outcome: 'completed' });
        expect(await linha(id)).toMatchObject({ status: 'PENDING_POST', entryId: null });
        expect(await bandeja(dono, id)).toEqual([]);
      }, PRAZO);

      it('período fechado: blocked com pendência transitória, sem lançar; reaberto, conclui e fecha a pendência', async () => {
        const dono = await cenario();
        const id = await pendente(dono, jest.spyOn(PostingService.prototype, 'postEntry').mockRejectedValueOnce(new Error('queda antes do lançamento')));
        const periodo = (status: 'HARD_CLOSED' | 'OPEN') => prisma.accountingPeriod.updateMany({ where: { userId: dono.id, year: 2026, month: 3 }, data: { status } });
        await periodo('HARD_CLOSED');
        expect(await redrive(dono, id)).toEqual({ outcome: 'blocked', code: 'ACCOUNTING_PERIOD_NOT_OPEN' });
        expect(await bandeja(dono, id)).toMatchObject([{ reasonCode: 'ACCOUNTING_PERIOD_NOT_OPEN', resolvedAt: null, alertedAt: null }]);
        expect(await lancamentos(dono)).toHaveLength(0);
        await periodo('OPEN');
        expect(await redrive(dono, id)).toEqual({ outcome: 'completed' });
        expect(await bandeja(dono, id)).toMatchObject([{ resolvedAt: expect.any(Date) }]);
      }, PRAZO);

      it('queda na Parte A do re-drive: o vínculo fica, a pendência é gravada e o ciclo seguinte completa a Parte A', async () => {
        const dono = await cenario();
        const { id } = await semVinculo(dono);
        jest.spyOn(InterestOnEquityRepository.prototype, 'setLalurEntryIds').mockRejectedValueOnce(new Error('queda na Parte A'));
        expect(await redrive(dono, id)).toEqual({ outcome: 'still_pending' });
        expect(await linha(id)).toMatchObject({ status: 'POSTED', lalurEntryIds: null });
        expect(await bandeja(dono, id)).toMatchObject([{ reasonCode: 'CANCEL_REDRIVE_FAILED', resolvedAt: null }]);
        expect(await redrive(dono, id)).toEqual({ outcome: 'completed' });
        expect(await linha(id)).toMatchObject({ status: 'POSTED', lalurEntryIds: [] });
        expect(await bandeja(dono, id)).toMatchObject([{ resolvedAt: expect.any(Date) }]);
      }, PRAZO);

      /** Vínculo feito, Parte A por gravar (com excesso, para haver linhas) e a pendência aberta. */
      const semParteA = async (dono: Dono) => {
        const { id, entryId } = await semVinculo(dono, { totalCents: 6_000_000 });
        jest.spyOn(InterestOnEquityRepository.prototype, 'setLalurEntryIds').mockRejectedValueOnce(new Error('queda na Parte A'));
        expect(await redrive(dono, id)).toEqual({ outcome: 'still_pending' });
        expect(await bandeja(dono, id)).toMatchObject([{ resolvedAt: null }]);
        return { id, entryId };
      };

      it('a pessoa completa a Parte A pela rota: a pendência fecha; se a Parte A cai de novo, ela continua aberta', async () => {
        const dono = await cenario();
        const { id } = await semParteA(dono);
        jest.spyOn(InterestOnEquityRepository.prototype, 'setLalurEntryIds').mockRejectedValueOnce(new Error('queda na Parte A'));
        expect((await concluir(dono, id)).status).toBe(500);
        expect(await bandeja(dono, id)).toMatchObject([{ resolvedAt: null }]);
        expect(resposta(await concluir(dono, id))).toEqual([200, 'POSTED']);
        expect(await parteA(dono)).not.toHaveLength(0);
        expect(await bandeja(dono, id)).toMatchObject([{ resolvedAt: expect.any(Date) }]);
      }, PRAZO);

      it('a rota vincula e cai na Parte A: a pendência que já estava aberta continua aberta, porque o JCP não está completo', async () => {
        const dono = await cenario();
        const { id } = await semVinculo(dono, { totalCents: 6_000_000 });
        jest.spyOn(InterestOnEquityRepository.prototype, 'markPosted').mockRejectedValueOnce(new Error('queda no vínculo'));
        expect(await redrive(dono, id)).toEqual({ outcome: 'still_pending' });
        jest.spyOn(InterestOnEquityRepository.prototype, 'setLalurEntryIds').mockRejectedValueOnce(new Error('queda na Parte A'));
        expect((await concluir(dono, id)).status).toBe(500);
        expect(await linha(id)).toMatchObject({ status: 'POSTED', lalurEntryIds: null });
        expect(await bandeja(dono, id)).toMatchObject([{ resolvedAt: null }]);
      }, PRAZO);

      it('a releitura depois da falha também cai: a pendência sai com o erro original', async () => {
        const dono = await cenario();
        const { id } = await semVinculo(dono);
        jest.spyOn(InterestOnEquityRepository.prototype, 'setLalurEntryIds').mockImplementationOnce(async () => {
          jest.spyOn(InterestOnEquityRepository.prototype, 'findById').mockRejectedValueOnce(new Error('banco fora na releitura'));
          throw new Error('queda na Parte A');
        });
        expect(await redrive(dono, id)).toEqual({ outcome: 'still_pending' });
        expect(await bandeja(dono, id)).toMatchObject([{ reasonDetail: expect.stringContaining('queda na Parte A'), resolvedAt: null }]);
      }, PRAZO);

      it('sem Parte A e estornado à mão: nem o re-drive nem a rota gravam a Parte A; a pendência fecha e a pessoa cancela', async () => {
        const dono = await cenario();
        const { id, entryId } = await semParteA(dono);
        await estornarNoRazao(dono, entryId);
        expect(await redrive(dono, id)).toEqual({ outcome: 'completed' });
        const l = await concluir(dono, id);
        expect([l.status, l.body.message]).toEqual([400, expect.stringContaining('foi estornado fora do fluxo: cancele o JCP')]);
        expect(await linha(id)).toMatchObject({ status: 'POSTED', lalurEntryIds: null });
        expect(await parteA(dono)).toEqual([]);
        expect(await bandeja(dono, id)).toMatchObject([{ resolvedAt: expect.any(Date) }]);
        expect(resposta(await cancelar(dono, id))).toEqual(CANCELADO);
      }, PRAZO);

      it('o estorno manual chega entre a leitura e a gravação da Parte A: a releitura na tx recusa', async () => {
        const dono = await cenario();
        const { id, entryId } = await semParteA(dono);
        const real = InterestOnEquityRepository.prototype.runTransaction;
        jest.spyOn(InterestOnEquityRepository.prototype, 'runTransaction').mockImplementationOnce(async function (this: InterestOnEquityRepository, fn) {
          await estornarNoRazao(dono, entryId);
          return real.call(this, fn);
        } as typeof real);
        expect(await redrive(dono, id)).toEqual({ outcome: 'completed' });
        expect([await parteA(dono), (await linha(id)).lalurEntryIds]).toEqual([[], null]);
      }, PRAZO);

      it('lançamento conciliado não impede a Parte A: ele vale no razão', async () => {
        const dono = await cenario();
        const { id, entryId } = await semParteA(dono);
        await prisma.journalEntry.update({ where: { id: entryId }, data: { status: 'Reconciled' } });
        expect(await redrive(dono, id)).toEqual({ outcome: 'completed' });
        expect(await parteA(dono)).not.toHaveLength(0);
      }, PRAZO);

      it('cancelar com a Parte A por gravar fecha a pendência do lançamento: ela não tem mais objeto', async () => {
        const dono = await cenario();
        const { id } = await semParteA(dono);
        expect(resposta(await cancelar(dono, id))).toEqual(CANCELADO);
        expect(await bandeja(dono, id)).toMatchObject([{ resolvedAt: expect.any(Date) }]);
      }, PRAZO);

      it('outra chamada grava a Parte A enquanto esta falha: a pendência não fica órfã', async () => {
        const dono = await cenario();
        const { id } = await semParteA(dono);
        jest.spyOn(InterestOnEquityRepository.prototype, 'runTransaction').mockImplementationOnce(async () => {
          expect(resposta(await concluir(dono, id))).toEqual([200, 'POSTED']);
          throw new Error('queda depois que a outra concluiu');
        });
        expect(await redrive(dono, id)).toEqual({ outcome: 'completed' });
        expect(await bandeja(dono, id)).toMatchObject([{ resolvedAt: expect.any(Date) }]);
      }, PRAZO);

      it('o job: já concluído por outra via com a pendência ainda aberta — um ciclo a fecha, sem tocar no razão', async () => {
        const dono = await cenario();
        const { id } = await semVinculo(dono);
        jest.spyOn(InterestOnEquityRepository.prototype, 'markPosted').mockRejectedValueOnce(new Error('queda no vínculo'));
        expect(await redrive(dono, id)).toEqual({ outcome: 'still_pending' });
        expect((await concluir(dono, id)).status).toBe(200);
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
        const estornado = await presoEstornado(dono, T02);
        const envelhecer = () => prisma.interestOnEquityCalculation.updateMany({ where: { id: { in: [vivo.id, estornado.id] } }, data: { updatedAt: new Date(Date.now() - 10 * 60_000) } });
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
        jest.spyOn(InterestOnEquityRepository.prototype, 'markCancelled').mockRejectedValueOnce(new Error('queda'));
        expect((await cancelar(dono, id)).status).toBe(500);
        expect((await linha(id)).status).toBe('CANCELLING');
        const antes = (await noRazao(dono)).length;
        await prisma.interestOnEquityCalculation.update({ where: { id }, data: { updatedAt: new Date(Date.now() - 10 * 60_000) } });
        await prisma.reconcilePendingItem.updateMany({ where: { sourceId: id }, data: { lastSeenAt: new Date(Date.now() - 10 * 60_000) } });
        await runSubledgerRedrive();
        expect([(await linha(id)).status, (await noRazao(dono)).length]).toEqual(['CANCELLED', antes]);
      }, PRAZO);
    });

    it('200, um lançamento e um estorno antes e depois, vínculo, autor e uma trilha de cada; período fechado não impede; repetir dá o 409 de sempre', async () => {
      const dono = await cenario();
      const { id, entryId } = await presoEstornado(dono);
      const l = await concluir(dono, id);
      expect([l.status, l.body.message]).toEqual([400, expect.stringContaining('JCP T01/2026 (DESPESA) foi estornado fora do fluxo: cancele o JCP')]);
      await prisma.accountingPeriod.updateMany({ where: { userId: dono.id, year: 2026, month: 3 }, data: { status: 'HARD_CLOSED' } });
      const antes = await razao(dono);
      expect(resposta(await cancelar(dono, id))).toEqual(CANCELADO);
      expect([antes, await razao(dono)]).toEqual([2, 2]);
      expect(await linha(id)).toMatchObject({ entryId, cancelledById: dono.id, vivoKey: id, cancelledAt: expect.any(Date) });
      const [pedido, ...resto] = await trilhas(id);
      expect(JSON.parse(pedido.payload)).toEqual({ calculationId: id, reversalDate: '2026-03-26' }); // a data do estorno que existe
      expect([pedido.eventType, ...resto.map((e) => e.eventType)]).toEqual(['jcp.cancel_requested', 'interest_on_equity.cancelled']);
      expect(resposta(await cancelar(dono, id))).toEqual([409, 'JCP_NAO_POSTADO']);
    }, PRAZO);

    it('sem lançamento, ou com lançamento vivo ou conciliado ⇒ 409 que manda concluir o lançamento; nada muda', async () => {
      for (const caso of ['sem lançamento', 'vivo', 'conciliado']) {
        const dono = await cenario();
        const id =
          caso === 'sem lançamento'
            ? await pendente(dono, jest.spyOn(PostingService.prototype, 'postEntry').mockRejectedValueOnce(new Error('queda antes do lançamento')))
            : (await semVinculo(dono)).id;
        if (caso === 'conciliado') await prisma.journalEntry.updateMany({ where: { sourceId: id }, data: { status: 'Reconciled' } });
        const c = await cancelar(dono, id);
        expect([caso, ...resposta(c)]).toEqual([caso, 409, 'JCP_NAO_POSTADO']);
        expect(c.body.message).toContain('JCP T01/2026 (DESPESA) ainda não foi lançado: conclua o lançamento dele e depois o cancele');
        expect([await status(id), (await trilhas(id)).length]).toEqual(['PENDING_POST', 0]);
        if (caso !== 'conciliado') continue;
        const l = await concluir(dono, id); // o lançamento conciliado vale no razão: a saída não é cancelar
        expect([l.status, l.body.message]).toEqual([400, expect.stringContaining('está conciliado: desfaça a conciliação')]);
      }
    }, PRAZO);

    it('preso, ocupa o período e o DARF; cancelado, sai das leituras fiscais e um JCP novo do mesmo período confirma', async () => {
      const dono = await cenario();
      const { id } = await presoEstornado(dono);
      const leituras = async () => {
        const darf = await request(app).get(`${BASE}/irrf`).set(authHeader(dono)).query({ unitId: dono.unitId, competencia: '2026-03' });
        const reinf = await new InterestOnEquityRepository().listDaCompetencia(dono.id, '2026-03', JCP_STATUS_LANCADO);
        return [darf.body.data.totalCents, reinf.length, (await parteA(dono)).length];
      };
      expect((await confirmar(dono)).r.status).toBe(409);
      expect(await leituras()).toEqual([175_000, 0, 0]);
      expect(resposta(await cancelar(dono, id))).toEqual(CANCELADO);
      expect(await leituras()).toEqual([0, 0, 0]);
      const novo = (await confirmar(dono)).r;
      expect([novo.status, novo.body.data.status]).toEqual([201, 'POSTED']);
      expect(await leituras()).toEqual([175_000, 1, 0]);
    }, PRAZO);

    it('preso com baixa de verdade na conta ⇒ 409 JCP_JA_PAGO e nada muda; estornada a baixa, cancela', async () => {
      const dono = await cenario();
      const { id } = await presoEstornado(dono);
      await lancar(dono, '2026-04-05', '2.1.7.02', '1.1.1.01', 100_000);
      const c = await cancelar(dono, id);
      expect([...resposta(c), c.body.message]).toEqual([409, 'JCP_JA_PAGO', expect.stringContaining('baixa de 100000 centavos')]);
      expect([await status(id), (await linha(id)).entryId, (await trilhas(id)).length]).toEqual(['PENDING_POST', null, 0]);
      const baixa = await prisma.journalEntry.findFirstOrThrow({ where: { userId: dono.id, sourceType: 'manual' }, orderBy: { createdAt: 'desc' } });
      await estornarNoRazao(dono, baixa.id, '2026-04-06');
      expect(resposta(await cancelar(dono, id))).toEqual(CANCELADO);
    }, PRAZO);

    it('estorno também estornado (o valor voltou ao razão) ⇒ recusa, e a saída indicada destrava este JCP e não trava outro', async () => {
      const dono = await cenario();
      const { id, estorno } = await presoEstornado(dono);
      const voltou = await estornarNoRazao(dono, estorno.id);
      const saida = `o estorno do lançamento foi estornado e o valor voltou ao razão: estorne o lançamento ${voltou.fiscalYear}/${String(voltou.entryNumber).padStart(4, '0')} e depois o cancele`;
      const [c, l] = [await cancelar(dono, id), await concluir(dono, id)];
      expect([...resposta(c), c.body.message]).toEqual([409, 'JCP_NAO_POSTADO', expect.stringContaining(saida)]);
      expect([l.status, l.body.message]).toEqual([400, expect.stringContaining(saida)]);
      expect([await status(id), (await trilhas(id)).length]).toEqual(['PENDING_POST', 0]);
      await estornarNoRazao(dono, voltou.id, '2026-06-27'); // debita o JCP a pagar: é estorno de JCP, não baixa
      const outro = (await confirmar(dono, T02)).r.body.data.id;
      expect(resposta(await cancelar(dono, outro))).toEqual(CANCELADO);
      expect(resposta(await cancelar(dono, id))).toEqual(CANCELADO);
    }, PRAZO);

    it('corrida com o lançamento: só um vence, e nunca sobra lançamento vivo com o JCP cancelado', async () => {
      const vincular = InterestOnEquityRepository.prototype.markPosted;
      const abrirTx = InterestOnEquityRepository.prototype.runTransaction;
      // 1. O /lancamento leu o lançamento vivo; antes do vínculo dele, alguém estorna no razão e cancela.
      const dono = await cenario();
      const a = await semVinculo(dono);
      jest.spyOn(InterestOnEquityRepository.prototype, 'runTransaction').mockImplementationOnce(async function (this: InterestOnEquityRepository, fn) {
        await estornarNoRazao(dono, a.entryId);
        expect(resposta(await cancelar(dono, a.id))).toEqual(CANCELADO);
        return abrirTx.call(this, fn);
      } as typeof abrirTx);
      expect(resposta(await concluir(dono, a.id))).toEqual(CANCELADO);
      expect([await status(a.id), await razao(dono), (await trilhas(a.id)).length, (await parteA(dono)).length]).toEqual(['CANCELLED', 2, 2, 0]);
      // 2. O vínculo entra entre a leitura e a transação do cancelamento: recusa, e repetir conclui pelo caminho comum.
      const b = await presoEstornado(dono);
      jest.spyOn(InterestOnEquityRepository.prototype, 'runTransaction').mockImplementationOnce(async function (this: InterestOnEquityRepository, fn) {
        await vincular.call(this, dono.id, b.id, b.entryId);
        return abrirTx.call(this, fn);
      } as typeof abrirTx);
      const perdeu = await cancelar(dono, b.id);
      expect([perdeu.status, perdeu.body.message, await status(b.id)]).toEqual([409, expect.stringContaining('mudou de status durante o cancelamento'), 'POSTED']);
      expect(resposta(await cancelar(dono, b.id))).toEqual(CANCELADO);
      expect([await razao(dono), (await trilhas(b.id)).length]).toEqual([4, 2]);
      // 3. Dois cancelamentos juntos: uma trilha só.
      const c = await presoEstornado(dono);
      await Promise.all([cancelar(dono, c.id), cancelar(dono, c.id)]);
      expect([await status(c.id), await razao(dono), (await trilhas(c.id)).length]).toEqual(['CANCELLED', 6, 2]);
    }, PRAZO);

    it('outro dono recebe 404 e quem não pode gerir recebe 403; nada muda', async () => {
      const [dono, vizinho] = [await cenario(), await cenario()];
      const { id } = await presoEstornado(dono);
      expect((await cancelar(vizinho, id)).status).toBe(404);
      jest.spyOn(AccountingPolicy.prototype, 'canManageTaxAssessment').mockReturnValueOnce(false);
      expect((await cancelar(dono, id)).status).toBe(403);
      expect([await status(id), (await trilhas(id)).length]).toEqual(['PENDING_POST', 0]);
    }, PRAZO);

    it('POSTED com o lançamento estornado à mão já cancelava antes e segue igual, sem 2º estorno', async () => {
      const dono = await cenario();
      const { id, entryId } = (await confirmar(dono)).r.body.data;
      await estornarNoRazao(dono, entryId);
      expect(resposta(await cancelar(dono, id))).toEqual(CANCELADO);
      expect([await razao(dono), (await trilhas(id)).length]).toEqual([2, 2]);
    }, PRAZO);
  });
});
