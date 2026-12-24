/**
 * BE-INCR-CICLO-FISCAL PR-2 (BRIEF itens 17 e 18; critérios 5, 6 e 12) — a rotina confirma, provisiona e confere depois, com
 * os serviços donos de verdade (pela factory) sobre SQLite real. Toda prova termina no razão: uma provisão viva por tributo e
 * competência, do valor da apuração.
 *
 * Contas de mão (Presumido, serviço de R$ 100.000,00): PIS 0,65% = 650,00; Cofins 3% = 3.000,00 no mês. No trimestre, IRPJ 15%
 * de 32% = 4.800,00; CSLL 9% de 32% = 2.880,00. Dia de corte = 5º dia útil: 07/12/2026 para novembro, 08/01/2027 para dezembro
 * (o dia 1º é feriado).
 */
import type { Prisma } from 'generated/prisma';
import prisma from '@/lib/prisma';
import { getFactory } from '@/lib/factory';
import { resolveAccountingScopeInternal } from '@/features/platform/public/resolveAccountingScopeInternal';
import { TaxObligationOccurrenceRepository } from '@/features/accounting/repositories/TaxObligationOccurrenceRepository';
import { PisCofinsAssessmentService } from '@/features/accounting/services/PisCofinsAssessmentService';
import { ATOR_PLATAFORMA, AVISO_VALOR_MUDOU_APOS_ENTREGA } from '@/features/accounting/services/TaxAssessmentRecalcService';
import { AVISO_VALOR_MUDOU_APOS_MARCACAO } from '@/features/accounting/paises/br/adapters/obrigacoes/comum';
import { PisCofinsConfirmSchema } from '@/features/accounting/dtos/PisCofinsDto';
import { TaxAssessmentConfirmSchema } from '@/features/accounting/dtos/TaxAssessmentDto';
import { UpsertCompanyFiscalProfileSchema } from '@/features/accounting/dtos/CompanyFiscalProfileDto';
import { pushTestSchema, seedUnit } from '@test/helpers';

const CONTAS: Record<string, [code: string, nature: string]> = {
  caixa: ['1.1.1', 'Asset'], servico: ['3.1', 'Revenue'],
  irpjD: ['4.9.1', 'Expense'], csllD: ['4.9.2', 'Expense'], pisD: ['4.9.3', 'Expense'], cofinsD: ['4.9.4', 'Expense'],
  irpjR: ['2.1.9.1', 'Liability'], csllR: ['2.1.9.2', 'Liability'], pisR: ['2.1.9.3', 'Liability'], cofinsR: ['2.1.9.4', 'Liability'],
  irpjN: ['1.2.9.1', 'Asset'], csllN: ['1.2.9.2', 'Asset'], ibsR: ['2.1.8.1', 'Liability'], cbsR: ['2.1.8.2', 'Liability'],
  recuperar: ['1.1.5', 'Asset'], retido: ['1.1.6', 'Asset'], conciliar: ['2.1.6', 'Liability'],
};
const NOV = '2026-11';
const ANTERIOR = 'Este período é anterior à confirmação automática: confira a prévia e confirme você, ou marque como pago se foi apurado fora do sistema.';
type Pj = { id: string; unitId: string; scope: ReturnType<typeof resolveAccountingScopeInternal> };

const naData = (iso: string) =>
  jest.useFakeTimers({ now: new Date(iso), doNotFake: ['nextTick', 'setImmediate', 'clearImmediate', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'queueMicrotask', 'performance', 'hrtime'] });
/** A rotina no dia `hoje`, com o relógio nele. */
const passar = (hoje: string) => {
  naData(`${hoje}T15:00:00.000Z`);
  return getFactory().getComplianceCycleService().process(hoje);
};

let seq = 0;
async function novaPj(familias: Record<string, string> = {}, { regime = 'PRESUMIDO', ano = 2026, ...perfil }: Partial<Prisma.CompanyFiscalProfileUncheckedCreateInput> & { ano?: number } = {}): Promise<Pj> {
  const nome = `ciclo-conf-${(seq += 1)}`;
  const { id } = await prisma.user.create({ data: { name: nome, username: nome, email: `${nome}@test.local`, password: 'x', role: 'USER' } });
  const unitId = `u-${nome}`;
  await seedUnit({ userId: id, id: unitId });
  const c: Record<string, string> = {};
  for (const [chave, [code, nature]] of Object.entries(CONTAS)) c[chave] = (await prisma.account.create({ data: { userId: id, unitId, code, name: chave, nature, acceptsEntries: true } })).id;
  for (const year of [2026, 2027]) for (let month = 1; month <= 12; month++) await prisma.accountingPeriod.create({ data: { userId: id, unitId, year, month, status: 'OPEN', openedAt: new Date() } });
  await prisma.companyFiscalProfile.create({
    data: { userId: id, anoCalendario: ano, regime, ...(regime === 'REAL' ? { lucroRealObrigatorio: false } : {}), ecfIndAliqCsll: '1', ecfIndRecReceita: '2', complianceAutoConfirmFamilies: Object.keys(familias), complianceAutoConfirmSince: familias, ...perfil },
  });
  await prisma.fiscalProfile.create({
    data: {
      userId: id, unitId, regimeTributario: regime, pisCofinsRegime: regime === 'REAL' ? 'NAO_CUMULATIVO' : 'CUMULATIVO',
      irpjDespesaAccountId: c.irpjD, csllDespesaAccountId: c.csllD, pisDespesaAccountId: c.pisD, cofinsDespesaAccountId: c.cofinsD,
      irpjRecolherAccountId: c.irpjR, csllRecolherAccountId: c.csllR, pisRecolherAccountId: c.pisR, cofinsRecolherAccountId: c.cofinsR,
      irpjSaldoNegativoAccountId: c.irpjN, csllSaldoNegativoAccountId: c.csllN, ibsRecolherAccountId: c.ibsR, cbsRecolherAccountId: c.cbsR,
      pisCofinsRecuperavelAccountId: c.recuperar, pisCofinsRetidoCompensarAccountId: c.retido, pisCofinsRetencaoConciliarAccountId: c.conciliar,
    },
  });
  return { id, unitId, scope: resolveAccountingScopeInternal({ userId: id }, unitId) };
}

const receita = ({ unitId, scope }: Pj, date: string, cents = 100_000_00) =>
  getFactory().getPostingService().postEntry(scope, {
    unitId, date, sourceType: 'manual', description: 'Serviço',
    lines: [{ accountCode: '1.1.1', debitCents: cents, creditCents: 0 }, { accountCode: '3.1', debitCents: 0, creditCents: cents }],
  });
const oc = (pj: Pj, obligation: string, period = NOV) => prisma.taxObligationOccurrence.findFirstOrThrow({ where: { userId: pj.id, obligation, period } });
const apuracoes = (pj: Pj, status?: string) => prisma.taxAssessment.findMany({ where: { userId: pj.id, ...(status ? { status } : {}) }, orderBy: [{ anoCalendario: 'asc' }, { periodo: 'asc' }, { tributo: 'desc' }, { confirmedAt: 'asc' }] });
/** "M11 PIS 65000", só as vivas. */
const vivas = async (pj: Pj) => (await apuracoes(pj, 'CONFIRMED')).map((r) => `${r.periodo} ${r.tributo} ${r.aPagarCents}`);
const periodo = (pj: Pj, month: number, status: 'OPEN' | 'SOFT_CLOSED') => prisma.accountingPeriod.updateMany({ where: { userId: pj.id, year: 2026, month }, data: { status } });

/** O razão das provisões: cada apuração viva com valor tem um lançamento vivo dela, do valor dela, e nenhum outro sobra. */
async function razaoConfere(pj: Pj): Promise<void> {
  const linhas = (await apuracoes(pj, 'CONFIRMED')).filter((r) => r.aPagarCents !== 0n);
  const lancadas = await prisma.journalEntry.findMany({ where: { userId: pj.id, sourceType: 'tax.assessment.provision', status: 'Posted', reverses: null }, include: { postings: { include: { account: true } } } });
  const aRecolher = (e: (typeof lancadas)[number]) => e.postings.filter((p) => p.account.code.startsWith('2.1.9.')).reduce((s, p) => s + BigInt(p.creditCents) - BigInt(p.debitCents), 0n);
  const valor = Object.fromEntries(lancadas.map((e) => [e.id, aRecolher(e)]));
  expect(valor).toEqual(Object.fromEntries(linhas.map((r) => [r.provisaoEntryId, r.aPagarCents])));
}
/** Tudo o que a rotina poderia escrever, linha inteira. */
const foto = async (pj: Pj) => ({
  ocorrencias: await prisma.taxObligationOccurrence.findMany({ where: { userId: pj.id }, orderBy: { id: 'asc' } }),
  apuracoes: await prisma.taxAssessment.findMany({ where: { userId: pj.id }, orderBy: { id: 'asc' } }),
  consumo: await prisma.consumptionTaxAssessment.findMany({ where: { userId: pj.id }, orderBy: { id: 'asc' } }),
  lancamentos: await prisma.journalEntry.findMany({ where: { userId: pj.id }, include: { postings: true }, orderBy: { id: 'asc' } }),
  auditoria: await prisma.auditEvent.count({ where: { scopeUserId: pj.id } }),
});
const pisCofins = (pj: Pj, p = 'M11', pis = '65000', cofins = '300000', extra: object = {}) =>
  getFactory().getPisCofinsAssessmentService().confirm(pj.scope, PisCofinsConfirmSchema.parse({ unitId: pj.unitId, anoCalendario: 2026, periodo: p, expectedAPagarCents: { PIS: pis, COFINS: cofins }, ...extra }));

const irpjCsll = (pj: Pj, p: string, irpj: string, csll: string) =>
  getFactory().getTaxAssessmentService().confirm(pj.scope, TaxAssessmentConfirmSchema.parse({ unitId: pj.unitId, anoCalendario: 2026, periodo: p, expectedAPagarCents: { IRPJ: irpj, CSLL: csll } }));
const informar = async (pj: Pj, obligation: string, period: string, entrada: object) => getFactory().getComplianceCycleService().setInput(pj.scope, (await oc(pj, obligation, period)).id, entrada);
/** A política do perfil, pelo serviço dele, no dia `hoje`. */
const ligar = async (pj: Pj, hoje: string, familias: string[], ano = 2026) => {
  naData(`${hoje}T15:00:00.000Z`);
  await getFactory().getCompanyFiscalProfileService().upsert(pj.scope, ano, UpsertCompanyFiscalProfileSchema.parse({ unitId: pj.unitId, regime: 'PRESUMIDO', ecf: { indAliqCsll: '1', indRecReceita: '2' }, complianceAutoConfirmFamilies: familias }));
};
let nfs = 0;
/** NFS-e autorizada de fevereiro/2027; `ibs` nulo = sem o grupo IBS/CBS. */
const documento = (pj: Pj, ibs: bigint | null) =>
  prisma.fiscalDocument.create({
    data: {
      userId: pj.id, unitId: pj.unitId, kind: 'NFSE', status: 'AUTHORIZED', saleId: `cc-${(nfs += 1)}`, saleKey: `cc-${nfs}`, anchorEntryId: `e-${nfs}`,
      ambiente: 'producao', partner: 'manual', serie: 1, dCompet: '2027-02-10', vServCents: 1_000_00n, vIbsCents: ibs, vCbsCents: ibs === null ? null : 0n,
    },
  });

describe('CICLO-FISCAL PR-2 — a rotina confirma (item 17) e confere depois (item 18)', () => {
  beforeAll(() => pushTestSchema(), 120_000);
  afterEach(async () => {
    jest.useRealTimers();
    jest.restoreAllMocks();
    // A rotina varre toda PJ com perfil ou ocorrência aberta: a do teste anterior sai da frente.
    await prisma.taxObligationOccurrence.deleteMany();
    await prisma.companyFiscalProfile.deleteMany();
  });
  afterAll(() => prisma.$disconnect());

  describe('item 17', () => {
    // L-20261223-135002-872e: recusa do serviço dono que é "falta algo do usuário" vira pré-requisito, e não falha muda.
    it('recusa por falta de dado da pessoa aparece na ocorrência, e a passada não conta falha', async () => {
      const semAliquota = await novaPj({}, { ecfIndAliqCsll: null });
      const caixa = await novaPj({}, { ecfIndRecReceita: '1' });
      const divergente = await novaPj();
      const duasUnidades = await novaPj();
      for (const pj of [semAliquota, caixa, divergente, duasUnidades]) await receita(pj, '2026-11-10');
      await prisma.fiscalProfile.updateMany({ where: { userId: divergente.id }, data: { pisCofinsRegime: 'NAO_CUMULATIVO' } });
      const outra = `${duasUnidades.unitId}-b`;
      await seedUnit({ userId: duasUnidades.id, id: outra });
      for (const [code, nature] of [['1.1.1', 'Asset'], ['3.1', 'Revenue']]) await prisma.account.create({ data: { userId: duasUnidades.id, unitId: outra, code, name: code, nature, acceptsEntries: true } });
      await prisma.accountingPeriod.create({ data: { userId: duasUnidades.id, unitId: outra, year: 2026, month: 11, status: 'OPEN', openedAt: new Date() } });
      await receita({ ...duasUnidades, unitId: outra, scope: resolveAccountingScopeInternal({ userId: duasUnidades.id }, outra) }, '2026-11-11');

      expect(await passar('2026-12-07')).toMatchObject({ failures: 0 });
      const codigos = async (pj: Pj, obligation: string, period = NOV) => ((await oc(pj, obligation, period)).prerequisites as Array<{ code: string }> | null)?.map((p) => p.code);
      expect(await codigos(semAliquota, 'DARF_IRPJ', '2026-T03')).toEqual(['PERFIL_EMPRESA_INCOMPLETO']);
      expect(await codigos(caixa, 'PIS')).toEqual(['REGIME_DE_CAIXA']);
      expect(await codigos(divergente, 'PIS')).toEqual(['PERFIL_UNIDADE_INCOMPLETO']);
      expect(await codigos(duasUnidades, 'PIS')).toEqual(['MOVIMENTO_EM_OUTRA_UNIDADE']);
    }, 300_000);

    it('um dia útil antes do corte só avisa; no dia confirma os dois tributos, provisiona e aponta cada ocorrência para a linha dela; a 2ª passada não escreve nada', async () => {
      const pj = await novaPj({ PIS_COFINS: '2026-11-20' });
      await receita(pj, '2026-11-10');
      await passar('2026-12-04');
      expect(await oc(pj, 'PIS')).toMatchObject({ state: 'PREVIEW_CALCULATED', sourceId: null, notice: 'A rotina confirma a partir de 07/12/2026, o dia de corte da empresa.' });
      expect(await apuracoes(pj)).toEqual([]);

      expect(await passar('2026-12-07')).toMatchObject({ failures: 0, confirmed: 1 });
      expect(await vivas(pj)).toEqual(['M11 PIS 65000', 'M11 COFINS 300000']);
      const [pis, cofins] = await apuracoes(pj);
      expect([pis.confirmedById, cofins.confirmedById]).toEqual([ATOR_PLATAFORMA, ATOR_PLATAFORMA]);
      const esperada = (id: string) => ({ state: 'CONFIRMED', sourceType: 'tax_assessment', sourceId: id, unitId: pj.unitId, notice: null, prerequisites: [] });
      expect(await oc(pj, 'PIS')).toMatchObject({ ...esperada(pis.id), preview: { taxes: { PIS: { payableCents: '65000' } } } });
      expect(await oc(pj, 'COFINS')).toMatchObject({ ...esperada(cofins.id), preview: { taxes: { COFINS: { payableCents: '300000' } } } });
      await razaoConfere(pj);

      const antes = await foto(pj);
      expect(await passar('2026-12-07')).toMatchObject({ failures: 0, confirmed: 0, previews: 0, materialized: 0 });
      await passar('2026-12-08');
      expect(await foto(pj)).toEqual(antes);
    }, 240_000);

    it('fora da política, ou na lista sem a data em que foi ligada: só a prévia, e nenhum aviso', async () => {
      const [fora, semData] = [await novaPj(), await novaPj({}, { complianceAutoConfirmFamilies: ['PIS_COFINS'] })];
      for (const pj of [fora, semData]) await receita(pj, '2026-11-10');
      await passar('2026-12-10');
      for (const pj of [fora, semData]) {
        expect(await apuracoes(pj)).toEqual([]);
        expect(await oc(pj, 'PIS')).toMatchObject({ state: 'PREVIEW_CALCULATED', notice: null, preview: { taxes: { PIS: { payableCents: '65000' } } } });
      }
    }, 240_000);

    it('ligada em 20/11 com receita em janeiro, maio e outubro: esses são da pessoa, e novembro diz qual espera até ela resolver cada um; mês sem movimento não segura', async () => {
      const pj = await novaPj({ PIS_COFINS: '2026-11-20' });
      const marcar = async (period: string, obrigacoes: string[], como: object) => {
        for (const o of obrigacoes) await getFactory().getComplianceCycleService().mark(pj.scope, (await oc(pj, o, period)).id, { unitId: pj.unitId, ...como } as never);
      };
      const novembroEspera = async (period: string) => {
        expect(await passar('2026-12-07')).toMatchObject({ failures: 0, confirmed: 0 });
        expect(await oc(pj, 'PIS')).toMatchObject({ state: 'PREVIEW_CALCULATED', notice: `Espera você resolver o período ${period}: confirme a apuração dele, ou marque como paga ou dispensada.` });
      };
      for (const mes of ['01', '05', '10', '11']) await receita(pj, `2026-${mes}-10`);
      await novembroEspera('2026-01');
      expect(await apuracoes(pj)).toEqual([]);
      for (const p of ['2026-01', '2026-10']) {
        expect(await oc(pj, 'PIS', p)).toMatchObject({ state: 'PREVIEW_CALCULATED', notice: ANTERIOR, preview: { taxes: { PIS: { payableCents: '65000' } } } });
      }
      const antes = await foto(pj);
      await passar('2026-12-07');
      expect(await foto(pj)).toEqual(antes);

      await marcar('2026-01', ['PIS'], { state: 'COMPLETED', kind: 'PAID' });
      await novembroEspera('2026-01'); // a Cofins de janeiro ainda está em aberto
      await marcar('2026-01', ['COFINS'], { state: 'COMPLETED', kind: 'PAID' });
      await novembroEspera('2026-05');
      await marcar('2026-05', ['PIS', 'COFINS'], { state: 'WAIVED', kind: 'WAIVED', reason: 'apurado fora' });
      await novembroEspera('2026-10');
      await pisCofins(pj, 'M10');
      expect(await passar('2026-12-07')).toMatchObject({ failures: 0, confirmed: 1 });
      expect(await vivas(pj)).toEqual(['M10 PIS 65000', 'M10 COFINS 300000', 'M11 PIS 65000', 'M11 COFINS 300000']);
      await razaoConfere(pj);
    }, 240_000);

    it('IBS e CBS, cada um na sua cadeia: o mês antigo com IBS segura o IBS do mês seguinte, e não a CBS, que não teve movimento', async () => {
      const pj = await novaPj({ IBS_CBS: '2027-03-10' }, { ano: 2027 });
      await documento(pj, 10_00n); // fevereiro, com corte em 05/03
      expect(await passar('2027-04-07')).toMatchObject({ failures: 0 });
      expect((await oc(pj, 'IBS', '2027-03')).notice).toMatch(/^Espera você resolver o período 2027-02: /);
      expect((await oc(pj, 'CBS', '2027-03')).notice ?? '').not.toMatch(/Espera você resolver/);
    }, 240_000);

    it('desligar e religar conta do dia em que religou: novembro volta a ser da pessoa, e segura dezembro até ela resolver', async () => {
      const pj = await novaPj();
      for (const mes of ['11', '12']) await receita(pj, `2026-${mes}-10`);
      await ligar(pj, '2026-11-20', ['PIS_COFINS']);
      await ligar(pj, '2026-12-01', []);
      await ligar(pj, '2026-12-07', ['PIS_COFINS']); // o corte de novembro é este mesmo dia: não cai depois
      await passar('2026-12-10');
      await passar('2027-01-07');
      await passar('2027-01-08');
      expect(await apuracoes(pj)).toEqual([]);
      expect((await oc(pj, 'PIS', '2026-12')).notice).toMatch(/^Espera você resolver o período 2026-11: /);
      await pisCofins(pj);
      await passar('2027-01-08');
      expect(await vivas(pj)).toEqual(['M11 PIS 65000', 'M11 COFINS 300000', 'M12 PIS 65000', 'M12 COFINS 300000']);
      await razaoConfere(pj);
    }, 240_000);

    it('virada do ano com a família já ligada: o 4º trimestre espera os anteriores, que são da pessoa; quando ela confirma, a rotina segue, e o 1º de 2027 sai pelo perfil que herdou', async () => {
      const pj = await novaPj();
      for (const dia of ['2026-02-10', '2026-08-10', '2026-11-10', '2027-02-10']) await receita(pj, dia);
      await ligar(pj, '2026-11-20', ['IRPJ_CSLL']);
      await ligar(pj, '2027-01-04', ['IRPJ_CSLL'], 2027);
      await passar('2027-01-08');
      expect(await apuracoes(pj)).toEqual([]);
      expect(await oc(pj, 'DARF_IRPJ', '2026-T04')).toMatchObject({ state: 'PREVIEW_CALCULATED', notice: expect.stringMatching(/^Espera você resolver o período 2026-T01: /) });

      for (const t of ['T01', 'T02', 'T03']) await irpjCsll(pj, t, t === 'T02' ? '0' : '480000', t === 'T02' ? '0' : '288000');
      expect(await passar('2027-01-11')).toMatchObject({ failures: 0, confirmed: 1 });
      expect((await vivas(pj)).slice(-2)).toEqual(['T04 IRPJ 480000', 'T04 CSLL 288000']);
      await passar('2027-04-06');
      expect(await prisma.taxAssessment.count({ where: { userId: pj.id, anoCalendario: 2027 } })).toBe(0);
      await passar('2027-04-07');
      expect((await vivas(pj)).slice(-2)).toEqual(['T01 IRPJ 480000', 'T01 CSLL 288000']);
      expect((await apuracoes(pj)).filter((r) => r.confirmedById === ATOR_PLATAFORMA).map((r) => `${r.anoCalendario} ${r.periodo}`)).toEqual(['2026 T04', '2026 T04', '2027 T01', '2027 T01']);
      await razaoConfere(pj);
    }, 240_000);

    it('o crédito passa de um ano para o outro: o mês em aberto dois anos antes também segura o novo, na rotina e no reprocessamento', async () => {
      const pj = await novaPj({}, { ano: 2027 });
      await documento(pj, 10_00n); // fevereiro/2027
      await passar('2027-04-07');
      await ligar(pj, '2029-01-04', ['IBS_CBS'], 2029);
      await passar('2029-03-10');
      const { id, notice } = await oc(pj, 'IBS', '2029-01');
      expect(notice).toMatch(/^Espera você resolver o período 2027-02: /);
      await getFactory().getComplianceCycleService().processOne(pj.scope, id);
      expect((await oc(pj, 'IBS', '2029-01')).notice).toBe(notice);
    }, 240_000);

    it('dois trimestres devidos na mesma passada: o 2º sai logo depois do 1º; no trimestre sem movimento, zero e nenhum lançamento', async () => {
      const pj = await novaPj({ IRPJ_CSLL: '2026-03-01' });
      await receita(pj, '2026-02-10');
      expect(await passar('2026-07-10')).toMatchObject({ failures: 0, confirmed: 2 });
      expect(await vivas(pj)).toEqual(['T01 IRPJ 480000', 'T01 CSLL 288000', 'T02 IRPJ 0', 'T02 CSLL 0']);
      await razaoConfere(pj);
      const antes = await foto(pj);
      expect(await passar('2026-07-13')).toMatchObject({ failures: 0, confirmed: 0 });
      expect(await foto(pj)).toEqual(antes);
    }, 240_000);

    it('Lucro Real por estimativa: sem o modo do mês não confirma; informado, saem novembro, dezembro e o ajuste anual, na ordem', async () => {
      const pj = await novaPj({ IRPJ_CSLL: '2026-11-20' }, { regime: 'REAL', formaApuracaoIrpjCsll: 'ANUAL', inicioAtividadeEm: '2026-11-01' });
      for (const dia of ['2026-11-10', '2026-12-10']) await receita(pj, dia);
      await passar('2027-01-08');
      expect(await apuracoes(pj)).toEqual([]);
      expect(await oc(pj, 'DARF_IRPJ', '2026-A11')).toMatchObject({ state: 'PREVIEW_CALCULATED', notice: expect.stringMatching(/^A rotina não confirma com este aviso: Estimativa calculada sobre a receita bruta/) });

      await informar(pj, 'DARF_IRPJ', '2026-A11', { modoMensal: 'RECEITA_BRUTA' });
      expect(await passar('2027-01-08')).toMatchObject({ failures: 0, confirmed: 1 });
      await informar(pj, 'DARF_CSLL', '2026-A12', { modoMensal: 'RECEITA_BRUTA' });
      expect(await passar('2027-01-08')).toMatchObject({ failures: 0, confirmed: 1 });
      expect(await oc(pj, 'DARF_IRPJ', '2026-A00')).toMatchObject({ state: 'AWAITING_PREREQUISITE', prerequisites: [{ code: 'LALUR_PARTE_B' }] });
      await getFactory().getLalurService().closeParteB(pj.scope, { unitId: pj.unitId, year: 2026, quarter: 'A00' });
      expect(await passar('2027-01-08')).toMatchObject({ failures: 0, confirmed: 1 });
      // Estimativa: IRPJ 15% de 32.000 + 10% de 12.000 = 6.000,00; CSLL 2.880,00. Ano: lucro 200.000 ⇒ IRPJ 30.000 + 10% de 160.000 = 46.000 − 12.000; CSLL 18.000 − 5.760.
      expect(await vivas(pj)).toEqual(['A00 IRPJ 3400000', 'A00 CSLL 1224000', 'A11 IRPJ 600000', 'A11 CSLL 288000', 'A12 IRPJ 600000', 'A12 CSLL 288000']);
      expect((await apuracoes(pj)).filter((r) => r.periodo === 'A11').map((r) => r.entradaInformada)).toEqual(Array(2).fill(expect.objectContaining({ modoMensal: 'RECEITA_BRUTA' })));
    }, 240_000);

    it('cada aviso que trava: retenção não informada, saldo credor do 1º mês, documento de IBS/CBS sem os valores; e a pessoa destrava informando', async () => {
      const retida = await novaPj({ PIS_COFINS: '2026-11-20' });
      await receita(retida, '2026-11-10');
      await prisma.taxWithholding.create({
        data: {
          userId: retida.id, unitId: retida.unitId, direction: 'SUFFERED', tributo: 'PIS', event: 'SETTLEMENT', titleType: 'RECEIVABLE', titleId: 't', counterpartyId: 'c',
          dataFatoGerador: '2026-11-10', competencia: NOV, brutoCents: 0, baseCents: 0, amountCents: 150_00, parametrosIds: '[]', parametrosSha256: 'x', status: 'ACTIVE',
        },
      });
      const real = await novaPj({ PIS_COFINS: '2026-11-20' }, { regime: 'REAL' });
      await receita(real, '2026-11-10');
      await passar('2026-12-07');
      expect(await apuracoes(retida)).toEqual([]);
      expect(await apuracoes(real)).toEqual([]);
      // A irmã, sem aviso, também não sai: a confirmação é uma só.
      for (const o of ['PIS', 'COFINS']) expect(await oc(retida, o)).toMatchObject({ state: 'PREVIEW_CALCULATED', notice: expect.stringContaining('R$ 150,00 de PIS retidos') });
      expect((await oc(real, 'PIS')).notice).toBe('A rotina não confirma com este aviso: Informe o saldo credor do mês anterior (zero, se não havia): é o primeiro mês apurado no sistema.');

      await informar(retida, 'COFINS', NOV, { retencoes: [{ tributo: 'PIS', valorCents: '15000' }] });
      await informar(real, 'PIS', NOV, { saldoCredorAnterior: { PIS: '0', COFINS: '0' } });
      expect(await passar('2026-12-07')).toMatchObject({ failures: 0, confirmed: 2 });
      expect(await vivas(retida)).toEqual(['M11 PIS 50000', 'M11 COFINS 300000']);
      expect(await vivas(real)).toEqual(['M11 PIS 165000', 'M11 COFINS 760000']); // 1,65% e 7,6%
      await razaoConfere(retida);
      await razaoConfere(real);

      const consumo = await novaPj({ IBS_CBS: '2027-01-04' }, { ano: 2027 });
      await documento(consumo, null);
      await passar('2027-03-05');
      expect(await prisma.consumptionTaxAssessment.count({ where: { userId: consumo.id, mes: 2 } })).toBe(0);
      expect((await oc(consumo, 'IBS', '2027-02')).notice).toMatch(/^A rotina não confirma com este aviso: /);
    }, 240_000);

    it('venda ainda fora da contabilidade trava; resolvida, confirma na passada seguinte', async () => {
      const pj = await novaPj({ PIS_COFINS: '2026-11-20' });
      await receita(pj, '2026-11-10');
      const venda = await prisma.reconcilePendingItem.create({ data: { userId: pj.id, unitId: pj.unitId, sourceType: 'sale.finalized', sourceId: 'v1', reasonCode: 'FAILED', reasonDetail: 'x', firstSeenAt: new Date('2026-11-15T12:00:00.000Z') } });
      await passar('2026-12-07');
      expect(await apuracoes(pj)).toEqual([]);
      expect(await oc(pj, 'PIS')).toMatchObject({ state: 'AWAITING_PREREQUISITE', prerequisites: [{ code: 'PENDING_SALES' }], notice: null });
      await prisma.reconcilePendingItem.update({ where: { id: venda.id }, data: { resolvedAt: new Date() } });
      expect(await passar('2026-12-08')).toMatchObject({ failures: 0, confirmed: 1 });
      await razaoConfere(pj);
    }, 240_000);

    it('mês fechado: confirma e deixa a provisão pendente com o pedido de reabrir; reaberto, lança uma vez só', async () => {
      const pj = await novaPj({ PIS_COFINS: '2026-11-20' });
      await receita(pj, '2026-11-10');
      await periodo(pj, 11, 'SOFT_CLOSED');
      expect(await passar('2026-12-07')).toMatchObject({ failures: 0, confirmed: 1 });
      expect((await apuracoes(pj)).map((r) => r.provisaoEntryId)).toEqual([null, null]);
      for (const o of ['PIS', 'COFINS']) expect(await oc(pj, o)).toMatchObject({ state: 'CONFIRMED', notice: 'Reabra o período para lançar a provisão.' });
      const antes = await foto(pj);
      await passar('2026-12-08');
      expect(await foto(pj)).toEqual(antes);

      await periodo(pj, 11, 'OPEN');
      expect(await passar('2026-12-09')).toMatchObject({ failures: 0, confirmed: 0 });
      expect(await oc(pj, 'PIS')).toMatchObject({ state: 'CONFIRMED', notice: null });
      await razaoConfere(pj);
    }, 240_000);

    it('mês sem movimento, com receita antes, e já fechado: confirma zero, sem lançamento e sem aviso', async () => {
      const pj = await novaPj({ PIS_COFINS: '2026-11-20' });
      await receita(pj, '2026-10-10');
      await pisCofins(pj, 'M10');
      await periodo(pj, 11, 'SOFT_CLOSED');
      expect(await passar('2026-12-07')).toMatchObject({ failures: 0, confirmed: 1 });
      expect((await vivas(pj)).slice(-2)).toEqual(['M11 PIS 0', 'M11 COFINS 0']);
      expect(await oc(pj, 'PIS')).toMatchObject({ state: 'CONFIRMED', notice: null });
      await razaoConfere(pj);
      const antes = await foto(pj);
      await passar('2026-12-08');
      expect(await foto(pj)).toEqual(antes);
    }, 240_000);

    it('novembro travado segura dezembro, que fecharia a porta para ele; pago fora e marcado à mão, dezembro segue', async () => {
      const pj = await novaPj({ PIS_COFINS: '2026-11-20' });
      for (const mes of ['11', '12']) await receita(pj, `2026-${mes}-10`);
      const venda = await prisma.reconcilePendingItem.create({ data: { userId: pj.id, unitId: pj.unitId, sourceType: 'sale.finalized', sourceId: 'v1', reasonCode: 'FAILED', reasonDetail: 'x', firstSeenAt: new Date('2026-11-15T12:00:00.000Z') } });
      await passar('2027-01-08');
      expect(await apuracoes(pj)).toEqual([]);
      expect(await oc(pj, 'PIS', '2026-12')).toMatchObject({ state: 'PREVIEW_CALCULATED', notice: 'Espera a confirmação do período 2026-11.' });
      await prisma.reconcilePendingItem.update({ where: { id: venda.id }, data: { resolvedAt: new Date() } });
      for (const o of ['PIS', 'COFINS']) await getFactory().getComplianceCycleService().mark(pj.scope, (await oc(pj, o)).id, { unitId: pj.unitId, state: 'COMPLETED', kind: 'PAID' });
      expect(await passar('2027-01-08')).toMatchObject({ failures: 0, confirmed: 1 });
      expect(await vivas(pj)).toEqual(['M12 PIS 65000', 'M12 COFINS 300000']);
      expect((await oc(pj, 'PIS')).state).toBe('COMPLETED');
      await razaoConfere(pj);
    }, 240_000);

    it('a pessoa confirmou antes, dentro ou fora da política: a ocorrência aponta para a dela, sem 2ª linha; e também quando ela confirma no meio da passada', async () => {
      const [dentro, fora] = [await novaPj({ PIS_COFINS: '2026-11-20' }), await novaPj()];
      naData('2026-12-02T15:00:00.000Z');
      for (const pj of [dentro, fora]) {
        await receita(pj, '2026-11-10');
        await pisCofins(pj);
      }
      expect(await passar('2026-12-07')).toMatchObject({ failures: 0, confirmed: 0 });
      for (const pj of [dentro, fora]) {
        const [pis, cofins] = await apuracoes(pj);
        expect(await apuracoes(pj)).toHaveLength(2);
        expect(pis.confirmedById).toBe(pj.id);
        expect([(await oc(pj, 'PIS')).sourceId, (await oc(pj, 'COFINS')).sourceId]).toEqual([pis.id, cofins.id]);
        expect(await oc(pj, 'PIS')).toMatchObject({ state: 'CONFIRMED', notice: null });
        await razaoConfere(pj);
      }

      const corrida = await novaPj({ PIS_COFINS: '2026-11-20' });
      await receita(corrida, '2026-11-10');
      const daRotina = PisCofinsAssessmentService.prototype.confirmarPeloSistema;
      jest.spyOn(PisCofinsAssessmentService.prototype, 'confirmarPeloSistema').mockImplementationOnce(async function (this: PisCofinsAssessmentService, ...args) {
        await pisCofins(corrida);
        return daRotina.apply(this, args);
      });
      expect(await passar('2026-12-07')).toMatchObject({ failures: 0, confirmed: 0 });
      expect((await apuracoes(corrida)).map((r) => r.confirmedById)).toEqual([corrida.id, corrida.id]);
      expect(await oc(corrida, 'COFINS')).toMatchObject({ state: 'CONFIRMED', sourceId: (await apuracoes(corrida))[1].id });
      await razaoConfere(corrida);
    }, 240_000);

    it('confirmada e depois marcada como paga: de final só se sai desfazendo; desfeita, a passada reencontra a mesma apuração, sem 2ª linha nem 2º lançamento', async () => {
      const pj = await novaPj({ PIS_COFINS: '2026-11-20' });
      const ciclo = getFactory().getComplianceCycleService();
      await receita(pj, '2026-11-10');
      await passar('2026-12-07');
      const confirmada = await oc(pj, 'PIS');
      await ciclo.mark(pj.scope, confirmada.id, { unitId: pj.unitId, state: 'COMPLETED', kind: 'PAID' });
      const { ocorrencias: _marcadas, auditoria: _eventos, ...antes } = await foto(pj);
      await expect(ciclo.mark(pj.scope, confirmada.id, { unitId: pj.unitId, state: 'WAIVED', kind: 'WAIVED', reason: 'engano' })).rejects.toMatchObject({ errorCode: 'TAX_OBLIGATION_INVALID_TRANSITION' });

      expect(await ciclo.unmark(pj.scope, confirmada.id)).toMatchObject({ state: 'EXPECTED', marked: false });
      expect(await passar('2026-12-08')).toMatchObject({ failures: 0, confirmed: 0 });
      expect(await oc(pj, 'PIS')).toMatchObject({ state: 'CONFIRMED', sourceId: confirmada.sourceId, notice: null, markedById: null });
      expect(await foto(pj)).toMatchObject(antes);
      await razaoConfere(pj);
    }, 240_000);

    it('irmã encerrada à mão, à espera da pessoa ou com outra entrada: nenhuma das duas se confirma, e o motivo aparece', async () => {
      const casos: Array<[Prisma.TaxObligationOccurrenceUncheckedUpdateInput, RegExp]> = [
        [{ state: 'COMPLETED' }, /já foi encerrada, ou espera você/],
        [{ state: 'AWAITING_HUMAN' }, /já foi encerrada, ou espera você/],
        [{ informedInput: { retencoes: [{ tributo: 'PIS', valorCents: '1' }] } }, /não é a mesma em todas/],
      ];
      for (const [mudanca, motivo] of casos) {
        const pj = await novaPj({ PIS_COFINS: '2026-11-20' });
        await receita(pj, '2026-11-10');
        await passar('2026-12-04');
        await prisma.taxObligationOccurrence.update({ where: { id: (await oc(pj, 'PIS')).id }, data: mudanca });
        const pis = await oc(pj, 'PIS');
        await passar('2026-12-07');
        expect(await apuracoes(pj)).toEqual([]);
        expect(await oc(pj, 'COFINS')).toMatchObject({ state: 'PREVIEW_CALCULATED', notice: expect.stringMatching(motivo) });
        if ('state' in mudanca) expect(await oc(pj, 'PIS')).toEqual(pis);
      }
    }, 240_000);

    it('queda depois de o serviço dono confirmar: a passada seguinte adota a apuração, sem 2ª linha nem 2º lançamento', async () => {
      const pj = await novaPj({ PIS_COFINS: '2026-11-20' });
      await receita(pj, '2026-11-10');
      await passar('2026-12-04');
      jest.spyOn(TaxObligationOccurrenceRepository.prototype, 'transition').mockRejectedValue(new Error('queda'));
      expect(await passar('2026-12-07')).toMatchObject({ failures: 1 });
      expect(await vivas(pj)).toHaveLength(2);
      expect(await oc(pj, 'PIS')).toMatchObject({ state: 'PREVIEW_CALCULATED', sourceId: null });
      jest.restoreAllMocks();
      expect(await passar('2026-12-08')).toMatchObject({ failures: 0, confirmed: 0 });
      expect(await apuracoes(pj)).toHaveLength(2);
      for (const o of ['PIS', 'COFINS']) expect((await oc(pj, o)).state).toBe('CONFIRMED');
      await razaoConfere(pj);
    }, 240_000);

    it('reprocessar uma ocorrência segue a mesma regra: antes do corte só recalcula ela; no corte confirma as duas, e não mexe em outro mês', async () => {
      const pj = await novaPj({ PIS_COFINS: '2026-11-20' });
      await receita(pj, '2026-11-10');
      await passar('2026-11-23');
      const outubro = await oc(pj, 'PIS', '2026-10');
      const reprocessar = async (hoje: string) => {
        naData(`${hoje}T15:00:00.000Z`);
        return getFactory().getComplianceCycleService().processOne(pj.scope, (await oc(pj, 'PIS')).id);
      };
      expect(await reprocessar('2026-12-04')).toMatchObject({ state: 'PREVIEW_CALCULATED' });
      expect((await oc(pj, 'COFINS')).state).toBe('EXPECTED');
      expect(await reprocessar('2026-12-07')).toMatchObject({ state: 'CONFIRMED' });
      expect((await oc(pj, 'COFINS')).state).toBe('CONFIRMED');
      expect(await oc(pj, 'PIS', '2026-10')).toEqual(outubro);
      await razaoConfere(pj);
    }, 240_000);

    it('a confirmação que falha não segura a outra família nem a outra PJ, e é contada', async () => {
      const [pj, vizinha] = [await novaPj({ PIS_COFINS: '2026-09-20', IRPJ_CSLL: '2026-09-20' }), await novaPj({ PIS_COFINS: '2026-11-20' })];
      for (const p of [pj, vizinha]) await receita(p, '2026-11-10');
      jest.spyOn(PisCofinsAssessmentService.prototype, 'confirmarPeloSistema').mockRejectedValueOnce(new Error('banco ocupado'));
      const r = await passar('2026-12-07');
      expect(r).toMatchObject({ failures: 1 });
      expect(await vivas(vizinha)).toEqual(['M11 PIS 65000', 'M11 COFINS 300000']);
      await passar('2026-12-08');
      expect((await vivas(pj)).filter((v) => v.startsWith('M11'))).toEqual(['M11 PIS 65000', 'M11 COFINS 300000']);
      await razaoConfere(pj);
    }, 240_000);
  });

  describe('item 18', () => {
    it('receita nova no mês confirmado: na política refaz, e a provisão antiga sai do razão; fora dela só avisa, uma vez', async () => {
      const [dentro, fora] = [await novaPj({ PIS_COFINS: '2026-11-20' }), await novaPj()];
      for (const pj of [dentro, fora]) await receita(pj, '2026-11-10');
      naData('2026-12-02T15:00:00.000Z');
      await pisCofins(fora);
      await passar('2026-12-07');
      for (const pj of [dentro, fora]) await receita(pj, '2026-11-20');
      expect(await passar('2026-12-08')).toMatchObject({ failures: 0, confirmed: 1 });

      expect(await vivas(dentro)).toEqual(['M11 PIS 130000', 'M11 COFINS 600000']);
      expect((await apuracoes(dentro)).map((r) => r.status).sort()).toEqual(['CONFIRMED', 'CONFIRMED', 'SUPERSEDED', 'SUPERSEDED']);
      expect(await oc(dentro, 'PIS')).toMatchObject({ state: 'CONFIRMED', notice: null, sourceId: (await apuracoes(dentro, 'CONFIRMED'))[0].id, preview: { taxes: { PIS: { payableCents: '130000' } } } });
      expect(await vivas(fora)).toEqual(['M11 PIS 65000', 'M11 COFINS 300000']);
      expect((await oc(fora, 'COFINS')).notice).toBe('O valor desta apuração mudou depois de confirmada. Confira e confirme de novo.');
      for (const pj of [dentro, fora]) await razaoConfere(pj);

      const antes = [await foto(dentro), await foto(fora)];
      expect(await passar('2026-12-09')).toMatchObject({ failures: 0, confirmed: 0 });
      expect([await foto(dentro), await foto(fora)]).toEqual(antes);
    }, 240_000);

    it('já entrou no MIT: só avisa, e não refaz nem com a família ligada', async () => {
      const pj = await novaPj({ PIS_COFINS: '2026-11-20' });
      await receita(pj, '2026-11-10');
      await passar('2026-12-07');
      const [pis] = await apuracoes(pj);
      await prisma.mitExport.create({ data: { userId: pj.id, anoCalendario: 2026, mes: 11, sha256: 'x', apuracaoIds: [pis.id], geradoPorId: pj.id } });
      await receita(pj, '2026-11-20');
      expect(await passar('2026-12-08')).toMatchObject({ failures: 0, confirmed: 0 });
      expect(await vivas(pj)).toEqual(['M11 PIS 65000', 'M11 COFINS 300000']);
      expect(await oc(pj, 'PIS')).toMatchObject({ state: 'CONFIRMED', notice: AVISO_VALOR_MUDOU_APOS_ENTREGA });
      const antes = await foto(pj);
      await passar('2026-12-09');
      expect(await foto(pj)).toEqual(antes);
    }, 240_000);

    describe('marcada como paga ou entregue (dono, 23/12/2026: só avisar)', () => {
      const marcar = async (pj: Pj, obligation: string, period = NOV, kind: 'PAID' | 'FILED' = 'PAID', receipt?: string) =>
        getFactory().getComplianceCycleService().mark(pj.scope, (await oc(pj, obligation, period)).id, { unitId: pj.unitId, state: 'COMPLETED', kind, receipt } as never);
      const desmarcar = async (pj: Pj, obligation: string, period = NOV) => getFactory().getComplianceCycleService().unmark(pj.scope, (await oc(pj, obligation, period)).id);
      const confirmada = async () => {
        const pj = await novaPj({ PIS_COFINS: '2026-11-20' });
        await receita(pj, '2026-11-10');
        await passar('2026-12-07');
        return pj;
      };

      it('os dois tributos marcados: venda nova não refaz nada e o aviso entra embaixo da marcação, uma vez; desfeita a marcação, a rotina refaz', async () => {
        const pj = await confirmada();
        for (const o of ['PIS', 'COFINS']) await marcar(pj, o);
        const marcadas = await foto(pj);
        await passar('2026-12-08');
        expect(await foto(pj)).toEqual(marcadas);

        await receita(pj, '2026-11-20');
        expect(await passar('2026-12-09')).toMatchObject({ failures: 0, confirmed: 0 });
        expect(await vivas(pj)).toEqual(['M11 PIS 65000', 'M11 COFINS 300000']);
        for (const o of ['PIS', 'COFINS']) expect(await oc(pj, o)).toMatchObject({ state: 'COMPLETED', markedById: pj.id, notice: `Pago.\n${AVISO_VALOR_MUDOU_APOS_MARCACAO}` });
        const avisadas = await foto(pj);
        await passar('2026-12-10');
        expect(await foto(pj)).toEqual(avisadas);

        await desmarcar(pj, 'PIS');
        expect(await passar('2026-12-10')).toMatchObject({ failures: 0, confirmed: 0 });
        expect(await oc(pj, 'PIS')).toMatchObject({ state: 'CONFIRMED', notice: AVISO_VALOR_MUDOU_APOS_MARCACAO });
        await desmarcar(pj, 'COFINS');
        expect(await passar('2026-12-10')).toMatchObject({ failures: 0, confirmed: 1 });
        expect(await vivas(pj)).toEqual(['M11 PIS 130000', 'M11 COFINS 600000']);
        for (const o of ['PIS', 'COFINS']) expect(await oc(pj, o)).toMatchObject({ state: 'CONFIRMED', notice: null });
        await razaoConfere(pj);
      }, 240_000);

      it('o valor volta ao que era: o aviso sai e a marcação fica', async () => {
        const pj = await confirmada();
        await marcar(pj, 'PIS');
        const venda = await receita(pj, '2026-11-20');
        await passar('2026-12-08');
        expect((await oc(pj, 'PIS')).notice).toBe(`Pago.\n${AVISO_VALOR_MUDOU_APOS_MARCACAO}`);
        await getFactory().getPostingService().reverseEntry(pj.scope, { unitId: pj.unitId, lancamentoId: venda.id, reversalPostingDate: '2026-11-21', reason: 'venda cancelada' });
        await passar('2026-12-09');
        expect(await oc(pj, 'PIS')).toMatchObject({ state: 'COMPLETED', notice: 'Pago.' });
        expect(await oc(pj, 'COFINS')).toMatchObject({ state: 'CONFIRMED', notice: null });
      }, 240_000);

      it('DCTFWeb do mês marcada como entregue: o PIS e a Cofins dele não se refazem; a de outro mês não conta', async () => {
        const [doMes, deOutro] = [await confirmada(), await confirmada()];
        await marcar(doMes, 'DCTFWEB', NOV, 'FILED', 'R-1');
        await marcar(deOutro, 'DCTFWEB', '2026-10', 'FILED');
        for (const pj of [doMes, deOutro]) await receita(pj, '2026-11-20');
        expect(await passar('2026-12-08')).toMatchObject({ failures: 0, confirmed: 1 });
        expect(await vivas(doMes)).toEqual(['M11 PIS 65000', 'M11 COFINS 300000']);
        expect(await oc(doMes, 'PIS')).toMatchObject({ state: 'CONFIRMED', notice: AVISO_VALOR_MUDOU_APOS_MARCACAO });
        expect(await oc(doMes, 'DCTFWEB')).toMatchObject({ state: 'COMPLETED', notice: 'Entregue — recibo R-1.' });
        expect(await vivas(deOutro)).toEqual(['M11 PIS 130000', 'M11 COFINS 600000']);
      }, 240_000);

      it('o trimestre vai na DCTFWeb do 3º mês: marcar a de dezembro segura o IRPJ do 4º trimestre, a de novembro não', async () => {
        const [dez, nov] = [await novaPj({ IRPJ_CSLL: '2026-11-20' }), await novaPj({ IRPJ_CSLL: '2026-11-20' })];
        for (const pj of [dez, nov]) {
          for (const p of ['T01', 'T02', 'T03']) await irpjCsll(pj, p, '0', '0');
          await receita(pj, '2026-12-10');
        }
        await passar('2027-01-08');
        for (const pj of [dez, nov]) expect((await oc(pj, 'DARF_IRPJ', '2026-T04')).state).toBe('CONFIRMED');
        await marcar(dez, 'DCTFWEB', '2026-12', 'FILED');
        await marcar(nov, 'DCTFWEB', '2026-11', 'FILED');
        for (const pj of [dez, nov]) await receita(pj, '2026-12-20');
        expect(await passar('2027-01-11')).toMatchObject({ failures: 0, confirmed: 1 });
        expect((await oc(dez, 'DARF_IRPJ', '2026-T04')).notice).toBe(AVISO_VALOR_MUDOU_APOS_MARCACAO);
        expect((await oc(nov, 'DARF_IRPJ', '2026-T04')).notice).toBeNull();
      }, 240_000);

      it('marcada e depois refeita pela pessoa com outro valor: a marcação ganha o aviso', async () => {
        const pj = await confirmada();
        for (const o of ['PIS', 'COFINS']) await marcar(pj, o);
        await receita(pj, '2026-11-20');
        await pisCofins(pj, 'M11', '130000', '600000', { supersedesIds: (await apuracoes(pj, 'CONFIRMED')).map((r) => r.id) });
        await passar('2026-12-08');
        expect((await oc(pj, 'PIS')).notice).toBe(`Pago.\n${AVISO_VALOR_MUDOU_APOS_MARCACAO}`);
      }, 240_000);

      it('a pessoa marca no meio da conferência: a apuração não é refeita, e a passada seguinte avisa', async () => {
        const pj = await confirmada();
        await receita(pj, '2026-11-20');
        const original = PisCofinsAssessmentService.prototype.recalcularPeloSistema;
        jest.spyOn(PisCofinsAssessmentService.prototype, 'recalcularPeloSistema').mockImplementationOnce(async function (this: PisCofinsAssessmentService, ...args) {
          const r = await original.apply(this, args);
          await marcar(pj, 'PIS');
          return r;
        });
        expect(await passar('2026-12-08')).toMatchObject({ failures: 1, confirmed: 0 });
        expect(await vivas(pj)).toEqual(['M11 PIS 65000', 'M11 COFINS 300000']);
        await passar('2026-12-08');
        expect((await oc(pj, 'PIS')).notice).toBe(`Pago.\n${AVISO_VALOR_MUDOU_APOS_MARCACAO}`);
      }, 240_000);

      it('IBS marcado como pago e documento novo no mês: o aviso é o da marcação', async () => {
        const pj = await novaPj({ IBS_CBS: '2027-01-04' }, { ano: 2027 });
        await documento(pj, 10_00n);
        await passar('2027-03-05');
        await marcar(pj, 'IBS', '2027-02');
        await documento(pj, 5_00n);
        await passar('2027-03-08');
        expect(await oc(pj, 'IBS', '2027-02')).toMatchObject({ state: 'COMPLETED', notice: `Pago.\n${AVISO_VALOR_MUDOU_APOS_MARCACAO}` });
      }, 240_000);
    });

    it('a pessoa confirmou antes de ligar: só avisa; confirmou depois de ligar: refaz; venda pendente ou aviso novo seguram a refeita', async () => {
      const [antesDeLigar, depois] = [await novaPj(), await novaPj({ PIS_COFINS: '2026-11-20' })];
      naData('2026-12-02T15:00:00.000Z');
      for (const pj of [antesDeLigar, depois]) {
        await receita(pj, '2026-11-10');
        await pisCofins(pj);
      }
      await ligar(antesDeLigar, '2026-12-03', ['PIS_COFINS']);
      for (const pj of [antesDeLigar, depois]) await receita(pj, '2026-11-20');
      const venda = await prisma.reconcilePendingItem.create({ data: { userId: depois.id, unitId: depois.unitId, sourceType: 'sale.finalized', sourceId: 'v1', reasonCode: 'FAILED', reasonDetail: 'x', firstSeenAt: new Date('2026-11-25T12:00:00.000Z') } });
      expect(await passar('2026-12-07')).toMatchObject({ failures: 0, confirmed: 0 });
      expect((await oc(depois, 'PIS')).notice).toBe('O valor desta apuração mudou depois de confirmada. A rotina não confirma: 1 venda(s) ou evento(s) ainda não chegaram à contabilidade.');
      await prisma.reconcilePendingItem.update({ where: { id: venda.id }, data: { resolvedAt: new Date() } });

      expect(await passar('2026-12-08')).toMatchObject({ failures: 0, confirmed: 1 });
      expect(await vivas(depois)).toEqual(['M11 PIS 130000', 'M11 COFINS 600000']);
      expect(await vivas(antesDeLigar)).toEqual(['M11 PIS 65000', 'M11 COFINS 300000']);
      expect((await oc(antesDeLigar, 'PIS')).notice).toMatch(/^O valor desta apuração mudou depois de confirmada\. Este período é anterior/);
      for (const pj of [antesDeLigar, depois]) await razaoConfere(pj);
    }, 240_000);

    it('cascata: o 1º trimestre refeito derruba o 2º, e a mesma passada o refaz; se o 2º é da pessoa, nenhum dos dois é tocado', async () => {
      const [daRotina, daPessoa] = [await novaPj({ IRPJ_CSLL: '2026-03-01' }), await novaPj()];
      for (const pj of [daRotina, daPessoa]) for (const dia of ['2026-02-10', '2026-05-10']) await receita(pj, dia);
      naData('2026-07-02T15:00:00.000Z');
      await irpjCsll(daPessoa, 'T01', '480000', '288000');
      await irpjCsll(daPessoa, 'T02', '480000', '288000');
      await prisma.taxAssessment.updateMany({ where: { userId: daPessoa.id, periodo: 'T01' }, data: { confirmedById: ATOR_PLATAFORMA } });
      await ligar(daPessoa, '2026-07-03', ['IRPJ_CSLL']);
      expect(await passar('2026-07-10')).toMatchObject({ failures: 0, confirmed: 2 });

      for (const pj of [daRotina, daPessoa]) await receita(pj, '2026-03-10', 50_000_00);
      expect(await passar('2026-07-13')).toMatchObject({ failures: 0, confirmed: 2 });
      expect(await vivas(daRotina)).toEqual(['T01 IRPJ 720000', 'T01 CSLL 432000', 'T02 IRPJ 480000', 'T02 CSLL 288000']);
      expect((await apuracoes(daRotina))).toHaveLength(8);
      for (const t of ['2026-T01', '2026-T02']) expect(await oc(daRotina, 'DARF_IRPJ', t)).toMatchObject({ state: 'CONFIRMED', notice: null });
      expect(await apuracoes(daPessoa)).toHaveLength(4);
      expect((await oc(daPessoa, 'DARF_CSLL', '2026-T01')).notice).toContain('Refazê-la derruba a de 2026-T02, que a rotina não pode refazer.');
      for (const pj of [daRotina, daPessoa]) await razaoConfere(pj);
      const antes = await foto(daRotina);
      await passar('2026-07-14');
      expect(await foto(daRotina)).toEqual(antes);
    }, 240_000);

    it('apuração sem a entrada guardada: não refaz, só avisa', async () => {
      const pj = await novaPj({ PIS_COFINS: '2026-11-20' });
      await receita(pj, '2026-11-10');
      naData('2026-12-02T15:00:00.000Z');
      await pisCofins(pj);
      await prisma.$executeRaw`UPDATE tax_assessments SET entradaInformada = NULL WHERE userId = ${pj.id}`;
      await receita(pj, '2026-11-20');
      expect(await passar('2026-12-07')).toMatchObject({ failures: 0, confirmed: 0 });
      expect((await oc(pj, 'PIS')).notice).toBe('Confirmada antes de o sistema guardar o que foi informado: não dá para conferir se o valor mudou.');
      const antes = await foto(pj);
      await passar('2026-12-08');
      expect(await foto(pj)).toEqual(antes);
    }, 240_000);

    it('IBS e CBS: a rotina confirma cada um por si e, quando o valor muda, só avisa', async () => {
      const pj = await novaPj({ IBS_CBS: '2027-01-04' }, { ano: 2027 });
      await documento(pj, 10_00n);
      await passar('2027-03-05');
      const linhas = () => prisma.consumptionTaxAssessment.findMany({ where: { userId: pj.id, mes: 2 }, orderBy: { tributo: 'asc' } });
      expect((await linhas()).map((r) => [r.tributo, r.confirmedById, r.saldoCents])).toEqual([['CBS', ATOR_PLATAFORMA, 0n], ['IBS', ATOR_PLATAFORMA, 1000n]]);
      const ibs = (await linhas())[1];
      expect(await oc(pj, 'IBS', '2027-02')).toMatchObject({ state: 'CONFIRMED', sourceId: ibs.id, notice: null });
      const provisao = () => prisma.journalEntry.findMany({ where: { userId: pj.id, sourceId: ibs.id } });
      expect((await provisao()).map((e) => [e.id, e.status])).toEqual([[ibs.provisaoEntryId, 'Posted']]);

      await documento(pj, 5_00n);
      expect(await passar('2027-03-08')).toMatchObject({ confirmed: 0 });
      expect(await linhas()).toHaveLength(2);
      expect((await oc(pj, 'IBS', '2027-02')).notice).toBe('O valor desta apuração mudou depois de confirmada. Confira e confirme de novo.');
      expect((await oc(pj, 'CBS', '2027-02')).notice).toBeNull();
      const antes = await foto(pj);
      await passar('2027-03-09');
      expect(await foto(pj)).toEqual(antes);
    }, 240_000);
  });
});
