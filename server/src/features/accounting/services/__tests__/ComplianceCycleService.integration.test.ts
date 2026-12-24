/**
 * BE-INCR-CICLO-FISCAL PR-1 (BRIEF itens 6, 7, 9) — a rotina com os repositórios reais e um país de mentira: o que ela
 * grava, o que deixa como está e o que conta como falha. As regras brasileiras estão nos testes dos adaptadores.
 */
import prisma from '@/lib/prisma';
import { logger } from '@/lib/logger';
import type { AccountingScope } from '@/features/platform/public/accountingScope.types';
import type { ExpectedOccurrence, OccurrencePreview } from '@/features/accounting/models/complianceCycle';
import { resolveAccountingScopeInternal } from '@/features/platform/public/resolveAccountingScopeInternal';
import type { PreviewOutcome } from '@/features/accounting/ports/ObligationHandlerPort';
import { CompanyFiscalProfileRepository } from '@/features/accounting/repositories/CompanyFiscalProfileRepository';
import { FiscalProfileRepository } from '@/features/accounting/repositories/FiscalProfileRepository';
import { ReconcilePendingRepository } from '@/features/accounting/repositories/ReconcilePendingRepository';
import { ComplianceFactRepository } from '../../repositories/ComplianceFactRepository';
import { ATOR_PLATAFORMA } from '../TaxAssessmentRecalcService';
import { TaxObligationOccurrenceRepository } from '@/features/accounting/repositories/TaxObligationOccurrenceRepository';
import { pushTestSchema, resetDb } from '@test/helpers/db';
import { seedUser } from '@test/helpers/seed';
import { ComplianceCycleService } from '../ComplianceCycleService';

const HOJE = '2026-12-10';
const espera = (obligation: string, period: string, dueDate = '2026-12-21', over: Partial<ExpectedOccurrence> = {}): ExpectedOccurrence => ({ obligation, period, dueDate, dueRule: 'R', dueSource: 'lei', dueRuleParameterId: null, ...over });
const previa = (cents: string, calculatedAt = 'x'): OccurrencePreview => ({ taxes: { T: { baseCents: null, dueCents: cents, payableCents: cents } }, parametersSha256: 'p', notices: [], calculatedAt });
class FaltaAliquota extends Error {}

describe('ComplianceCycleService.process', () => {
  let pj: string;
  let expected: ExpectedOccurrence[] | null;
  let semPrazo: string[] = [];
  let apagadas: string[] = [];
  let chamada: number;
  const preview = jest.fn<Promise<PreviewOutcome>, [{ unitId: string; actorUserId: string }, { obligation: string; period: string }]>();
  const lastConfirmedUnit = jest.fn<Promise<string | null>, [string, number]>();
  const undoEstimates = jest.fn<Promise<void>, [string, number, readonly string[], unknown]>();
  const tratador = (family: string, obligations: string[]) => ({
    family, obligations, preview, lastConfirmedUnit, undoEstimates, parseInput: (raw: unknown) => raw as Record<string, unknown>,
    toPrerequisite: (e: unknown) => (e instanceof FaltaAliquota ? { code: 'LEGAL_PARAMETER_MISSING', detail: e.message } : null),
  });
  const servico = new ComplianceCycleService({
    repo: new TaxObligationOccurrenceRepository(),
    companyProfiles: new CompanyFiscalProfileRepository(),
    units: new FiscalProfileRepository(),
    unitRows: { findUnitRowState: async (_owner: string, unitId: string) => (apagadas.includes(unitId) ? 'deleted' : 'live') },
    pendings: new ReconcilePendingRepository(),
    facts: new ComplianceFactRepository(),
    calendar: {
      countryPrerequisites: [],
      reviewableYears: 2,
      expectedOccurrences: async (_owner, ano) =>
        ano === 2026 && expected ? { occurrences: expected.filter((o) => !semPrazo.includes(o.obligation)), failures: semPrazo.map((obligation) => ({ obligation, error: new Error('regra desconhecida') })) } : null,
      periodBounds: (p) => ({ start: `${p}-01`, end: `${p}-30` }),
      businessDayCounter: async () => () => 9,
      cutoffDays: async () => () => '2026-12-07',
    },
    handlers: [tratador('A', ['TA', 'TA2']), tratador('B', ['TB'])],
    records: [],
    files: [],
    declarations: [],
    audit: { append: async () => undefined },
    policy: { canReadTaxAssessment: () => true, canManageTaxAssessment: () => true },
  });
  const linhas = () => prisma.taxObligationOccurrence.findMany({ where: { userId: pj }, orderBy: [{ obligation: 'asc' }, { period: 'asc' }] });
  const unidade = (unitId: string) => prisma.fiscalProfile.create({ data: { userId: pj, unitId, regimeTributario: 'PRESUMIDO', pisCofinsRegime: 'CUMULATIVO' } });

  beforeAll(() => pushTestSchema());
  beforeEach(async () => {
    await resetDb();
    jest.restoreAllMocks();
    pj = (await seedUser({ username: 'pj-rotina' })).id;
    await prisma.companyFiscalProfile.create({ data: { userId: pj, anoCalendario: 2026, regime: 'PRESUMIDO', createdById: pj, updatedById: pj } });
    await unidade('un-1');
    expected = [espera('TA', '2026-11')];
    semPrazo = [];
    chamada = 0;
    apagadas = [];
    lastConfirmedUnit.mockReset().mockResolvedValue(null);
    undoEstimates.mockReset().mockResolvedValue(undefined);
    preview.mockReset().mockImplementation(async () => ({ preview: previa('100', `hora-${++chamada}`), prerequisites: [] }));
  });
  afterAll(() => prisma.$disconnect());

  it('cria, calcula com a unidade única e o ator da plataforma, e a 2ª passada não grava nada', async () => {
    expect(await servico.process(HOJE)).toEqual({ companies: 1, failures: 0, materialized: 1, previews: 1, awaiting: 0, unchanged: 0, completed: 0, confirmed: 0, files: 0 });
    const [antes] = await linhas();
    expect(antes).toMatchObject({ state: 'PREVIEW_CALCULATED', unitId: 'un-1', version: 1, prerequisites: [] });
    expect(preview.mock.calls[0][0]).toMatchObject({ unitId: 'un-1', ownerUserId: pj });
    expect(preview.mock.calls[0][0].actorUserId).not.toBe(pj);
    expect(await servico.process(HOJE)).toEqual({ companies: 1, failures: 0, materialized: 0, previews: 0, awaiting: 0, unchanged: 1, completed: 0, confirmed: 0, files: 0 });
    expect(await linhas()).toEqual([antes]); // só a hora do cálculo mudou, e ela não conta
  });

  it('o valor mudou ⇒ grava a prévia nova sem mudar de estado', async () => {
    await servico.process(HOJE);
    preview.mockResolvedValue({ preview: previa('250'), prerequisites: [] });
    expect(await servico.process(HOJE)).toMatchObject({ previews: 1, unchanged: 0 });
    expect((await linhas())[0]).toMatchObject({ state: 'PREVIEW_CALCULATED', version: 2, preview: { taxes: { T: { payableCents: '250' } } } });
  });

  it('o período ainda corre ⇒ fica em EXPECTED e o serviço dono não é chamado; vale a partir do dia seguinte ao fim', async () => {
    expect((await servico.process('2026-11-30')).previews).toBe(0);
    expect(preview).not.toHaveBeenCalled();
    expect((await linhas())[0]).toMatchObject({ state: 'EXPECTED', version: 0 });
    expect((await servico.process('2026-12-01')).previews).toBe(1);
  });

  it('erro nomeado vira pré-requisito; resolvido, a passada seguinte calcula', async () => {
    preview.mockRejectedValueOnce(new FaltaAliquota('sem alíquota'));
    expect(await servico.process(HOJE)).toMatchObject({ failures: 0, awaiting: 1, previews: 0 });
    expect((await linhas())[0]).toMatchObject({ state: 'AWAITING_PREREQUISITE', preview: null, prerequisites: [{ code: 'LEGAL_PARAMETER_MISSING', detail: 'sem alíquota' }] });
    await servico.process(HOJE);
    expect((await linhas())[0]).toMatchObject({ state: 'PREVIEW_CALCULATED', prerequisites: [] });
  });

  it('erro sem nome: conta uma falha por PJ, avisa no log e não toca na ocorrência; os outros meses e a outra família seguem', async () => {
    const warn = jest.spyOn(logger, 'warn').mockImplementation(() => logger);
    expected = [espera('TA', '2026-10'), espera('TA', '2026-11'), espera('TB', '2026-11')];
    preview.mockImplementation(async (_s, o) => {
      if (o.period !== '2026-11' || o.obligation === 'TB') throw new Error('banco fora do ar');
      return { preview: previa('7'), prerequisites: [] };
    });
    expect(await servico.process(HOJE)).toMatchObject({ companies: 1, failures: 1, previews: 1 });
    expect((await linhas()).map((l) => [l.obligation, l.period, l.state, l.version])).toEqual([
      ['TA', '2026-10', 'EXPECTED', 0],
      ['TA', '2026-11', 'PREVIEW_CALCULATED', 1],
      ['TB', '2026-11', 'EXPECTED', 0],
    ]);
    expect(warn).toHaveBeenCalledTimes(2);
    expect(warn).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ family: 'A', period: '2026-10', ownerUserId: pj, error: expect.any(Error) }));
  });

  it('a falha de uma PJ não impede a próxima', async () => {
    jest.spyOn(logger, 'warn').mockImplementation(() => logger);
    const outra = (await seedUser({ username: 'pj-rotina-2' })).id;
    await prisma.companyFiscalProfile.create({ data: { userId: outra, anoCalendario: 2026, regime: 'PRESUMIDO', createdById: outra, updatedById: outra } });
    await prisma.fiscalProfile.create({ data: { userId: outra, unitId: 'un-2', regimeTributario: 'PRESUMIDO', pisCofinsRegime: 'CUMULATIVO' } });
    preview.mockImplementation(async (s) => {
      if (s.unitId === 'un-1') throw new Error('x');
      return { preview: previa('7'), prerequisites: [] };
    });
    expect(await servico.process(HOJE)).toMatchObject({ companies: 2, failures: 1, previews: 1 });
  });

  // L-20261223-152720-de6e: o perfil fiscal sobrevive à unidade apagada; ela conta como não escolhida.
  it('unidade apagada: a escolhida e a confirmada são puladas; sobra a única viva; sem nenhuma, UNIT_NOT_DEFINED', async () => {
    await unidade('un-2');
    await unidade('un-3');
    await prisma.companyFiscalProfile.updateMany({ where: { userId: pj }, data: { assessmentUnitId: 'un-2' } });
    lastConfirmedUnit.mockResolvedValue('un-3');
    apagadas = ['un-2', 'un-3'];
    await servico.process(HOJE);
    expect((await linhas())[0]).toMatchObject({ unitId: 'un-1', state: 'PREVIEW_CALCULATED' });
    apagadas = ['un-1', 'un-2', 'un-3'];
    await servico.process(HOJE);
    expect((await linhas())[0]).toMatchObject({ unitId: null, prerequisites: [{ code: 'UNIT_NOT_DEFINED' }] });
  });

  // L-20261223-210944-f80a: vencido o último prazo, o ano anterior só volta com fato novo de uma pessoa.
  it('ano vencido: lançamento de pessoa o reabre uma vez; o da rotina não; sem fato novo nada é escrito', async () => {
    await servico.process(HOJE);
    const antes = new Date(Date.now() - 3_600_000);
    await prisma.taxObligationOccurrence.updateMany({ where: { userId: pj }, data: { lastRunAt: antes } });
    await prisma.companyFiscalProfile.updateMany({ where: { userId: pj }, data: { updatedAt: new Date(antes.getTime() - 1000) } });
    const lancar = (createdById: string) => prisma.journalEntry.create({ data: { userId: pj, unitId: 'un-1', date: new Date('2026-11-15T00:00:00.000Z'), description: 'fato', createdById } });

    preview.mockClear();
    await lancar(ATOR_PLATAFORMA);
    let linhasAntes = await linhas();
    await servico.process('2027-02-01');
    expect(preview).not.toHaveBeenCalled();
    expect(await linhas()).toEqual(linhasAntes);

    await lancar(pj);
    expect(await servico.process('2027-02-01')).toMatchObject({ failures: 0 });
    expect(preview).toHaveBeenCalledTimes(1);
    expect((await linhas())[0].lastRunAt!.getTime()).toBeGreaterThan(antes.getTime());

    preview.mockClear();
    linhasAntes = await linhas();
    await servico.process('2027-02-01');
    expect(preview).not.toHaveBeenCalled();
    expect(await linhas()).toEqual(linhasAntes);
  });

  it.each<[string, (scope: AccountingScope, id: string) => Promise<unknown>]>([
    ['entrada informada', (scope, id) => servico.setInput(scope, id, { deducao: '1' })],
    ['marcação desfeita', async (scope, id) => {
      await servico.mark(scope, id, { unitId: scope.unitId, state: 'COMPLETED', kind: 'PAID' });
      return servico.unmark(scope, id);
    }],
  ])('ano vencido: %s pela pessoa o reabre uma vez, sem outro fato', async (_caso, mexer) => {
    expected = [espera('TA', '2026-11'), espera('TB', '2026-11')];
    // A resposta da rota confere o formato da prévia.
    preview.mockImplementation(async () => ({ preview: { ...previa('100', '2026-12-10T00:00:00.000Z'), parametersSha256: 'a'.repeat(64) }, prerequisites: [] }));
    await servico.process(HOJE);
    await prisma.companyFiscalProfile.updateMany({ where: { userId: pj }, data: { updatedAt: new Date(Date.now() - 3_600_000) } });
    preview.mockClear();
    await servico.process('2027-02-01');
    expect(preview).not.toHaveBeenCalled();

    await mexer(resolveAccountingScopeInternal({ userId: pj }, 'un-1'), (await linhas())[0].id);
    expect(await servico.process('2027-02-01')).toMatchObject({ failures: 0 });
    expect(preview).toHaveBeenCalledTimes(2);
    expect((await linhas()).every((l) => l.lastRunAt !== null && l.state === 'PREVIEW_CALCULATED')).toBe(true);

    preview.mockClear();
    await servico.process('2027-02-01');
    expect(preview).not.toHaveBeenCalled();
  });

  it('fato com data de dois anos atrás: o ano volta uma vez, dentro do prazo que o país dá; passado o prazo, não', async () => {
    await servico.process(HOJE);
    await prisma.companyFiscalProfile.updateMany({ where: { userId: pj }, data: { updatedAt: new Date(Date.now() - 3_600_000) } });
    const lancar = () => prisma.journalEntry.create({ data: { userId: pj, unitId: 'un-1', date: new Date('2026-11-15T00:00:00.000Z'), description: 'fato', createdById: pj } });
    const calculos = async (dia: string) => {
      preview.mockClear();
      expect(await servico.process(dia)).toMatchObject({ failures: 0 });
      return preview.mock.calls.length;
    };
    expect(await calculos('2028-03-01')).toBe(0);
    await lancar();
    expect([await calculos('2028-03-01'), await calculos('2028-03-01')]).toEqual([1, 0]);
    await lancar();
    expect(await calculos('2029-03-01')).toBe(0);
  });

  it('unidade: duas sem apuração confirmada ⇒ UNIT_NOT_DEFINED; com uma confirmada, é ela, procurada no ano e no anterior', async () => {
    await unidade('un-2');
    await servico.process(HOJE);
    expect(preview).not.toHaveBeenCalled();
    expect((await linhas())[0]).toMatchObject({ state: 'AWAITING_PREREQUISITE', unitId: null, prerequisites: [{ code: 'UNIT_NOT_DEFINED' }] });
    lastConfirmedUnit.mockImplementation(async (_o, ano) => (ano === 2025 ? 'un-2' : null));
    await servico.process(HOJE);
    expect((await linhas())[0]).toMatchObject({ state: 'PREVIEW_CALCULATED', unitId: 'un-2' });
  });

  it('venda fora da contabilidade desde o início da competência ⇒ PENDING_SALES, com a prévia guardada; a antiga e a resolvida não contam', async () => {
    const pendente = (sourceId: string, dia: string, resolvedAt: Date | null = null) =>
      prisma.reconcilePendingItem.create({ data: { userId: pj, unitId: 'un-1', sourceType: 'sale', sourceId, reasonCode: 'X', reasonDetail: 'x', firstSeenAt: new Date(`${dia}T12:00:00Z`), resolvedAt } });
    await pendente('velha', '2026-10-31');
    await pendente('resolvida', '2026-11-10', new Date());
    await servico.process(HOJE);
    expect((await linhas())[0]).toMatchObject({ state: 'PREVIEW_CALCULATED', prerequisites: [] });
    await pendente('nova', '2026-11-10');
    await servico.process(HOJE);
    expect((await linhas())[0]).toMatchObject({ state: 'AWAITING_PREREQUISITE', preview: { taxes: { T: { payableCents: '100' } } }, prerequisites: [{ code: 'PENDING_SALES', detail: expect.stringMatching(/^1 /) }] });
  });

  it('passo humano ⇒ AWAITING_HUMAN com o aviso; dali só os dados mudam, nunca o estado', async () => {
    preview.mockResolvedValue({ preview: previa('100'), prerequisites: [], humanStep: 'Transmita.' });
    await servico.process(HOJE);
    expect((await linhas())[0]).toMatchObject({ state: 'AWAITING_HUMAN', notice: 'Transmita.' });
    expect(await servico.process(HOJE)).toMatchObject({ materialized: 0, unchanged: 1 });
    preview.mockRejectedValue(new FaltaAliquota('saiu do ar'));
    await servico.process(HOJE);
    expect((await linhas())[0]).toMatchObject({ state: 'AWAITING_HUMAN', notice: 'Transmita.', prerequisites: [{ code: 'LEGAL_PARAMETER_MISSING' }] });
  });

  it('perfil do ano apagado ⇒ o que já existia espera por NO_PROFILE_FOR_YEAR; nada some', async () => {
    await servico.process(HOJE);
    expected = null;
    await prisma.companyFiscalProfile.deleteMany({ where: { userId: pj } });
    expect(await servico.process(HOJE)).toMatchObject({ companies: 1, awaiting: 1, materialized: 0 });
    expect((await linhas())[0]).toMatchObject({ state: 'AWAITING_PREREQUISITE', deletedAt: null, prerequisites: [{ code: 'NO_PROFILE_FOR_YEAR' }] });
  });

  it('calendário: prazo novo regrava sem perder a prévia; obrigação que sai é retirada e, se volta, revive a mesma linha', async () => {
    await servico.process(HOJE);
    const [{ id }] = await linhas();
    expected = [espera('TA', '2026-11', '2026-12-22')];
    expect(await servico.process(HOJE)).toMatchObject({ materialized: 1, unchanged: 1 });
    expect((await linhas())[0]).toMatchObject({ id, dueDate: '2026-12-22', state: 'PREVIEW_CALCULATED', previewSha256: expect.any(String) });
    expected = [espera('TB', '2026-12')];
    expect((await servico.process(HOJE)).materialized).toBe(2); // sai TA, entra TB
    expect((await linhas()).map((l) => [l.obligation, l.deletedAt !== null])).toEqual([['TA', true], ['TB', false]]);
    expected = [espera('TA', '2026-11'), espera('TB', '2026-12')];
    expect(await servico.process(HOJE)).toMatchObject({ materialized: 1, previews: 1 });
    expect((await linhas()).map((l) => [l.id === id, l.obligation, l.deletedAt])).toEqual([[true, 'TA', null], [false, 'TB', null]]);
  });

  it('o calendário responde sem perfil do ano ⇒ a linha nasce com o prazo e pede o perfil, no aviso ou no pré-requisito; nada é calculado', async () => {
    await prisma.companyFiscalProfile.updateMany({ where: { userId: pj }, data: { anoCalendario: 2025 } });
    const pendingQuestion = 'Cadastre o perfil.';
    expected = [espera('TA', '2026-11', '2026-12-21', { pendingQuestion }), espera('TA', '2026-12', '2027-01-20', { pendingQuestion })];
    expect(await servico.process(HOJE)).toMatchObject({ companies: 1, materialized: 2, previews: 0, awaiting: 1 });
    expect(preview).not.toHaveBeenCalled();
    expect(await linhas()).toMatchObject([
      { period: '2026-11', state: 'AWAITING_PREREQUISITE', dueDate: '2026-12-21', prerequisites: [{ code: 'NO_PROFILE_FOR_YEAR' }] },
      { period: '2026-12', state: 'EXPECTED', dueDate: '2027-01-20', notice: pendingQuestion },
    ]);
  });

  it('adoção no meio do ano: o que acabou antes do mês escolhido sai; o do mês fica; o já confirmado não some; limpar traz de volta', async () => {
    const desde = (complianceTrackingSince: string | null) => prisma.companyFiscalProfile.updateMany({ where: { userId: pj }, data: { complianceTrackingSince } });
    const vivas = async () => (await linhas()).filter((l) => l.deletedAt === null).map((l) => `${l.obligation} ${l.period}`);
    expected = [espera('TA', '2026-08'), espera('TA', '2026-09'), espera('TA', '2026-10'), espera('TB', '2026-09')];
    await servico.process(HOJE);
    await prisma.taxObligationOccurrence.updateMany({ where: { userId: pj, obligation: 'TB' }, data: { state: 'CONFIRMED', sourceType: 'tax_assessment', sourceId: 'a1' } });
    await desde('2026-10');
    undoEstimates.mockClear();
    await servico.process(HOJE);
    expect(await vivas()).toEqual(['TA 2026-10', 'TB 2026-09']);
    // Fora do calendário não é "a lei não pede mais": a estimada de agosto e a de setembro não se estornam.
    const devidos = undoEstimates.mock.calls.filter(([, ano]) => ano === 2026).map(([, , periodos]) => [...new Set(periodos)].sort());
    expect(devidos).toEqual([['2026-08', '2026-09', '2026-10'], ['2026-09']]);
    await desde(null);
    await servico.process(HOJE);
    expect(await vivas()).toEqual(['TA 2026-08', 'TA 2026-09', 'TA 2026-10', 'TB 2026-09']);
  });

  it('prazo legal com defeito: conta a falha e não retira nem estorna o que é da obrigação; as outras seguem; corrigido, tudo volta (L-20261224-115136-789f)', async () => {
    const warn = jest.spyOn(logger, 'warn').mockImplementation(() => logger);
    expected = [espera('TA', '2026-10'), espera('TB', '2026-10')];
    await servico.process(HOJE);
    expected = [espera('TA', '2026-10'), espera('TA', '2026-11'), espera('TB', '2026-10'), espera('TB', '2026-11')];
    semPrazo = ['TA'];
    undoEstimates.mockClear();
    expect(await servico.process(HOJE)).toMatchObject({ companies: 1, failures: 1, materialized: 1, previews: 1, unchanged: 2 });
    expect((await linhas()).map((l) => [l.obligation, l.period, l.state, l.deletedAt])).toEqual([
      ['TA', '2026-10', 'PREVIEW_CALCULATED', null],
      ['TB', '2026-10', 'PREVIEW_CALCULATED', null],
      ['TB', '2026-11', 'PREVIEW_CALCULATED', null],
    ]);
    expect(undoEstimates.mock.calls.filter(([, ano]) => ano === 2026).map(([, , periodos]) => [...new Set(periodos)].sort())).toEqual([['2026-10', '2026-11']]); // só a família da TB
    expect(warn.mock.calls.map(([, contexto]) => contexto)).toEqual([{ ownerUserId: pj, fiscalYear: 2026, obligation: 'TA', error: expect.any(Error) }]);
    semPrazo = [];
    expect(await servico.process(HOJE)).toMatchObject({ failures: 0, materialized: 1, previews: 1, unchanged: 3 });
  });

  it('ano anterior com um prazo com defeito: a linha que ainda vence mantém o ano à vista', async () => {
    jest.spyOn(logger, 'warn').mockImplementation(() => logger);
    expected = [espera('TA', '2026-12', '2027-07-30'), espera('TB', '2026-12', '2027-01-20')];
    await servico.process('2027-01-10');
    semPrazo = ['TA'];
    expect(await servico.process('2027-02-01')).toMatchObject({ failures: 1, unchanged: 2 });
    expect(await servico.process('2027-08-02')).toMatchObject({ failures: 1, unchanged: 0 }); // vencidas as duas, só o aviso
  });

  it('pré-requisito fora do catálogo ⇒ falha, e a ocorrência não muda (L-20261224-115135-7fc5)', async () => {
    const warn = jest.spyOn(logger, 'warn').mockImplementation(() => logger);
    preview.mockResolvedValue({ preview: previa('7'), prerequisites: [{ code: 'INVENTADO', detail: 'x' }] });
    expect(await servico.process(HOJE)).toMatchObject({ failures: 1, awaiting: 0, previews: 0 });
    expect((await linhas())[0]).toMatchObject({ state: 'EXPECTED', version: 0, prerequisites: null });
    expect(warn).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ error: expect.objectContaining({ message: expect.stringContaining("'INVENTADO'") }) }));
  });

  it('a confirmada e a concluída não são da rotina: nem recalcula, nem retira', async () => {
    await servico.process(HOJE);
    await prisma.taxObligationOccurrence.updateMany({ where: { userId: pj }, data: { state: 'CONFIRMED', sourceType: 'tax_assessment', sourceId: 'a1' } });
    const antes = await linhas();
    expected = [];
    preview.mockClear();
    expect(await servico.process(HOJE)).toMatchObject({ materialized: 0, previews: 0, unchanged: 0 });
    expect(preview).not.toHaveBeenCalled();
    expect(await linhas()).toEqual(antes);
  });

  it('sai e volta com uma irmã marcada pela pessoa: a que volta, ou a que nasce, recebe a entrada dela; sem irmã com entrada, recomeça sem nenhuma', async () => {
    const entradas = async () => (await linhas()).map((l) => [l.obligation, l.period, l.deletedAt !== null, l.informedInput]);
    const entrada = { retencoes: [{ valorCents: '1000' }] };
    const calendario = [espera('TA', '2026-10'), espera('TA2', '2026-10'), espera('TA', '2026-11'), espera('TA2', '2026-11'), espera('TB', '2026-11')];
    expected = calendario;
    await servico.process(HOJE);
    await prisma.taxObligationOccurrence.updateMany({ where: { userId: pj, obligation: { in: ['TA', 'TA2'] } }, data: { informedInput: entrada } });
    await prisma.taxObligationOccurrence.updateMany({ where: { userId: pj, obligation: 'TA', period: '2026-11' }, data: { state: 'COMPLETED', markedById: pj } });

    // A troca de regime tira tudo do calendário, menos a que a pessoa marcou.
    expected = [];
    expect((await servico.process(HOJE)).materialized).toBe(4);
    expect((await linhas()).filter((l) => l.deletedAt === null).map((l) => [l.obligation, l.period])).toEqual([['TA', '2026-11']]);

    expected = calendario;
    expect((await servico.process(HOJE)).materialized).toBe(4);
    const depois = [['TA', '2026-10', false, null], ['TA', '2026-11', false, entrada], ['TA2', '2026-10', false, null], ['TA2', '2026-11', false, entrada], ['TB', '2026-11', false, null]];
    expect(await entradas()).toEqual(depois);

    // A que nunca existiu segue a mesma regra.
    await prisma.taxObligationOccurrence.deleteMany({ where: { userId: pj, obligation: 'TA2' } });
    expect((await servico.process(HOJE)).materialized).toBe(2);
    expect(await entradas()).toEqual(depois);
  });

  it('o ano anterior deixa de ser visto depois do último prazo dele', async () => {
    expected = [espera('TA', '2026-12', '2027-01-20')];
    expect(await servico.process('2027-01-10')).toMatchObject({ companies: 1, materialized: 1, previews: 1 });
    expected = [espera('TA', '2026-12', '2027-01-22')];
    expect(await servico.process('2027-01-25')).toMatchObject({ companies: 1, materialized: 0, previews: 0, unchanged: 0 });
  });
});
