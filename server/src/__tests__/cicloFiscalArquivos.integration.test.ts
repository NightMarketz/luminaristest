/**
 * BE-INCR-CICLO-FISCAL PR-3 (itens 19, 20 e 22) — a rotina gera a EFD-Reinf e o arquivo do MIT pelos serviços donos de verdade
 * (pela factory) sobre SQLite real, e avisa o passo humano das declarações feitas no portal.
 */
import request from 'supertest';
import type { Prisma } from 'generated/prisma';
import prisma from '@/lib/prisma';
import { getFactory } from '@/lib/factory';
import { resolveAccountingScopeInternal } from '@/features/platform/public/resolveAccountingScopeInternal';
import { TaxObligationOccurrenceRepository } from '@/features/accounting/repositories/TaxObligationOccurrenceRepository';
import { MitExportService } from '@/features/accounting/services/MitExportService';
import { ATOR_PLATAFORMA, AVISO_VALOR_MUDOU_APOS_ENTREGA } from '@/features/accounting/services/TaxAssessmentRecalcService';
import { AVISO_VALOR_MUDOU_APOS_MARCACAO } from '@/features/accounting/paises/br/adapters/obrigacoes/comum';
import { PisCofinsConfirmSchema } from '@/features/accounting/dtos/PisCofinsDto';
import { TaxAssessmentConfirmSchema } from '@/features/accounting/dtos/TaxAssessmentDto';
import { authHeader, makeApp, pushTestSchema, seedUnit } from '@test/helpers';

const CONTAS: Record<string, [code: string, nature: string]> = {
  caixa: ['1.1.1', 'Asset'], servico: ['3.1', 'Revenue'],
  irpjD: ['4.9.1', 'Expense'], csllD: ['4.9.2', 'Expense'], pisD: ['4.9.3', 'Expense'], cofinsD: ['4.9.4', 'Expense'],
  irpjR: ['2.1.9.1', 'Liability'], csllR: ['2.1.9.2', 'Liability'], pisR: ['2.1.9.3', 'Liability'], cofinsR: ['2.1.9.4', 'Liability'],
  irpjN: ['1.2.9.1', 'Asset'], csllN: ['1.2.9.2', 'Asset'], ibsR: ['2.1.8.1', 'Liability'], cbsR: ['2.1.8.2', 'Liability'],
  recuperar: ['1.1.5', 'Asset'], retido: ['1.1.6', 'Asset'], conciliar: ['2.1.6', 'Liability'],
};
const NOV = '2026-11';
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
  const nome = `ciclo-arq-${(seq += 1)}`;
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

/** O razão das provisões: cada apuração viva com valor tem um lançamento vivo dela, do valor dela, e nenhum outro sobra. */
async function razaoConfere(pj: Pj): Promise<void> {
  const linhas = (await apuracoes(pj, 'CONFIRMED')).filter((r) => r.aPagarCents !== 0n);
  const lancadas = await prisma.journalEntry.findMany({ where: { userId: pj.id, sourceType: 'tax.assessment.provision', status: 'Posted', reverses: null }, include: { postings: { include: { account: true } } } });
  const aRecolher = (e: (typeof lancadas)[number]) => e.postings.filter((p) => p.account.code.startsWith('2.1.9.')).reduce((s, p) => s + BigInt(p.creditCents) - BigInt(p.debitCents), 0n);
  const valor = Object.fromEntries(lancadas.map((e) => [e.id, aRecolher(e)]));
  expect(valor).toEqual(Object.fromEntries(linhas.map((r) => [r.provisaoEntryId, r.aPagarCents])));
}
const CNPJ_PJ = '12345678000195';
const CNPJ_FORN = '11222333000181';
const app = makeApp();
const obrigacoes = (pj: Pj) => prisma.taxObligationOccurrence.findMany({ where: { userId: pj.id }, orderBy: { id: 'asc' } });
const mits = (pj: Pj) => prisma.mitExport.findMany({ where: { userId: pj.id }, orderBy: { createdAt: 'asc' } });
const lotes = (pj: Pj) => prisma.reinfBatch.findMany({ where: { userId: pj.id }, orderBy: { createdAt: 'asc' } });
const pisCofins = (pj: Pj, p = 'M11', pis = '65000', cofins = '300000') =>
  getFactory().getPisCofinsAssessmentService().confirm(pj.scope, PisCofinsConfirmSchema.parse({ unitId: pj.unitId, anoCalendario: 2026, periodo: p, expectedAPagarCents: { PIS: pis, COFINS: cofins } }));
const irpjCsll = (pj: Pj, p: string, irpj: string, csll: string) =>
  getFactory().getTaxAssessmentService().confirm(pj.scope, TaxAssessmentConfirmSchema.parse({ unitId: pj.unitId, anoCalendario: 2026, periodo: p, expectedAPagarCents: { IRPJ: irpj, CSLL: csll } }));
const servico = () => getFactory().getComplianceCycleService();

/** Um contador com CPF, o CNPJ do declarante: o que o MIT e o R-1000 pedem do perfil. */
async function cadastro(pj: Pj, falta: 'nada' | 'contador' | 'cnpj' = 'nada') {
  const contador = await prisma.accountingContact.create({ data: { userId: pj.id, unitId: pj.unitId, name: 'Ana Contadora', email: 'ana@contab.test', cpf: '52998224725', crcNumber: 'SP-000777/O-1', crcUf: 'SP' } });
  await prisma.companyFiscalProfile.updateMany({
    where: { userId: pj.id },
    // Sem esta resposta a ECD fica condicional e o R-1000 não se monta.
    data: { livroCaixaSemEscrituracao: false, ...(falta === 'contador' ? {} : { contadorContactId: contador.id }), ...(falta === 'cnpj' ? {} : { declarante: { cnpj: CNPJ_PJ } }) },
  });
}
const presumida = async (familias: Record<string, string> = {}) => {
  const pj = await novaPj(familias);
  await cadastro(pj);
  return pj;
};

/** O fornecedor e as contas de retenção, uma vez por PJ. Devolve como lançar uma nota dele. */
async function fornecedorComRetencao(pj: Pj) {
  jest.useRealTimers();
  const dono = await prisma.user.findUniqueOrThrow({ where: { id: pj.id } });
  const auth = authHeader(dono as Parameters<typeof authHeader>[0]);
  await request(app).get('/api/accounting/accounts').set(auth).query({ unitId: pj.unitId });
  const conta = async (code: string, nature: string) =>
    (await prisma.account.findFirst({ where: { userId: pj.id, unitId: pj.unitId, code } })) ??
    prisma.account.create({ data: { userId: pj.id, unitId: pj.unitId, code, name: `Conta ${code}`, nature, acceptsEntries: true } });
  const despesa = (await conta('4.1', 'Expense')).id;
  await prisma.fiscalProfile.updateMany({
    where: { userId: pj.id },
    data: {
      retencaoIrrfRecolherAccountId: (await conta('2.1.7.03', 'Liability')).id, retencaoCsrfRecolherAccountId: (await conta('2.1.99.01', 'Liability')).id,
      retencaoInssRecolherAccountId: (await conta('2.1.99.02', 'Liability')).id, retencaoIssRecolherAccountId: (await conta('2.1.99.03', 'Liability')).id,
    },
  });
  const cp = await request(app).post('/api/counterparties').set(auth).send({ unitId: pj.unitId, type: 'SUPPLIER', name: 'Fisio Ltda', taxId: CNPJ_FORN, regimeTributario: 'PRESUMIDO' });
  expect(cp.status).toBe(201);
  const wp = await request(app).post('/api/accounting/withholding-profiles').set(auth).send({
    unitId: pj.unitId, counterpartyId: cp.body.data.id, naturezaServico: 'SERVICO_PROFISSIONAL', natRend: '15022', irrf: true, csrf: true, inss: false, issRetido: false,
    fonte: 'RIR/2018 art. 714 § 1º', vigenteDesde: '2026-01-01',
  });
  expect(wp.status).toBe(201);
  let notas = 0;
  return async (amountCents = 100_000, date = '2026-11-10') => {
    jest.useRealTimers();
    const nf = await request(app).post('/api/payables').set(auth).send({
      unitId: pj.unitId, supplierName: 'Fisio Ltda', counterpartyId: cp.body.data.id, documentNumber: `NF-${(notas += 1)}`, description: 'fisioterapia', issueDate: date, dueDate: date, amountCents, expenseAccountId: despesa,
    });
    expect(nf.status).toBe(201);
  };
}
/** Uma nota de serviço com IRRF, lançada pela API: o fato real que a Reinf declara. */
const notaComRetencao = async (pj: Pj) => (await fornecedorComRetencao(pj))();

describe('CICLO-FISCAL PR-3 — arquivos e declarações', () => {
  beforeAll(() => pushTestSchema(), 120_000);
  afterEach(async () => {
    jest.useRealTimers();
    jest.restoreAllMocks();
    await prisma.taxObligationOccurrence.deleteMany();
    await prisma.companyFiscalProfile.deleteMany();
  });
  afterAll(() => prisma.$disconnect());

  describe('item 20 — DCTFWeb pelo arquivo do MIT', () => {
    const DCTF = (pj: Pj, p = NOV) => oc(pj, 'DCTFWEB', p);

    it('período aberto: nada; com apuração por confirmar: nomeia o que falta; confirmadas: 1 arquivo da plataforma; a 2ª passada não escreve', async () => {
      const pj = await presumida();
      await receita(pj, '2026-11-10');
      await passar('2026-11-30');
      expect(await DCTF(pj)).toMatchObject({ state: 'EXPECTED', sourceId: null });

      await passar('2026-12-02');
      expect(await DCTF(pj)).toMatchObject({ state: 'AWAITING_PREREQUISITE', prerequisites: [{ code: 'MIT_APURACAO_PENDENTE', detail: 'Falta confirmar a apuração: COFINS 2026-M11, PIS 2026-M11.' }] });
      expect(await mits(pj)).toEqual([]);

      await pisCofins(pj);
      expect(await passar('2026-12-03')).toMatchObject({ failures: 0 });
      const [arquivo, ...mais] = await mits(pj).then((l) => l.filter((m) => m.mes === 11));
      expect(mais).toEqual([]);
      expect(arquivo.geradoPorId).toBe(ATOR_PLATAFORMA);
      expect(await DCTF(pj)).toMatchObject({ state: 'FILE_GENERATED', sourceType: 'mit_export', sourceId: arquivo.id, prerequisites: [], notice: expect.stringMatching(/MIT/) });

      const antes = [await obrigacoes(pj), await mits(pj)];
      expect(await passar('2026-12-03')).toMatchObject({ failures: 0, files: 0 });
      await passar('2026-12-04');
      expect([await obrigacoes(pj), await mits(pj)]).toEqual(antes);
    }, 60_000);

    it('a do 13º, que não tem MIT: sem unidade definida ela espera; definida, volta à pergunta da folha, uma vez', async () => {
      const pj = await presumida();
      const do13 = () => prisma.taxObligationOccurrence.findFirstOrThrow({ where: { userId: pj.id, obligation: 'DCTFWEB', period: '2026-13' } });
      await seedUnit({ userId: pj.id, id: `${pj.unitId}-2` });
      const outra = await prisma.fiscalProfile.create({ data: { userId: pj.id, unitId: `${pj.unitId}-2`, regimeTributario: 'PRESUMIDO', pisCofinsRegime: 'CUMULATIVO' } });
      await passar('2026-12-02');
      expect(await do13()).toMatchObject({ state: 'AWAITING_PREREQUISITE', prerequisites: [{ code: 'UNIT_NOT_DEFINED' }], notice: null });
      await prisma.fiscalProfile.delete({ where: { id: outra.id } });
      expect(await passar('2026-12-03')).toMatchObject({ failures: 0 });
      const voltou = await do13();
      expect(voltou).toMatchObject({ state: 'EXPECTED', prerequisites: [], notice: expect.stringContaining('13º salário') });
      await passar('2026-12-03');
      expect(await do13()).toEqual(voltou);
    }, 60_000);

    it('cai entre gerar e gravar a ocorrência: a passada seguinte adota o arquivo, sem um 2º', async () => {
      const pj = await presumida();
      await receita(pj, '2026-11-10');
      await pisCofins(pj);
      const original = TaxObligationOccurrenceRepository.prototype.transition;
      const queda = jest.spyOn(TaxObligationOccurrenceRepository.prototype, 'transition').mockImplementation(async function (this: TaxObligationOccurrenceRepository, ...args) {
        if (args[2].to === 'FILE_GENERATED') throw new Error('queda');
        return original.apply(this, args);
      });
      expect(await passar('2026-12-02')).toMatchObject({ failures: 1 });
      const [arquivo] = (await mits(pj)).filter((m) => m.mes === 11);
      expect(await DCTF(pj)).toMatchObject({ state: 'EXPECTED' });
      queda.mockRestore();
      expect(await passar('2026-12-02')).toMatchObject({ failures: 0, files: 0 });
      expect((await mits(pj)).filter((m) => m.mes === 11)).toHaveLength(1);
      expect(await DCTF(pj)).toMatchObject({ state: 'FILE_GENERATED', sourceId: arquivo.id });
    }, 60_000);

    it('a pessoa gerou antes: adota o dela; marcar entregue e desfazer reencontra o mesmo arquivo; apuração substituída gera outro', async () => {
      const pj = await presumida();
      await receita(pj, '2026-11-10');
      await pisCofins(pj);
      naData('2026-12-02T15:00:00.000Z');
      const dela = await getFactory().getMitExportService().gerar(pj.scope, { unitId: pj.unitId, anoCalendario: 2026, mes: 11 });
      expect(await passar('2026-12-02')).toMatchObject({ failures: 0, files: 0 });
      const linha = await DCTF(pj);
      expect(linha).toMatchObject({ state: 'FILE_GENERATED', sourceId: dela.id });

      await servico().mark(pj.scope, linha.id, { unitId: pj.unitId, state: 'COMPLETED', kind: 'FILED' });
      await passar('2026-12-03');
      expect(await DCTF(pj)).toMatchObject({ state: 'COMPLETED' });
      await servico().unmark(pj.scope, linha.id);
      expect(await passar('2026-12-03')).toMatchObject({ failures: 0, files: 0 });
      expect(await DCTF(pj)).toMatchObject({ state: 'FILE_GENERATED', sourceId: dela.id });

      await receita(pj, '2026-11-20', 10_000_00);
      const vivasAgora = await apuracoes(pj, 'CONFIRMED');
      await getFactory().getPisCofinsAssessmentService().confirm(pj.scope, PisCofinsConfirmSchema.parse({ unitId: pj.unitId, anoCalendario: 2026, periodo: 'M11', expectedAPagarCents: { PIS: '71500', COFINS: '330000' }, supersedesIds: vivasAgora.map((a) => a.id) }));
      expect(await passar('2026-12-04')).toMatchObject({ failures: 0, files: 1 });
      const [, novo] = (await mits(pj)).filter((m) => m.mes === 11);
      expect(await DCTF(pj)).toMatchObject({ state: 'FILE_GENERATED', sourceId: novo.id });
    }, 60_000);

    it('a pessoa marca no meio da passada: a marcação fica', async () => {
      const pj = await presumida();
      await receita(pj, '2026-11-10');
      await pisCofins(pj);
      const original = MitExportService.prototype.gerarPeloSistema;
      jest.spyOn(MitExportService.prototype, 'gerarPeloSistema').mockImplementation(async function (this: MitExportService, scope, input) {
        const gerado = await original.call(this, scope, input);
        if (input.mes === 11) await servico().mark(pj.scope, (await DCTF(pj)).id, { unitId: pj.unitId, state: 'WAIVED', kind: 'WAIVED', reason: 'entregue por fora' });
        return gerado;
      });
      await passar('2026-12-02');
      expect(await DCTF(pj)).toMatchObject({ state: 'WAIVED', notice: 'entregue por fora', sourceId: null });
    }, 60_000);

    it('reprocessar faz o mesmo que a rotina', async () => {
      const pj = await presumida();
      await receita(pj, '2026-11-10');
      await passar('2026-12-02');
      await pisCofins(pj);
      expect(await servico().processOne(pj.scope, (await DCTF(pj)).id)).toMatchObject({ state: 'FILE_GENERATED', sourceType: 'mit_export' });
    }, 60_000);

    it('trimestral: o IRPJ/CSLL só entra no 3º mês; sem contador, o que falta é o cadastro', async () => {
      const pj = await novaPj();
      await prisma.companyFiscalProfile.updateMany({ where: { userId: pj.id }, data: { declarante: { cnpj: CNPJ_PJ } } });
      for (const m of ['10', '12']) await receita(pj, `2026-${m}-10`);
      await passar('2027-01-08');
      expect(await DCTF(pj, '2026-10')).toMatchObject({ prerequisites: [{ code: 'MIT_APURACAO_PENDENTE', detail: 'Falta confirmar a apuração: COFINS 2026-M10, PIS 2026-M10.' }] });
      expect((await DCTF(pj, '2026-12')).prerequisites).toEqual([
        { code: 'MIT_APURACAO_PENDENTE', detail: expect.stringMatching(/CSLL 2026-T04, IRPJ 2026-T04/) },
      ]);
      await pisCofins(pj, 'M10');
      await passar('2027-01-08');
      expect(await DCTF(pj, '2026-10')).toMatchObject({ state: 'AWAITING_PREREQUISITE', prerequisites: [{ code: 'MIT_CADASTRO_INCOMPLETO' }] });
    }, 60_000);

    // Dono, 23/12/2026: o arquivo que a própria rotina gerou não é entrega; o de uma pessoa e a marcação são.
    const DO_MES = async (pj: Pj) => (await mits(pj)).filter((m) => m.mes === 11);
    const tudo = async (pj: Pj) => [await obrigacoes(pj), await apuracoes(pj), await mits(pj), await prisma.journalEntry.findMany({ where: { userId: pj.id }, orderBy: { id: 'asc' } })];

    it('venda atrasada depois do MIT da rotina: refaz a apuração, troca a provisão e gera o 2º arquivo na mesma passada; depois nada', async () => {
      const pj = await presumida({ PIS_COFINS: '2026-11-20' });
      await receita(pj, '2026-11-10');
      expect(await passar('2026-12-07')).toMatchObject({ failures: 0, confirmed: 1 });
      const [primeiro] = await DO_MES(pj);
      expect(await DCTF(pj)).toMatchObject({ state: 'FILE_GENERATED', sourceId: primeiro.id, notice: expect.not.stringMatching(/importe este/) });

      await receita(pj, '2026-11-20', 10_000_00);
      expect(await passar('2026-12-08')).toMatchObject({ failures: 0, confirmed: 1, files: 1 });
      expect(await vivas(pj)).toEqual(['M11 PIS 71500', 'M11 COFINS 330000']);
      await razaoConfere(pj);
      const [, segundo, ...mais] = await DO_MES(pj);
      expect(mais).toEqual([]);
      expect(await DCTF(pj)).toMatchObject({ state: 'FILE_GENERATED', sourceId: segundo.id, notice: expect.stringMatching(/se você já tinha importado o anterior, importe este/) });

      const antes = await tudo(pj);
      expect(await passar('2026-12-08')).toMatchObject({ failures: 0, confirmed: 0, files: 0 });
      await passar('2026-12-09');
      expect(await tudo(pj)).toEqual(antes);
    }, 90_000);

    it('MIT gerado por uma pessoa: a venda atrasada só avisa', async () => {
      // Sem contador a rotina confirma e não gera; a pessoa completa o cadastro e gera antes da passada seguinte.
      const pj = await novaPj({ PIS_COFINS: '2026-11-20' });
      await receita(pj, '2026-11-10');
      expect(await passar('2026-12-07')).toMatchObject({ failures: 0, confirmed: 1 });
      await cadastro(pj);
      const dela = await getFactory().getMitExportService().gerar(pj.scope, { unitId: pj.unitId, anoCalendario: 2026, mes: 11 });
      await receita(pj, '2026-11-20', 10_000_00);
      expect(await passar('2026-12-08')).toMatchObject({ failures: 0, confirmed: 0, files: 0 });
      expect(await vivas(pj)).toEqual(['M11 PIS 65000', 'M11 COFINS 300000']);
      expect(await oc(pj, 'PIS')).toMatchObject({ notice: AVISO_VALOR_MUDOU_APOS_ENTREGA });
      expect((await DO_MES(pj)).map((m) => m.id)).toEqual([dela.id]);
    }, 90_000);

    it('DCTFWeb marcada como entregue: a venda atrasada só avisa e não sai arquivo novo', async () => {
      const pj = await presumida({ PIS_COFINS: '2026-11-20' });
      await receita(pj, '2026-11-10');
      await passar('2026-12-07');
      await servico().mark(pj.scope, (await DCTF(pj)).id, { unitId: pj.unitId, state: 'COMPLETED', kind: 'FILED' });
      await receita(pj, '2026-11-20', 10_000_00);
      expect(await passar('2026-12-08')).toMatchObject({ failures: 0, confirmed: 0, files: 0 });
      expect(await vivas(pj)).toEqual(['M11 PIS 65000', 'M11 COFINS 300000']);
      expect(await oc(pj, 'PIS')).toMatchObject({ notice: AVISO_VALOR_MUDOU_APOS_MARCACAO });
      expect(await DO_MES(pj)).toHaveLength(1);
      expect(await DCTF(pj)).toMatchObject({ state: 'COMPLETED' });
    }, 90_000);

    it('Simples: a DCTFWeb não tem arquivo nosso e a rotina não escreve nela', async () => {
      const pj = await novaPj({}, { regime: 'SIMPLES' });
      await cadastro(pj);
      await passar('2026-12-02');
      expect(await DCTF(pj)).toMatchObject({ state: 'EXPECTED', version: 0, prerequisites: null });
    }, 60_000);
  });

  describe('item 19 — EFD-Reinf', () => {
    const REINF = (pj: Pj, p = NOV) => oc(pj, 'REINF', p);

    it('sem fato: dispensada, citando a IN; cadastro incompleto é pré-requisito', async () => {
      const semFato = await presumida();
      const [semCnpj, semContato] = [await novaPj(), await novaPj()];
      await cadastro(semCnpj, 'cnpj');
      await cadastro(semContato, 'contador');
      for (const pj of [semCnpj, semContato]) await notaComRetencao(pj);
      await passar('2026-12-02');
      expect(await REINF(semFato)).toMatchObject({ state: 'WAIVED', notice: expect.stringMatching(/IN RFB 2\.043 art\. 4º/), sourceId: null, markedById: null });
      expect(await REINF(semCnpj)).toMatchObject({ state: 'AWAITING_PREREQUISITE', prerequisites: [{ code: 'REINF_SEM_CNPJ_DECLARANTE' }] });
      expect(await REINF(semContato)).toMatchObject({ state: 'AWAITING_PREREQUISITE', prerequisites: [{ code: 'REINF_SEM_CONTATO' }] });
      // A trimestral (lucros isentos) não tem lote próprio: fica como o calendário a deixou.
      expect(await prisma.taxObligationOccurrence.findMany({ where: { userId: semFato.id, obligation: 'REINF', period: { contains: 'T' }, state: { not: 'EXPECTED' } } })).toEqual([]);
      expect(await lotes(semFato)).toEqual([]);
    }, 60_000);

    it('com retenção: 1 lote da plataforma; só gera outro com o lote defasado; transmitido conclui; lote sem fato depois de gerado não é dispensado', async () => {
      const pj = await presumida();
      await notaComRetencao(pj);
      const resumo = await passar('2026-12-02');
      expect([await REINF(pj)]).toMatchObject([{ prerequisites: [] }]);
      expect(resumo).toMatchObject({ failures: 0, files: 1 });
      const [lote] = await lotes(pj);
      expect(lote.geradoPorId).toBe(ATOR_PLATAFORMA);
      expect(await REINF(pj)).toMatchObject({ state: 'FILE_GENERATED', sourceType: 'reinf_batch', sourceId: lote.id });
      const antes = [await obrigacoes(pj), await lotes(pj)];
      await passar('2026-12-03');
      expect([await obrigacoes(pj), await lotes(pj)]).toEqual(antes);

      // Uma origem do lote deixa de ser retenção ativa: é o que o estorno faz com a leitura `defasado`.
      const eventos = (lote.eventos as Array<{ origemIds: string[] }>).map((e) => (e.origemIds.length ? { ...e, origemIds: [...e.origemIds, 'estornada'] } : e));
      await prisma.reinfBatch.update({ where: { id: lote.id }, data: { eventos, createdAt: new Date('2026-12-01T00:00:00.000Z') } });
      expect(await passar('2026-12-04')).toMatchObject({ failures: 0, files: 1 });
      const novo = (await lotes(pj))[1];
      expect(await REINF(pj)).toMatchObject({ state: 'FILE_GENERATED', sourceId: novo.id });

      await prisma.reinfBatch.update({ where: { id: novo.id }, data: { status: 'TRANSMITIDO' } });
      await passar('2026-12-05');
      expect(await REINF(pj)).toMatchObject({ state: 'COMPLETED', sourceType: 'reinf_batch', sourceId: novo.id });
    }, 90_000);
  });

  // Dono, 23/12/2026: retenção lançada depois que a rotina fechou o mês reabre e gera.
  describe('fato que chega depois', () => {
    const REINF = (pj: Pj) => oc(pj, 'REINF', NOV);
    const origens = (lote: { eventos: Prisma.JsonValue }) => (lote.eventos as Array<{ origemIds: string[] }>).flatMap((e) => e.origemIds);
    const fatos = (pj: Pj) => getFactory().getTaxWithholdingReadPort().findMadeForReinfDaPj(pj.id, NOV);

    it('dispensa da rotina: sem fato nada se grava; com o fato volta e gera; a queda no meio se resolve na passada seguinte', async () => {
      const pj = await presumida();
      await passar('2026-12-02');
      const dispensada = await REINF(pj);
      expect(dispensada).toMatchObject({ state: 'WAIVED', markedById: null });
      expect(await passar('2026-12-03')).toMatchObject({ failures: 0, files: 0 });
      expect(await REINF(pj)).toEqual(dispensada);

      await notaComRetencao(pj);
      const original = TaxObligationOccurrenceRepository.prototype.transition;
      const queda = jest.spyOn(TaxObligationOccurrenceRepository.prototype, 'transition').mockImplementation(async function (this: TaxObligationOccurrenceRepository, ...args) {
        if (args[2].to === 'FILE_GENERATED') throw new Error('queda');
        return original.apply(this, args);
      });
      expect(await passar('2026-12-04')).toMatchObject({ failures: 1 });
      // A volta e o arquivo vão na mesma transação: caiu uma, caem as duas.
      expect(await REINF(pj)).toEqual(dispensada);
      queda.mockRestore();
      expect(await passar('2026-12-04')).toMatchObject({ failures: 0, files: 0 });
      const [lote, ...mais] = await lotes(pj);
      expect(mais).toEqual([]);
      expect(await REINF(pj)).toMatchObject({ state: 'FILE_GENERATED', sourceType: 'reinf_batch', sourceId: lote.id, markedById: null });
    }, 90_000);

    it('dispensa de uma pessoa: a rotina não mexe', async () => {
      const pj = await presumida();
      await passar('2026-12-02');
      await prisma.taxObligationOccurrence.update({ where: { id: (await REINF(pj)).id }, data: { markedById: pj.id } });
      const dela = await REINF(pj);
      await notaComRetencao(pj);
      await passar('2026-12-03');
      await servico().processOne(pj.scope, dela.id);
      expect(await REINF(pj)).toEqual(dela);
      expect(await lotes(pj)).toEqual([]);
    }, 90_000);

    it('lote da rotina: a retenção nova gera outro completo, uma vez; o que não entra em lote não gera; transmitido ou aceito não se troca', async () => {
      const pj = await presumida();
      const nota = await fornecedorComRetencao(pj);
      await nota();
      await passar('2026-12-02');
      const [primeiro] = await lotes(pj);

      // IRRF de R$ 1,50: dispensado, é fato ativo que de propósito não entra em lote.
      await nota(10_000);
      expect((await fatos(pj)).filter((l) => l.dispensa !== null).length).toBeGreaterThan(0);
      expect(await passar('2026-12-03')).toMatchObject({ failures: 0, files: 0 });
      expect(await lotes(pj)).toHaveLength(1);

      await nota(200_000);
      expect(await passar('2026-12-04')).toMatchObject({ failures: 0, files: 1 });
      const [, segundo] = await lotes(pj);
      expect(origens(segundo)).toEqual(expect.arrayContaining(origens(primeiro)));
      expect(origens(segundo)).toHaveLength(origens(primeiro).length + 1);
      expect(await REINF(pj)).toMatchObject({ state: 'FILE_GENERATED', sourceId: segundo.id });
      const antes = await REINF(pj);
      expect(await passar('2026-12-05')).toMatchObject({ failures: 0, files: 0 });
      expect([await REINF(pj), (await lotes(pj)).length]).toEqual([antes, 2]);

      for (const status of ['TRANSMITIDO', 'ACEITO']) {
        await prisma.reinfBatch.update({ where: { id: segundo.id }, data: { status } });
        await nota(300_000);
        // Cada situação do lote é vista de uma ocorrência ainda aberta, com o fato novo já lançado.
        await prisma.taxObligationOccurrence.updateMany({ where: { userId: pj.id, obligation: 'REINF', period: NOV }, data: { state: 'FILE_GENERATED' } });
        expect(await passar('2026-12-07')).toMatchObject({ failures: 0, files: 0 });
        expect(await lotes(pj)).toHaveLength(2);
        expect(await REINF(pj)).toMatchObject({ state: 'COMPLETED', sourceId: segundo.id });
      }
    }, 120_000);

    it('lote que uma pessoa gerou antes do fim do mês: a rotina adota; com fato posterior, sai outro', async () => {
      const pj = await presumida();
      const nota = await fornecedorComRetencao(pj);
      await nota();
      naData('2026-11-15T15:00:00.000Z');
      const dela = await getFactory().getReinfService().gerar(pj.scope, { unitId: pj.unitId, competencia: NOV });
      expect(await passar('2026-12-02')).toMatchObject({ failures: 0, files: 0 });
      expect(await REINF(pj)).toMatchObject({ state: 'FILE_GENERATED', sourceId: dela.batchId });
      await nota(200_000, '2026-11-20');
      expect(await passar('2026-12-03')).toMatchObject({ failures: 0, files: 1 });
      const todos = await lotes(pj);
      expect(todos).toHaveLength(2);
      expect((await REINF(pj)).sourceId).not.toBe(dela.batchId);
    }, 90_000);
  });

  // Dono, 23/12/2026: a EFD-Reinf se marca à mão (o envio é pelo portal ou pelo contador, e nada o grava aqui).
  describe('EFD-Reinf marcada como entregue', () => {
    const REINF = (pj: Pj, p = NOV) => oc(pj, 'REINF', p);
    const marcar = async (pj: Pj, id: string, corpo: object) => {
      const dono = await prisma.user.findUniqueOrThrow({ where: { id: pj.id } });
      return request(app).patch(`/api/accounting/tax-obligations/${id}`).set(authHeader(dono as Parameters<typeof authHeader>[0])).send({ unitId: pj.unitId, ...corpo });
    };
    const entregue = { state: 'COMPLETED', kind: 'FILED', receipt: '1.2.3' };
    const auditados = (pj: Pj, eventType: string) => prisma.auditEvent.count({ where: { scopeUserId: pj.id, eventType } });

    it('pela rota: período aberto recusa; terminado aceita, mensal e trimestral, com auditoria; desfazer adota o mesmo lote', async () => {
      const pj = await presumida();
      await (await fornecedorComRetencao(pj))();
      await passar('2026-11-30');
      const mensal = await REINF(pj);
      const trimestral = await REINF(pj, '2026-T04');
      naData('2026-11-30T15:00:00.000Z');
      for (const { id } of [mensal, trimestral]) {
        const r = await marcar(pj, id, entregue);
        expect([r.status, r.body.code]).toEqual([400, 'TAX_OBLIGATION_PERIOD_OPEN']);
      }
      await passar('2026-12-02');
      const [lote] = await lotes(pj);
      await passar('2027-01-04');
      naData('2027-01-04T15:00:00.000Z');
      for (const { id } of [mensal, trimestral]) expect((await marcar(pj, id, entregue)).status).toBe(200);
      expect(await REINF(pj)).toMatchObject({ state: 'COMPLETED', markedById: pj.id, notice: 'Entregue — recibo 1.2.3.' });
      expect(await REINF(pj, '2026-T04')).toMatchObject({ state: 'COMPLETED', markedById: pj.id });
      expect(await auditados(pj, 'fiscal.tax_obligation.marked')).toBe(2);

      await servico().unmark(pj.scope, mensal.id);
      expect(await REINF(pj)).toMatchObject({ state: 'EXPECTED', markedById: null, sourceId: null });
      await passar('2027-01-05');
      expect(await REINF(pj)).toMatchObject({ state: 'FILE_GENERATED', sourceId: lote.id });
      expect((await lotes(pj)).filter((l) => l.competencia === NOV)).toHaveLength(1);
      expect(await auditados(pj, 'fiscal.tax_obligation.unmarked')).toBe(1);
    }, 120_000);

    it('a pessoa dispensa: aceito, e a rotina não mexe', async () => {
      const pj = await presumida();
      const nota = await fornecedorComRetencao(pj);
      await nota();
      await passar('2026-12-02');
      naData('2026-12-02T15:00:00.000Z');
      expect((await marcar(pj, (await REINF(pj)).id, { state: 'WAIVED', kind: 'WAIVED', reason: 'sem movimento' })).status).toBe(200);
      const dela = await REINF(pj);
      await nota(200_000);
      await passar('2026-12-03');
      expect(await REINF(pj)).toEqual(dela);
      expect(await lotes(pj)).toHaveLength(1);
    }, 90_000);

    it('retenção depois de entregue: só um aviso, uma vez; nenhum lote novo', async () => {
      const pj = await presumida();
      const nota = await fornecedorComRetencao(pj);
      await nota();
      await passar('2026-12-02');
      await servico().mark(pj.scope, (await REINF(pj)).id, { unitId: pj.unitId, state: 'COMPLETED', kind: 'FILED', receipt: '1.2.3' });
      const marcada = await REINF(pj);
      await passar('2026-12-03');
      expect(await REINF(pj)).toEqual(marcada);

      await nota(200_000);
      expect(await passar('2026-12-04')).toMatchObject({ failures: 0, files: 0 });
      const avisada = await REINF(pj);
      expect(avisada).toMatchObject({ state: 'COMPLETED', markedById: marcada.markedById, sourceId: marcada.sourceId });
      expect(avisada.notice).toMatch(/^Entregue — recibo 1\.2\.3\.\nDepois de marcada como entregue.*retifique\.$/);
      await passar('2026-12-05');
      await servico().processOne(pj.scope, avisada.id);
      expect(await REINF(pj)).toEqual(avisada);
      expect(await lotes(pj)).toHaveLength(1);
    }, 90_000);

    it('entregue sem lote nenhum no sistema, com fato no mês: nada a comparar, nenhum aviso', async () => {
      const pj = await presumida();
      const nota = await fornecedorComRetencao(pj);
      await passar('2026-11-30');
      await nota();
      // Fora da rotina até a marcação: o período acabou e nenhum lote foi gerado.
      naData('2026-12-02T15:00:00.000Z');
      await servico().mark(pj.scope, (await REINF(pj)).id, { unitId: pj.unitId, state: 'COMPLETED', kind: 'FILED' });
      const marcada = await REINF(pj);
      expect(await passar('2026-12-03')).toMatchObject({ failures: 0, files: 0 });
      expect(await REINF(pj)).toEqual(marcada);
      expect(await lotes(pj)).toEqual([]);
    }, 90_000);
  });

  describe('item 22 — declaração no portal', () => {
    it('depois do ano: aviso do passo humano, uma vez; marcar e desfazer volta ao aviso; nenhum arquivo', async () => {
      const pj = await novaPj({}, { regime: 'SIMPLES' });
      const DEFIS = () => oc(pj, 'DEFIS', '2026');
      await passar('2026-12-31');
      expect(await DEFIS()).toMatchObject({ state: 'EXPECTED' });
      await passar('2027-01-04');
      const linha = await DEFIS();
      expect(linha).toMatchObject({ state: 'AWAITING_HUMAN', notice: expect.stringMatching(/Portal do Simples/), sourceId: null });
      // A ECD não é declaração de portal: quem a gera é outra porta.
      expect(await oc(pj, 'ECD', '2026')).toMatchObject({ state: 'AWAITING_PREREQUISITE', prerequisites: [expect.objectContaining({ code: 'YEAR_NOT_CLOSED' })] });
      await passar('2027-01-05');
      expect(await DEFIS()).toEqual(linha);
      await servico().mark(pj.scope, linha.id, { unitId: pj.unitId, state: 'COMPLETED', kind: 'FILED' });
      await servico().unmark(pj.scope, linha.id);
      expect(await DEFIS()).toMatchObject({ state: 'EXPECTED', notice: null });
      await passar('2027-01-06');
      expect(await DEFIS()).toMatchObject({ state: 'AWAITING_HUMAN', notice: linha.notice });
    }, 60_000);

    it('empresa encerrada em 20/03: DEFIS e ECD aparecem no prazo de situação especial, com a pergunta, e se marcam no dia seguinte ao evento', async () => {
      const pj = await novaPj({}, { regime: 'SIMPLES', encerramentoAtividadeEm: '2026-03-20' });
      await passar('2026-03-20');
      expect(await oc(pj, 'DEFIS', '2026-03-20')).toMatchObject({ state: 'EXPECTED', dueDate: '2026-06-30' });
      await passar('2026-03-21');
      const [defis, ecd] = [await oc(pj, 'DEFIS', '2026-03-20'), await oc(pj, 'ECD', '2026-03-20')];
      expect(defis).toMatchObject({ state: 'AWAITING_HUMAN', notice: expect.stringMatching(/encerrou a atividade em 20\/03\/2026.*Se não, o prazo é 31\/03\/2027.*Portal do Simples/) });
      expect(ecd).toMatchObject({ state: 'EXPECTED', dueDate: '2026-06-30', sourceId: null, notice: expect.stringContaining('que o sistema não gera') });
      for (const { id } of [defis, ecd]) {
        expect(await servico().mark(pj.scope, id, { unitId: pj.unitId, state: 'COMPLETED', kind: 'FILED' })).toMatchObject({ state: 'COMPLETED' });
      }
    }, 60_000);
  });
});
