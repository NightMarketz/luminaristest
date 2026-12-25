/**
 * BE-INCR-CICLO-FISCAL PR-1 (BRIEF itens 6 a 11) — a rotina com o calendário e os tratadores brasileiros de verdade (pela
 * factory) e a leitura por `GET /api/accounting/tax-obligations`, no app Express real sobre SQLite real.
 *
 * Presumido, serviço de R$ 100.000,00 em novembro/2026 ⇒ PIS 0,65% = 650,00; Cofins 3% = 3.000,00 (IN RFB 2.121 art. 128).
 */
import request from 'supertest';
import prisma from '@/lib/prisma';
import { getFactory } from '@/lib/factory';
import { AccountingPolicy } from '@/features/accounting/policies/AccountingPolicy';
import { CompanyFiscalProfileRepository } from '@/features/accounting/repositories/CompanyFiscalProfileRepository';
import { TaxObligationOccurrenceRepository } from '@/features/accounting/repositories/TaxObligationOccurrenceRepository';
import type { TaxObligationView } from '@/features/accounting/dtos/ComplianceCycleDto';
import { authHeader, makeApp, pushTestSchema, seedUnit } from '@test/helpers';

const app = makeApp();
const URL = '/api/accounting/tax-obligations';
type Dono = { id: string; username: string; unitId: string };

let seq = 0;
async function novoDono(regime?: string): Promise<Dono> {
  seq += 1;
  const nome = `obrig-${seq}`;
  const u = await prisma.user.create({ data: { name: nome, username: nome, email: `${nome}@test.local`, password: 'x', role: 'USER' } });
  const unitId = `unit-${nome}`;
  await seedUnit({ userId: u.id, id: unitId });
  if (regime) {
    await prisma.companyFiscalProfile.create({ data: { userId: u.id, anoCalendario: 2026, regime, ecfIndAliqCsll: '1', ecfIndRecReceita: '2', createdById: u.id, updatedById: u.id } });
    await prisma.fiscalProfile.create({ data: { userId: u.id, unitId, regimeTributario: regime, pisCofinsRegime: 'CUMULATIVO' } });
  }
  return { ...u, unitId };
}
async function receita(dono: Dono, data: string, cents: number): Promise<void> {
  const conta = (code: string, nature: string) => prisma.account.create({ data: { userId: dono.id, unitId: dono.unitId, code, name: code, nature, acceptsEntries: true } });
  const [caixa, vendas] = [await conta('1.1', 'Asset'), await conta('3.1', 'Revenue')];
  const e = await prisma.journalEntry.create({ data: { userId: dono.id, unitId: dono.unitId, date: new Date(`${data}T12:00:00.000Z`), description: 'venda', status: 'Posted' } });
  await prisma.posting.create({ data: { userId: dono.id, unitId: dono.unitId, entryId: e.id, accountId: caixa.id, debitCents: cents, creditCents: 0 } });
  await prisma.posting.create({ data: { userId: dono.id, unitId: dono.unitId, entryId: e.id, accountId: vendas.id, debitCents: 0, creditCents: cents } });
}
const ler = (dono: Dono, query: Record<string, string> = {}) => request(app).get(URL).query({ unitId: dono.unitId, year: '2026', ...query }).set(authHeader(dono));
const naData = (iso: string) =>
  jest.useFakeTimers({ now: new Date(iso), doNotFake: ['nextTick', 'setImmediate', 'clearImmediate', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'queueMicrotask', 'performance', 'hrtime'] });

describe('ciclo de obrigações, de ponta a ponta', () => {
  beforeAll(() => pushTestSchema());
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });
  afterAll(() => prisma.$disconnect());

  it('sem token 401; chave extra, ano fora da faixa, estado desconhecido ou sem unidade 400; sem permissão 403; sem ocorrência lista vazia', async () => {
    const dono = await novoDono();
    expect((await request(app).get(URL).query({ unitId: dono.unitId, year: '2026' })).status).toBe(401);
    for (const q of [{ foo: '1' }, { year: '1999' }, { state: 'PAGA' }, { until: '31/12/2026' }, { unitId: '' }] as Record<string, string>[]) expect([q, (await ler(dono, q)).status]).toEqual([q, 400]);
    expect((await ler(dono)).body).toEqual({ success: true, data: [] });
    jest.spyOn(AccountingPolicy.prototype, 'canReadTaxAssessment').mockReturnValue(false);
    expect((await ler(dono)).status).toBe(403);
  });

  it('Presumido: materializa o ano, calcula o que o serviço dono calcula e lista; a 2ª passada não escreve; o prazo muda só com o relógio', async () => {
    const dono = await novoDono('PRESUMIDO');
    await receita(dono, '2026-11-10', 100_000_00);
    const ciclo = getFactory().getComplianceCycleService();
    const primeira = await ciclo.process('2026-12-10');
    expect(primeira).toMatchObject({ companies: 1, failures: 0 });
    expect(primeira.materialized).toBeGreaterThan(24);

    naData('2026-12-16T15:00:00.000Z');
    const res = await ler(dono);
    expect(res.status).toBe(200);
    const lista = res.body.data as TaxObligationView[];
    const achar = (obligation: string, period: string, em = lista) => em.find((o) => o.obligation === obligation && o.period === period);
    expect(lista.map((o) => o.dueDate)).toEqual(lista.map((o) => o.dueDate).sort());

    // Janeiro não tem mês anterior a confirmar: sai a prévia. Novembro espera outubro (a ordem é do serviço dono).
    expect(achar('PIS', '2026-01')).toMatchObject({ dueDate: '2026-02-25', state: 'AWAITING_PREREQUISITE', dueStatus: 'OVERDUE', prerequisites: [{ code: 'PROVISION_ACCOUNTS_MISSING' }], preview: { taxes: { PIS: { payableCents: '0' } } } });
    expect(achar('PIS', '2026-12')).toMatchObject({ state: 'EXPECTED', preview: null });
    const direto = await request(app).post('/api/accounting/tax-assessments/pis-cofins/preview').set(authHeader(dono)).send({ unitId: dono.unitId, anoCalendario: 2026, periodo: 'M11' });
    expect(direto.status).toBe(200);
    expect(achar('PIS', '2026-11')?.preview?.taxes.PIS).toEqual({ baseCents: '10000000', dueCents: '65000', payableCents: direto.body.data.pis.aPagarCents });
    expect(achar('COFINS', '2026-11')?.preview?.taxes.COFINS.payableCents).toBe('300000');

    // Vence em 24/12 (quinta): na quarta, 16, faltam 6 dias úteis; na quinta, 17, faltam 5.
    expect(achar('PIS', '2026-11')).toMatchObject({ dueDate: '2026-12-24', dueStatus: 'ON_TIME', businessDaysToDue: 6 });
    const antes = await prisma.taxObligationOccurrence.findMany({ where: { userId: dono.id }, orderBy: { id: 'asc' } });
    naData('2026-12-17T15:00:00.000Z');
    expect(achar('PIS', '2026-11', (await ler(dono)).body.data)).toMatchObject({ dueStatus: 'DUE_SOON', businessDaysToDue: 5 });
    naData('2026-12-26T15:00:00.000Z');
    expect(achar('PIS', '2026-11', (await ler(dono)).body.data)).toMatchObject({ dueStatus: 'OVERDUE', businessDaysToDue: 0 });
    jest.useRealTimers();

    expect(await ciclo.process('2026-12-10')).toMatchObject({ failures: 0, materialized: 0, previews: 0, awaiting: 0 });
    expect(await prisma.taxObligationOccurrence.findMany({ where: { userId: dono.id }, orderBy: { id: 'asc' } })).toEqual(antes);

    const filtrada = (await ler(dono, { state: 'EXPECTED', until: '2027-01-31' })).body.data as TaxObligationView[];
    expect(filtrada.length).toBeGreaterThan(0);
    expect(filtrada.every((o) => o.state === 'EXPECTED' && o.dueDate <= '2027-01-31')).toBe(true);
    expect((await ler(await novoDono())).body.data).toEqual([]); // outra PJ não vê nada
  }, 60_000);

  it('reprocessar roda só a ocorrência pedida, pelo caminho da rotina; a 2ª vez sem dado novo não grava; 400, 403 e 404', async () => {
    const dono = await novoDono('PRESUMIDO');
    const ciclo = getFactory().getComplianceCycleService();
    await ciclo.process('2026-12-10');
    naData('2026-12-10T15:00:00.000Z');
    const achar = async (obligation: string, period: string) => prisma.taxObligationOccurrence.findFirstOrThrow({ where: { userId: dono.id, obligation, period } });
    const pis = await achar('PIS', '2026-11');
    const cofins = await achar('COFINS', '2026-11');
    await receita(dono, '2026-11-10', 100_000_00);
    const reprocessar = (quem: Dono, id: string, body: object = { unitId: quem.unitId }) => request(app).post(`${URL}/${id}/reprocess`).set(authHeader(quem)).send(body);

    const primeira = await reprocessar(dono, pis.id);
    expect(primeira.status).toBe(200);
    expect(primeira.body.data).toMatchObject({ id: pis.id, preview: { taxes: { PIS: { dueCents: '65000' } } } });
    const gravada = await achar('PIS', '2026-11');
    expect(gravada.version).toBe(pis.version + 1);
    expect(await achar('COFINS', '2026-11')).toEqual(cofins); // a vizinha não foi tocada

    expect((await reprocessar(dono, pis.id)).status).toBe(200);
    expect(await achar('PIS', '2026-11')).toEqual(gravada);

    // Período em curso: a rotina não olha, o reprocessamento também não.
    const dezembro = await achar('PIS', '2026-12');
    expect((await reprocessar(dono, dezembro.id)).body.data).toMatchObject({ state: 'EXPECTED', preview: null });
    expect(await achar('PIS', '2026-12')).toEqual(dezembro);

    expect((await reprocessar(dono, pis.id, { unitId: dono.unitId, forcar: true })).status).toBe(400);
    expect((await reprocessar(await novoDono(), pis.id)).status).toBe(404);
    jest.spyOn(AccountingPolicy.prototype, 'canManageTaxAssessment').mockReturnValue(false);
    expect((await reprocessar(dono, pis.id)).status).toBe(403);
    expect(await achar('PIS', '2026-11')).toEqual(gravada);
  }, 60_000);

  const marcar = (quem: Dono, id: string, body: object) => request(app).patch(`${URL}/${id}`).set(authHeader(quem)).send({ unitId: quem.unitId, ...body });
  const ocorrencia = (dono: Dono, obligation: string, period: string) => prisma.taxObligationOccurrence.findFirstOrThrow({ where: { userId: dono.id, obligation, period } });

  it('DCTFWeb do 13º: a rotina de dezembro deixa a pergunta de pé, também para quem acompanha desde dezembro, e ela se marca antes do prazo', async () => {
    const dono = await novoDono('PRESUMIDO');
    await prisma.companyFiscalProfile.updateMany({ where: { userId: dono.id }, data: { complianceTrackingSince: '2026-12' } });
    expect(await getFactory().getComplianceCycleService().process('2026-12-10')).toMatchObject({ failures: 0 });
    expect(await prisma.taxObligationOccurrence.count({ where: { userId: dono.id, period: '2026-11', deletedAt: null } })).toBe(0);
    const do13 = await ocorrencia(dono, 'DCTFWEB', '2026-13');
    expect(do13).toMatchObject({ state: 'EXPECTED', dueDate: '2026-12-18', notice: expect.stringContaining('13º salário') });
    naData('2026-12-01T15:00:00.000Z');
    expect((await marcar(dono, do13.id, { state: 'COMPLETED', kind: 'FILED' })).body.code).toBe('TAX_OBLIGATION_PERIOD_OPEN');
    naData('2026-12-02T15:00:00.000Z');
    expect((await marcar(dono, do13.id, { state: 'COMPLETED', kind: 'FILED', receipt: 'R-13' })).body.data).toMatchObject({ state: 'COMPLETED', notice: 'Entregue — recibo R-13.' });
  }, 60_000);

  const marcadas = (dono: Dono) => prisma.auditEvent.findMany({ where: { scopeUserId: dono.id, eventType: 'fiscal.tax_obligation.marked' }, orderBy: { seq: 'asc' } });

  it('marcar: entrega e dispensa gravam estado, quem marcou e auditoria juntos; final não muda; corpo ruim 400; outra PJ 404; sem permissão 403', async () => {
    const dono = await novoDono('PRESUMIDO');
    await getFactory().getComplianceCycleService().process('2027-02-10');
    const ecd = await ocorrencia(dono, 'ECD', '2026');
    expect(ecd).toMatchObject({ state: 'AWAITING_PREREQUISITE', prerequisites: [expect.objectContaining({ code: 'YEAR_NOT_CLOSED' })] });

    // Entregue ou pago só depois do fim do período (dono, 23/12/2026): no último dia ainda não.
    naData('2026-12-31T15:00:00.000Z');
    for (const kind of ['FILED', 'PAID']) {
      const cedo = await marcar(dono, ecd.id, { state: 'COMPLETED', kind });
      expect([cedo.status, cedo.body.code]).toEqual([400, 'TAX_OBLIGATION_PERIOD_OPEN']);
    }
    naData('2027-01-01T15:00:00.000Z');
    for (const body of [
      { state: 'WAIVED', kind: 'WAIVED' },
      { state: 'WAIVED', kind: 'WAIVED', reason: '   ' },
      { state: 'COMPLETED', kind: 'WAIVED' },
      { state: 'COMPLETED', kind: 'PAID', receipt: 'x' },
      { state: 'COMPLETED', kind: 'FILED', reason: 'x' },
      { state: 'COMPLETED', kind: 'FILED', extra: 1 },
      { state: 'CONFIRMED', kind: 'FILED' },
    ]) expect([body, (await marcar(dono, ecd.id, body)).status]).toEqual([body, 400]);
    expect((await marcar(await novoDono(), ecd.id, { state: 'COMPLETED', kind: 'FILED' })).status).toBe(404);
    jest.spyOn(AccountingPolicy.prototype, 'canManageTaxAssessment').mockReturnValueOnce(false);
    expect((await marcar(dono, ecd.id, { state: 'COMPLETED', kind: 'FILED' })).status).toBe(403);
    expect(await ocorrencia(dono, 'ECD', '2026')).toEqual(ecd);

    // A auditoria falhando, a marcação não fica.
    const falha = jest.spyOn(getFactory().getAuditService(), 'append').mockRejectedValueOnce(new Error('sem auditoria'));
    expect((await marcar(dono, ecd.id, { state: 'COMPLETED', kind: 'FILED' })).status).toBe(500);
    falha.mockRestore();
    expect(await ocorrencia(dono, 'ECD', '2026')).toEqual(ecd);

    const res = await marcar(dono, ecd.id, { state: 'COMPLETED', kind: 'FILED', receipt: 'REC-123' });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ state: 'COMPLETED', dueStatus: null, notice: 'Entregue — recibo REC-123.', marked: true });
    expect((await ocorrencia(dono, 'ECD', '2026')).markedById).toBe(dono.id);
    const [evento, ...resto] = await marcadas(dono);
    expect(resto).toEqual([]);
    expect(JSON.parse(evento.payload)).toEqual({ occurrenceId: ecd.id, obligation: 'ECD', period: '2026', from: 'AWAITING_PREREQUISITE', to: 'COMPLETED', receipt: 'REC-123' });

    for (const body of [{ state: 'COMPLETED', kind: 'PAID' }, { state: 'WAIVED', kind: 'WAIVED', reason: 'x' }]) {
      const final = await marcar(dono, ecd.id, body);
      expect([final.status, final.body.code]).toEqual([409, 'TAX_OBLIGATION_INVALID_TRANSITION']);
    }

    const pis = await ocorrencia(dono, 'PIS', '2026-01');
    expect((await marcar(dono, pis.id, { state: 'WAIVED', kind: 'WAIVED', reason: 'sem movimento' })).body.data).toMatchObject({ state: 'WAIVED', notice: 'sem movimento' });
    const depois = await ocorrencia(dono, 'PIS', '2026-01');
    await getFactory().getComplianceCycleService().process('2027-02-10');
    expect(await ocorrencia(dono, 'PIS', '2026-01')).toEqual(depois); // a rotina não mexe no que é final
    expect(await marcadas(dono)).toHaveLength(2);
  }, 60_000);

  it('desfazer a marcação: volta ao calendário e a rotina refaz; audita junto; sem marcação, ou concluída pelo registro, 409; 400, 403 e 404', async () => {
    const dono = await novoDono('PRESUMIDO');
    const ciclo = getFactory().getComplianceCycleService();
    await receita(dono, '2026-11-10', 100_000_00);
    await ciclo.process('2026-12-10');
    naData('2026-12-10T15:00:00.000Z');
    const desfazer = (id: string, quem = dono, body: object = {}) => request(app).post(`${URL}/${id}/unmark`).set(authHeader(quem)).send({ unitId: quem.unitId, ...body });
    const antes = await ocorrencia(dono, 'PIS', '2026-11');
    expect(antes.previewSha256).not.toBeNull();
    const semMarca = await desfazer(antes.id);
    expect([semMarca.status, semMarca.body.code]).toEqual([409, 'TAX_OBLIGATION_NOT_MARKED']);

    await marcar(dono, antes.id, { state: 'COMPLETED', kind: 'PAID' });
    const marcada = await ocorrencia(dono, 'PIS', '2026-11');
    expect((await desfazer(antes.id, dono, { extra: 1 })).status).toBe(400);
    expect((await desfazer(antes.id, await novoDono())).status).toBe(404);
    jest.spyOn(AccountingPolicy.prototype, 'canManageTaxAssessment').mockReturnValueOnce(false);
    expect((await desfazer(antes.id)).status).toBe(403);
    const falha = jest.spyOn(getFactory().getAuditService(), 'append').mockRejectedValueOnce(new Error('sem auditoria'));
    expect((await desfazer(antes.id)).status).toBe(500);
    falha.mockRestore();
    expect(await ocorrencia(dono, 'PIS', '2026-11')).toEqual(marcada);

    // Dois cliques ao mesmo tempo: só um desfaz, e a auditoria conta um.
    const cliques = await Promise.all([desfazer(antes.id), desfazer(antes.id)]);
    expect(cliques.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(cliques.find((r) => r.status === 200)!.body.data).toMatchObject({ state: 'EXPECTED', notice: null, marked: false, dueStatus: expect.any(String) });
    const eventos = await prisma.auditEvent.findMany({ where: { scopeUserId: dono.id, eventType: 'fiscal.tax_obligation.unmarked' } });
    expect(eventos.map((e) => JSON.parse(e.payload))).toEqual([{ occurrenceId: antes.id, obligation: 'PIS', period: '2026-11', from: 'COMPLETED', to: 'EXPECTED' }]);

    await ciclo.process('2026-12-10');
    expect(await ocorrencia(dono, 'PIS', '2026-11')).toMatchObject({ state: antes.state, prerequisites: antes.prerequisites, markedById: null, previewSha256: antes.previewSha256 });

    // A dispensa vale antes do fim do período, e também se desfaz.
    const dezembro = await ocorrencia(dono, 'PIS', '2026-12');
    expect((await marcar(dono, dezembro.id, { state: 'WAIVED', kind: 'WAIVED', reason: 'encerrou as atividades' })).status).toBe(200);
    expect((await desfazer(dezembro.id)).body.data).toMatchObject({ state: 'EXPECTED', notice: null });

    // O que o registro próprio concluiu não tem marcação.
    await prisma.taxObligationOccurrence.update({ where: { id: dezembro.id }, data: { state: 'COMPLETED', sourceType: 'simples_apuracao', sourceId: 'x' } });
    expect((await desfazer(dezembro.id)).body.code).toBe('TAX_OBLIGATION_NOT_MARKED');
  }, 60_000);

  it('entrada da ocorrência: a prévia seguinte usa; chave da ocorrência, chave estranha, valor ruim e família sem entrada 400; final 409', async () => {
    const dono = await novoDono('PRESUMIDO');
    const ciclo = getFactory().getComplianceCycleService();
    await receita(dono, '2026-11-10', 100_000_00);
    await ciclo.process('2026-12-10');
    naData('2026-12-10T15:00:00.000Z');
    const pis = await ocorrencia(dono, 'PIS', '2026-11');
    const informar = (id: string, input: unknown, quem = dono) => request(app).put(`${URL}/${id}/input`).set(authHeader(quem)).send({ unitId: quem.unitId, input });
    const retencao = { retencoes: [{ tributo: 'PIS', valorCents: '1000' }] };

    for (const input of [{ unitId: 'outra' }, { periodo: 'M01' }, { foo: 1 }, { retencoes: [{ tributo: 'PIS', valorCents: '-1' }] }, 'texto', null]) {
      expect([input, (await informar(pis.id, input)).status]).toEqual([input, 400]);
    }
    expect((await informar(pis.id, retencao, await novoDono())).status).toBe(404);
    const ecd = await ocorrencia(dono, 'ECD', '2026');
    expect((await informar(ecd.id, {})).body.code).toBe('TAX_OBLIGATION_INPUT_NOT_ACCEPTED');
    expect(await ocorrencia(dono, 'PIS', '2026-11')).toEqual(pis);

    const gravada = await informar(pis.id, retencao);
    expect([gravada.status, gravada.body.data.informedInput]).toEqual([200, expect.objectContaining(retencao)]);
    // L-20261223-152726-87e9: a trilha diz quem informou e quais campos, sem os valores.
    const trilha = await prisma.auditEvent.findMany({ where: { scopeUserId: dono.id, eventType: 'fiscal.tax_obligation.input_informed' } });
    expect(trilha.map((e) => [e.actorUserId, JSON.parse(e.payload)])).toEqual([[dono.id, { occurrenceId: pis.id, obligation: 'PIS', period: '2026-11', fields: Object.keys(gravada.body.data.informedInput).sort().join(','), inputSha256: expect.stringMatching(/^[0-9a-f]{64}$/) }]]);
    const guardada = await ocorrencia(dono, 'PIS', '2026-11');
    expect(guardada.informedInput).toMatchObject(retencao);
    expect(guardada.informedInput).not.toHaveProperty('unitId');
    // a apuração de PIS e Cofins é uma só: a irmã do mesmo mês recebe a mesma entrada, e nenhum outro mês
    expect((await ocorrencia(dono, 'COFINS', '2026-11')).informedInput).toEqual(guardada.informedInput);
    expect(await prisma.taxObligationOccurrence.findMany({ where: { userId: dono.id, period: { not: '2026-11' } }, select: { informedInput: true }, distinct: ['informedInput'] })).toEqual([{ informedInput: null }]);
    await ciclo.process('2026-12-10');
    expect((await ocorrencia(dono, 'PIS', '2026-11')).preview).toMatchObject({ taxes: { PIS: { dueCents: '65000', payableCents: '64000' } } });

    await marcar(dono, pis.id, { state: 'COMPLETED', kind: 'PAID' });
    const final = await informar(pis.id, retencao);
    expect([final.status, final.body.code]).toEqual([409, 'TAX_OBLIGATION_INPUT_CLOSED']);
    jest.spyOn(AccountingPolicy.prototype, 'canManageTaxAssessment').mockReturnValue(false);
    expect((await informar(pis.id, retencao)).status).toBe(403);
  }, 60_000);

  it('entrada com uma irmã já marcada: ela guarda a mesma entrada, continua marcada e, desfeita, é calculada com ela', async () => {
    const dono = await novoDono('PRESUMIDO');
    const ciclo = getFactory().getComplianceCycleService();
    await receita(dono, '2026-11-10', 100_000_00);
    await ciclo.process('2026-12-10');
    naData('2026-12-10T15:00:00.000Z');
    const [pis, cofins] = [await ocorrencia(dono, 'PIS', '2026-11'), await ocorrencia(dono, 'COFINS', '2026-11')];
    const informar = (id: string, input: unknown) => request(app).put(`${URL}/${id}/input`).set(authHeader(dono)).send({ unitId: dono.unitId, input });
    const desfazer = (id: string) => request(app).post(`${URL}/${id}/unmark`).set(authHeader(dono)).send({ unitId: dono.unitId });
    const entradas = async (period: string, ...obrigacoes: string[]) => Promise.all(obrigacoes.map(async (o) => (await ocorrencia(dono, o, period)).informedInput));

    await marcar(dono, pis.id, { state: 'COMPLETED', kind: 'PAID' });
    const paga = await ocorrencia(dono, 'PIS', '2026-11');
    const retencoes = [{ tributo: 'PIS', valorCents: '1000' }, { tributo: 'COFINS', valorCents: '2000' }];
    expect((await informar(cofins.id, { retencoes })).status).toBe(200);
    const [doPis, daCofins] = await entradas('2026-11', 'PIS', 'COFINS');
    expect(daCofins).toMatchObject({ retencoes });
    expect(doPis).toEqual(daCofins);
    // Só a entrada muda na que está marcada: nem o estado, nem o aviso, nem a prévia com que foi paga.
    const { version, updatedAt, lastRunAt, informedInput, ...intacta } = paga;
    expect([informedInput, version, updatedAt, lastRunAt]).toEqual([null, expect.any(Number), expect.any(Date), expect.any(Date)]);
    expect(await ocorrencia(dono, 'PIS', '2026-11')).toMatchObject(intacta);

    // Marcadas as duas e desfeitas em qualquer ordem, nenhuma perde a entrada.
    await marcar(dono, cofins.id, { state: 'COMPLETED', kind: 'PAID' });
    for (const { id } of [pis, cofins]) expect((await desfazer(id)).status).toBe(200);
    expect(await entradas('2026-11', 'PIS', 'COFINS')).toEqual([daCofins, daCofins]);
    await ciclo.process('2026-12-10');
    expect((await ocorrencia(dono, 'PIS', '2026-11')).preview).toMatchObject({ taxes: { PIS: { dueCents: '65000', payableCents: '64000' } } });
    expect((await ocorrencia(dono, 'COFINS', '2026-11')).preview).toMatchObject({ taxes: { COFINS: { dueCents: '300000', payableCents: '298000' } } });

    // IRPJ e CSLL: a mesma regra.
    const [irpj, csll] = [await ocorrencia(dono, 'DARF_IRPJ', '2026-T03'), await ocorrencia(dono, 'DARF_CSLL', '2026-T03')];
    expect((await marcar(dono, irpj.id, { state: 'WAIVED', kind: 'WAIVED', reason: 'sem movimento' })).status).toBe(200);
    expect((await informar(csll.id, { deducoes: [{ tributo: 'IRPJ', tipo: 'IRRF', valorCents: '1000' }] })).status).toBe(200);
    expect((await desfazer(irpj.id)).status).toBe(200);
    const [doIrpj, daCsll] = await entradas('2026-T03', 'DARF_IRPJ', 'DARF_CSLL');
    expect(daCsll).not.toBeNull();
    expect(doIrpj).toEqual(daCsll);
  }, 60_000);

  it('política no perfil: grava e audita; ausente mantém; família ou unidade estranha recusa; a unidade escolhida vale na rotina', async () => {
    const dono = await novoDono('PRESUMIDO');
    const outraUnidade = `${dono.unitId}-b`;
    await seedUnit({ userId: dono.id, id: outraUnidade });
    await prisma.fiscalProfile.create({ data: { userId: dono.id, unitId: outraUnidade, regimeTributario: 'PRESUMIDO', pisCofinsRegime: 'CUMULATIVO' } });
    const perfil = (corpo: object, ano = 2026) => request(app).put(`/api/accounting/company-fiscal-profile/${ano}`).set(authHeader(dono)).send({ unitId: dono.unitId, regime: 'PRESUMIDO', ...corpo });
    const politica = { complianceAutoConfirmFamilies: ['PIS_COFINS', 'IRPJ_CSLL'], complianceCutoffBusinessDay: 7, assessmentUnitId: outraUnidade, complianceTrackingSince: '2026-01' };

    for (const [corpo, status] of [
      [{ complianceAutoConfirmFamilies: ['REINF'] }, 400],
      [{ complianceAutoConfirmFamilies: ['X9'] }, 400],
      [{ complianceCutoffBusinessDay: 0 }, 400],
      [{ complianceTrackingSince: '2026-13' }, 400],
      [{ complianceTrackingSince: '2025-12' }, 400], // o mês é do ano do perfil
      [{ assessmentUnitId: (await novoDono()).unitId }, 404],
    ] as const) expect([corpo, (await perfil(corpo)).status]).toEqual([corpo, status]);

    const ciclo = getFactory().getComplianceCycleService();
    await ciclo.process('2026-12-10');
    expect((await ocorrencia(dono, 'PIS', '2026-01')).prerequisites).toMatchObject([{ code: 'UNIT_NOT_DEFINED' }]);
    // Uma apuração confirmada antes de mexer na política continua confirmada depois.
    const confirmada = await request(app).post('/api/accounting/tax-assessments/pis-cofins').set(authHeader(dono)).send({ unitId: dono.unitId, anoCalendario: 2026, periodo: 'M01', expectedAPagarCents: { PIS: '0', COFINS: '0' } });
    expect(confirmada.status).toBeLessThan(300);

    expect((await perfil(politica)).body.data).toMatchObject(politica);
    expect((await perfil({})).body.data).toMatchObject(politica); // a tela que não conhece os campos não os apaga
    expect((await prisma.taxAssessment.findMany({ where: { userId: dono.id } })).map((a) => a.status)).toEqual(['CONFIRMED', 'CONFIRMED']);
    const eventos = await prisma.auditEvent.findMany({ where: { scopeUserId: dono.id, eventType: 'company_fiscal_profile.updated' }, orderBy: { seq: 'asc' } });
    expect(JSON.parse(eventos.at(-1)!.payload)).toMatchObject({ complianceAutoConfirmFamilies: 'PIS_COFINS,IRPJ_CSLL', complianceCutoffBusinessDay: '7', assessmentUnitId: outraUnidade, complianceTrackingSince: '2026-01' });

    await ciclo.process('2026-12-10');
    expect((await ocorrencia(dono, 'PIS', '2026-02')).unitId).toBe(outraUnidade); // vence a da apuração confirmada

    const copia = await request(app).post('/api/accounting/company-fiscal-profile/2027/copiar-de/2026').set(authHeader(dono)).query({ unitId: dono.unitId }).send({ unitId: dono.unitId });
    expect(copia.body.data).toMatchObject({ ...politica, complianceTrackingSince: null }); // é do ano em que a empresa começou a usar
    await request(app).delete('/api/accounting/company-fiscal-profile/2027').query({ unitId: dono.unitId }).set(authHeader(dono));
    expect((await perfil({}, 2027)).body.data).toMatchObject({ complianceAutoConfirmFamilies: [], complianceCutoffBusinessDay: 5, assessmentUnitId: null, complianceTrackingSince: null });
    // L-20261223-152720-de6e: unidade apagada depois — a cópia zera a referência; escolhê-la de novo continua recusado.
    await request(app).delete('/api/accounting/company-fiscal-profile/2027').query({ unitId: dono.unitId }).set(authHeader(dono));
    await prisma.dynamicTableData.update({ where: { id: outraUnidade }, data: { deletedAt: new Date() } });
    const semUnidade = await request(app).post('/api/accounting/company-fiscal-profile/2027/copiar-de/2026').set(authHeader(dono)).query({ unitId: dono.unitId }).send({ unitId: dono.unitId });
    expect([semUnidade.status, semUnidade.body.data?.assessmentUnitId]).toEqual([201, null]);
    expect((await perfil({ assessmentUnitId: outraUnidade }, 2027)).status).toBe(409);
  }, 60_000);

  it('o dia em que cada família foi ligada: quem entra conta de hoje, quem já estava mantém, desligar e religar conta de novo, e a virada do ano herda', async () => {
    const dono = await novoDono('PRESUMIDO');
    const perfil = async (hoje: string, corpo: object, ano = 2026) => {
      naData(`${hoje}T15:00:00.000Z`);
      const r = await request(app).put(`/api/accounting/company-fiscal-profile/${ano}`).set(authHeader(dono)).send({ unitId: dono.unitId, regime: 'PRESUMIDO', ...corpo });
      return r.status === 200 ? r.body.data.complianceAutoConfirmSince : r.status;
    };
    const ligar = (hoje: string, familias: string[], ano?: number) => perfil(hoje, { complianceAutoConfirmFamilies: familias }, ano);

    expect(await perfil('2026-11-10', { complianceAutoConfirmSince: { PIS_COFINS: '2026-01-01' } })).toBe(400); // nunca vem do corpo
    expect(await ligar('2026-11-10', ['PIS_COFINS'])).toEqual({ PIS_COFINS: '2026-11-10' });
    expect(await ligar('2026-11-20', ['PIS_COFINS', 'IRPJ_CSLL'])).toEqual({ PIS_COFINS: '2026-11-10', IRPJ_CSLL: '2026-11-20' });
    expect(await perfil('2026-11-25', {})).toEqual({ PIS_COFINS: '2026-11-10', IRPJ_CSLL: '2026-11-20' });
    expect(await ligar('2026-11-26', ['IRPJ_CSLL'])).toEqual({ IRPJ_CSLL: '2026-11-20' });
    expect(await ligar('2026-12-05', ['IRPJ_CSLL', 'PIS_COFINS'])).toEqual({ IRPJ_CSLL: '2026-11-20', PIS_COFINS: '2026-12-05' });
    const evento = await prisma.auditEvent.findFirstOrThrow({ where: { scopeUserId: dono.id, eventType: 'company_fiscal_profile.updated' }, orderBy: { seq: 'desc' } });
    expect(JSON.parse(evento.payload).complianceAutoConfirmSince).toBe('IRPJ_CSLL:2026-11-20,PIS_COFINS:2026-12-05');

    naData('2027-01-04T15:00:00.000Z');
    const copia = await request(app).post('/api/accounting/company-fiscal-profile/2027/copiar-de/2026').set(authHeader(dono)).query({ unitId: dono.unitId }).send({ unitId: dono.unitId });
    expect(copia.body.data.complianceAutoConfirmSince).toEqual({ IRPJ_CSLL: '2026-11-20', PIS_COFINS: '2026-12-05' });
    await request(app).delete('/api/accounting/company-fiscal-profile/2027').query({ unitId: dono.unitId }).set(authHeader(dono));
    expect(await ligar('2027-01-05', ['IRPJ_CSLL', 'IBS_CBS'], 2027)).toEqual({ IRPJ_CSLL: '2026-11-20', IBS_CBS: '2027-01-05' });
  }, 60_000);

  it('registro próprio: o DAS recusa a marcação e a EFD-Reinf aceita; o registro conclui a ocorrência na rotina e no reprocessamento', async () => {
    const dono = await novoDono('SIMPLES');
    const ciclo = getFactory().getComplianceCycleService();
    const lote = (status: string) => prisma.reinfBatch.create({ data: { userId: dono.id, competencia: '2026-10', tpAmb: 2, eventos: [], sha256: status, status, geradoPorId: dono.id } });
    // Um lote gerado e ainda não transmitido: a rotina o adota (sem ele, sem fato, ela dispensaria a competência).
    const gerado = await lote('GERADO');
    await ciclo.process('2026-12-10');
    const das = await ocorrencia(dono, 'DAS', '2026-10');
    const recusa = async (id: string) => {
      const r = await marcar(dono, id, { state: 'COMPLETED', kind: 'PAID' });
      expect([r.status, r.body.code]).toEqual([400, 'TAX_OBLIGATION_HAS_OWN_RECORD']);
    };
    await recusa(das.id);
    const apuracao = await prisma.simplesApuracao.create({
      data: { userId: dono.id, unitId: dono.unitId, competencia: '2026-10', regime: 'SIMPLES', valorOficialCents: 100n, numeroDocumento: 'D1', vencimento: '2026-11-20', totalCalculadoCents: 100n, divergenciaCents: 0n, memoria: {}, tabelaVersao: [], status: 'CONFIRMED', createdById: dono.id },
    });
    await recusa(das.id);
    expect(await ocorrencia(dono, 'DAS', '2026-10')).toEqual(das);

    naData('2026-12-10T15:00:00.000Z');
    const res = await request(app).post(`${URL}/${das.id}/reprocess`).set(authHeader(dono)).send({ unitId: dono.unitId });
    expect(res.body.data).toMatchObject({ state: 'COMPLETED', sourceType: 'simples_apuracao', sourceId: apuracao.id, prerequisites: [] });
    jest.useRealTimers();

    const reinf = await ocorrencia(dono, 'REINF', '2026-10');
    naData('2026-12-10T15:00:00.000Z');
    const reprocessar = () => request(app).post(`${URL}/${reinf.id}/reprocess`).set(authHeader(dono)).send({ unitId: dono.unitId });
    expect((await reprocessar()).body.data).toMatchObject({ state: 'FILE_GENERATED', sourceType: 'reinf_batch', sourceId: gerado.id });
    const transmitido = await lote('TRANSMITIDO');
    expect((await reprocessar()).body.data).toMatchObject({ state: 'COMPLETED', sourceType: 'reinf_batch', sourceId: transmitido.id });
  }, 60_000);

  // ------------------------------------------------------------------ AGENDA-FISCAL, PR-1: a passada pedida por uma pessoa
  const atualizar = (quem: Dono, body: object = { unitId: quem.unitId }) => request(app).post(`${URL}/run`).set(authHeader(quem)).send(body);
  const linhas = (dono: Dono) => prisma.taxObligationOccurrence.findMany({ where: { userId: dono.id }, orderBy: { id: 'asc' } });
  const NADA_GRAVADO = { materialized: 0, previews: 0, awaiting: 0, confirmed: 0, completed: 0, files: 0, failures: 0 };

  it('atualizar agora: monta o calendário só da empresa, com a rotina desligada; a 2ª vez sem dado novo não grava; 401, 400, 403 e 404 não mexem em nada', async () => {
    expect(process.env.COMPLIANCE_CYCLE_ENABLED).not.toBe('true');
    const [dono, vizinha] = [await novoDono('PRESUMIDO'), await novoDono('PRESUMIDO')];
    await receita(dono, '2026-11-10', 100_000_00);
    naData('2026-12-10T15:00:00.000Z');

    expect((await request(app).post(`${URL}/run`).send({ unitId: dono.unitId })).status).toBe(401);
    for (const corpo of [{}, { unitId: '' }, { unitId: dono.unitId, forcar: true }]) expect([corpo, (await atualizar(dono, corpo)).status]).toEqual([corpo, 400]);
    expect((await atualizar(dono, { unitId: vizinha.unitId })).status).toBe(404);
    const soLeitura = jest.spyOn(AccountingPolicy.prototype, 'canManageTaxAssessment').mockReturnValue(false);
    expect((await atualizar(dono)).status).toBe(403);
    soLeitura.mockRestore();
    expect(await linhas(dono)).toEqual([]);

    const lidas = jest.spyOn(CompanyFiscalProfileRepository.prototype, 'findByYear');
    const primeira = await atualizar(dono);
    expect(primeira.status).toBe(200);
    expect(primeira.body.data).toMatchObject({ failures: 0, confirmed: 0 });
    expect(primeira.body.data).not.toHaveProperty('companies');
    expect(primeira.body.data.materialized).toBeGreaterThan(24);
    expect((await ocorrencia(dono, 'PIS', '2026-11')).preview).toMatchObject({ taxes: { PIS: { dueCents: '65000' } } });
    // A vizinha não foi lida nem gravada.
    expect(new Set(lidas.mock.calls.map(([alvo]) => alvo.ownerUserId))).toEqual(new Set([dono.id]));
    expect(await linhas(vizinha)).toEqual([]);

    const antes = await linhas(dono);
    expect((await atualizar(dono)).body.data).toMatchObject(NADA_GRAVADO);
    expect(await linhas(dono)).toEqual(antes);
    // A rotina do servidor chega ao mesmo lugar: nada a fazer onde a pessoa já atualizou.
    expect(await getFactory().getComplianceCycleService().process('2026-12-10')).toMatchObject({ failures: 0 });
    expect(await linhas(dono)).toEqual(antes);
  }, 90_000);

  it('atualizar agora com uma passada em curso: 409 para a mesma empresa, a outra segue, a rotina pula a travada sem contar falha; solta, volta a rodar', async () => {
    const [dono, outra] = [await novoDono('PRESUMIDO'), await novoDono('PRESUMIDO')];
    naData('2026-12-10T15:00:00.000Z');
    let soltar!: () => void;
    let entrou!: () => void;
    const portao = new Promise<void>((resolve) => { soltar = resolve; });
    const dentro = new Promise<void>((resolve) => { entrou = resolve; });
    const original = CompanyFiscalProfileRepository.prototype.findByYear;
    const espera = jest.spyOn(CompanyFiscalProfileRepository.prototype, 'findByYear').mockImplementation(async function (this: CompanyFiscalProfileRepository, ...args) {
      if (args[0].ownerUserId === dono.id) {
        entrou();
        await portao;
      }
      return original.apply(this, args);
    });

    const emCurso = atualizar(dono).then((r) => r);
    await dentro;
    const segunda = await atualizar(dono);
    expect([segunda.status, segunda.body.code]).toEqual([409, 'TAX_OBLIGATION_RUN_IN_PROGRESS']);
    expect((await atualizar(outra)).status).toBe(200);
    expect((await getFactory().getComplianceCycleService().process('2026-12-10')).failures).toBe(0);
    expect(await linhas(dono)).toEqual([]);
    expect((await linhas(outra)).length).toBeGreaterThan(24);

    soltar();
    expect((await emCurso).body.data.materialized).toBeGreaterThan(24);
    espera.mockRestore();
    expect((await atualizar(dono)).body.data).toMatchObject(NADA_GRAVADO);
  }, 90_000);

  it('atualizar agora com uma etapa que falha: 200 com failures 1, a trava é solta e a passada seguinte refaz', async () => {
    const dono = await novoDono('PRESUMIDO');
    naData('2026-12-10T15:00:00.000Z');
    const falha = jest.spyOn(TaxObligationOccurrenceRepository.prototype, 'create').mockRejectedValue(new Error('banco ocupado'));
    const primeira = await atualizar(dono);
    expect([primeira.status, primeira.body.data.failures, primeira.body.data.materialized]).toEqual([200, 1, 0]);
    falha.mockRestore();
    expect((await atualizar(dono)).body.data).toMatchObject({ failures: 0 });
    expect((await linhas(dono)).length).toBeGreaterThan(24);
  }, 60_000);

  it('atualizar agora tem limite por pessoa: trocar de unidade não rende cota, outra pessoa tem a dela, e valor inválido no ambiente não o desliga', async () => {
    const [dono, outra, terceira] = [await novoDono(), await novoDono(), await novoDono()];
    const chamadas = async (quem: Dono, quantas: number) => {
      const status: number[] = [];
      for (let i = 0; i < quantas; i += 1) status.push((await atualizar(quem, { unitId: `${quem.unitId}-${i}`, extra: 1 })).status); // corpo ruim: conta antes de rodar
      return status;
    };
    process.env.TAX_OBLIGATION_RUN_RATE_LIMIT = '2';
    try {
      expect(await chamadas(dono, 3)).toEqual([400, 400, 429]);
      expect(await chamadas(outra, 1)).toEqual([400]);
      process.env.TAX_OBLIGATION_RUN_RATE_LIMIT = 'abc';
      expect(await chamadas(terceira, 11)).toEqual([...Array<number>(10).fill(400), 429]);
    } finally {
      delete process.env.TAX_OBLIGATION_RUN_RATE_LIMIT;
    }
  });
});
