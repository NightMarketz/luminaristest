/**
 * BE-INCR-CICLO-FISCAL PR-2 (BRIEF item 17b; F-CF-5 b, F-CF-5a a, F-CF-5b a; critério 6) — a provisão estimada do Simples pela
 * rotina e o acerto dela no registro do DAS, com os serviços donos de verdade (pela factory) sobre SQLite real. Toda prova
 * termina no razão: o saldo de "Simples a recolher" por mês.
 *
 * Conta de mão (exemplo do PRE-ADR §7): RBT12 de 12 × R$ 50.000 = R$ 600.000 ⇒ Anexo III a 10,56%. Serviço de R$ 50.000 em
 * novembro ⇒ R$ 5.280,00; mais R$ 10.000 ⇒ R$ 6.336,00. Dia de corte de novembro = 5º dia útil de dezembro: 07/12/2026.
 */
import type { Prisma } from 'generated/prisma';
import prisma from '@/lib/prisma';
import { getFactory } from '@/lib/factory';
import { resolveAccountingScopeInternal } from '@/features/platform/public/resolveAccountingScopeInternal';
import { AccountingPeriodRepository } from '@/features/accounting/repositories/AccountingPeriodRepository';
import { JournalEntryRepository } from '@/features/accounting/repositories/JournalEntryRepository';
import { SimplesApuracaoRepository } from '@/features/accounting/repositories/SimplesApuracaoRepository';
import { TaxObligationOccurrenceRepository } from '@/features/accounting/repositories/TaxObligationOccurrenceRepository';
import { PostingService } from '@/features/accounting/services/PostingService';
import { ATOR_PLATAFORMA } from '@/features/accounting/services/TaxAssessmentRecalcService';
import { pushTestSchema, seedUnit } from '@test/helpers';

const NOV = '2026-11';
const CORTE = '2026-12-07';
const LIGADA = '2026-11-20';
const PASSO = 'Transmita o PGDAS-D até 21/12/2026 e registre o DAS.';
const CALCULADO = 528_000;
type Pj = { id: string; unitId: string; scope: ReturnType<typeof resolveAccountingScopeInternal>; perfilFiscal: string };

const naData = (iso: string) =>
  jest.useFakeTimers({ now: new Date(iso), doNotFake: ['nextTick', 'setImmediate', 'clearImmediate', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'queueMicrotask', 'performance', 'hrtime'] });
/** A rotina no dia `hoje`, com o relógio nele. */
const passar = (hoje: string) => {
  naData(`${hoje}T15:00:00.000Z`);
  return getFactory().getComplianceCycleService().process(hoje);
};

let seq = 0;
async function novaPj(desde: string | null = LIGADA, perfil: Partial<Prisma.CompanyFiscalProfileUncheckedCreateInput> = {}): Promise<Pj> {
  const nome = `simples-est-${(seq += 1)}`;
  const { id } = await prisma.user.create({ data: { name: nome, username: nome, email: `${nome}@test.local`, password: 'x', role: 'USER' } });
  const unitId = `u-${nome}`;
  await seedUnit({ userId: id, id: unitId });
  const scope = resolveAccountingScopeInternal({ userId: id }, unitId);
  await getFactory().getPostingService().ensureChartOfAccounts(scope);
  const conta = async (code: string, nature: string) => (await prisma.account.create({ data: { userId: id, unitId, code, name: code, nature, acceptsEntries: true } })).id;
  for (const year of [2026, 2027]) for (let month = 1; month <= 12; month++) await prisma.accountingPeriod.create({ data: { userId: id, unitId, year, month, status: 'OPEN', openedAt: new Date() } });
  await prisma.companyFiscalProfile.create({
    data: { userId: id, anoCalendario: 2026, regime: 'SIMPLES', ...(desde ? { complianceAutoConfirmFamilies: ['SIMPLES'], complianceAutoConfirmSince: { SIMPLES: desde } } : {}), ...perfil },
  });
  const { id: perfilFiscal } = await prisma.fiscalProfile.create({
    data: { userId: id, unitId, regimeTributario: 'SIMPLES', pisCofinsRegime: 'SIMPLES', simplesDasDeducaoAccountId: await conta('3.6.3', 'Revenue'), simplesRecolherAccountId: await conta('2.1.9', 'Liability') },
  });
  await prisma.simplesHistoricoMensal.createMany({
    data: Array.from({ length: 12 }, (_, i) => ({ userId: id, unitId, competencia: new Date(Date.UTC(2025, 10 + i, 1)).toISOString().slice(0, 7), receitaBrutaCents: 5_000_000n, createdById: id, updatedById: id })),
  });
  return { id, unitId, scope, perfilFiscal };
}

/** A receita no razão e no subrazão, como a ponte da venda deixa. */
async function servico({ id, unitId, scope }: Pj, cents = 5_000_000, dia = '2026-11-10'): Promise<string> {
  const saleId = `est-${(seq += 1)}`;
  await prisma.receitaFiscalLinha.create({
    data: { userId: id, unitId, competencia: dia.slice(0, 7), dia, saleId, itemRef: saleId, natureza: 'SERVICO', cTribNac: '060101', receitaCents: BigInt(cents), excluir: [] },
  });
  const [caixa, receita] = cents > 0 ? ['1.1.1.02', '3.1'] : ['3.1', '1.1.1.02'];
  const valor = Math.abs(cents);
  await getFactory().getPostingService().postEntry(scope, {
    unitId, date: dia, sourceType: 'manual', description: 'Serviço',
    lines: [{ accountCode: caixa, debitCents: valor, creditCents: 0 }, { accountCode: receita, debitCents: 0, creditCents: valor }],
  });
  return saleId;
}
/** O registro como a rota o faz, com a confirmação do ISS retido antes do DAS. */
const das = ({ scope, unitId }: Pj, numeroDocumento: string, valorCents: number, competencia = NOV, vencimento = '2026-12-21') => {
  const input = { unitId, numeroDocumento, valorCents, vencimento };
  return getFactory().getSimplesApuracaoService().registrarDas(scope, competencia, input, () => getFactory().getSimplesIssRetidoService().confirmarAntesDoDas(scope, competencia, input));
};
const pendente = async (pj: Pj, numero: string, valor: number) => (await das(pj, numero, valor)).dasOficial!.provisaoPendente;
const periodo = ({ id }: Pj, mes: string, status: 'OPEN' | 'SOFT_CLOSED' | 'HARD_CLOSED') =>
  prisma.accountingPeriod.updateMany({ where: { userId: id, year: Number(mes.slice(0, 4)), month: Number(mes.slice(5, 7)) }, data: { status, ...(status === 'OPEN' ? {} : { closedAt: new Date() }) } });
const motivo = async ({ scope }: Pj) => (await getFactory().getSimplesApuracaoService().obter(scope, NOV)).dasOficial!.provisaoPendenteMotivo;
const REABRA = 'O período 11/2026 não está aberto na contabilidade: reabra-o para lançar a provisão.';
const JA_PODE = 'A provisão já pode ser lançada: registre o DAS de novo, com o mesmo número e valor.';
const oc = ({ id }: Pj) => prisma.taxObligationOccurrence.findFirstOrThrow({ where: { userId: id, obligation: 'DAS', period: NOV } });

/** O razão: "Simples a recolher" por mês (credor positivo), somadas todas as partidas; mês zerado fica de fora. */
async function aRecolher(pj: Pj): Promise<Record<string, number>> {
  const saldo = async (code: string) => {
    const out: Record<string, number> = {};
    for (const p of await prisma.posting.findMany({ where: { userId: pj.id, account: { code } }, include: { entry: true } })) {
      const mes = p.entry.date.toISOString().slice(0, 7);
      out[mes] = (out[mes] ?? 0) + Number(p.creditCents - p.debitCents);
    }
    return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== 0).sort());
  };
  const recolher = await saldo('2.1.9');
  const deducao = await saldo('3.6.3');
  expect(deducao).toEqual(Object.fromEntries(Object.entries(recolher).map(([mes, v]) => [mes, -v])));
  return recolher;
}
const lancamentos = ({ id }: Pj) => prisma.journalEntry.findMany({ where: { userId: id, sourceType: { startsWith: 'simples.das.provision' } }, include: { postings: true }, orderBy: { entryNumber: 'asc' } });
/** "estimate v1 528000 2026-11-30", só os vivos. */
const vivos = async (pj: Pj) =>
  (await lancamentos(pj))
    .filter((e) => e.reversedById === null)
    .map((e) => `${{ 'simples.das.provision': 'oficial', 'simples.das.provision.estimate': `estimada ${e.sourceId!.split(':')[1]}`, 'simples.das.provision.adjust': 'ajuste' }[e.sourceType]} ${e.date.toISOString().slice(0, 10)}`)
    .sort();
/** Tudo o que a rotina e o registro poderiam escrever, linha inteira. */
const foto = async ({ id }: Pj) => ({
  ocorrencias: await prisma.taxObligationOccurrence.findMany({ where: { userId: id }, orderBy: { id: 'asc' } }),
  apuracoes: await prisma.simplesApuracao.findMany({ where: { userId: id }, orderBy: { id: 'asc' } }),
  lancamentos: await prisma.journalEntry.findMany({ where: { userId: id }, include: { postings: true }, orderBy: { id: 'asc' } }),
  auditoria: await prisma.auditEvent.count({ where: { scopeUserId: id } }),
});
/** A PJ com a estimada de novembro já lançada (R$ 5.280,00). */
async function comEstimada(): Promise<Pj> {
  const pj = await novaPj();
  await servico(pj);
  expect(await passar(CORTE)).toMatchObject({ failures: 0 });
  expect(await aRecolher(pj)).toEqual({ [NOV]: CALCULADO });
  return pj;
}
/** Falha uma vez na chamada `n` a `metodo`, antes de ela escrever. */
function cai<T extends object>(alvo: T, metodo: keyof T & string, quando: (...args: never[]) => boolean): jest.SpyInstance {
  if (jest.isMockFunction(alvo[metodo])) alvo[metodo].mockRestore();
  const original = alvo[metodo] as (...args: never[]) => unknown;
  let caiu = false;
  return jest.spyOn(alvo as never, metodo as never).mockImplementation(function (this: unknown, ...args: never[]) {
    if (!caiu && quando(...args)) {
      caiu = true;
      return Promise.reject(new Error('queda simulada'));
    }
    return original.apply(this, args);
  } as never);
}
/** Em volta da chamada que `quando` escolhe, uma vez: `antes` de ela escrever e `depois`. */
function noMeio(quando: (scope: never, input: never) => boolean, antes: () => Promise<unknown>, depois?: () => Promise<unknown>): void {
  const original = PostingService.prototype.postEntry;
  let feito = false;
  jest.spyOn(PostingService.prototype, 'postEntry').mockImplementation(async function (this: PostingService, scope, input) {
    const agora = !feito && quando(scope as never, input as never);
    if (agora) feito = true;
    if (agora) await antes();
    const entry = await original.call(this, scope, input);
    if (agora) await depois?.();
    return entry;
  });
}
const doTipo = (sourceType: string) => (_scope: never, input: never) => (input as { sourceType?: string }).sourceType === sourceType;
const ESTIMADA = 'simples.das.provision.estimate';
const OFICIAL = 'simples.das.provision';
const AJUSTE = 'simples.das.provision.adjust';

describe('CICLO-FISCAL item 17b — a provisão estimada do Simples', () => {
  beforeAll(() => pushTestSchema(), 120_000);
  afterEach(async () => {
    jest.useRealTimers();
    jest.restoreAllMocks();
    // A rotina varre toda PJ com perfil ou ocorrência aberta: a do teste anterior sai da frente.
    await prisma.taxObligationOccurrence.deleteMany();
    await prisma.companyFiscalProfile.deleteMany();
  });
  afterAll(() => prisma.$disconnect());

  describe('a rotina lança a estimada', () => {
    it('no dia de corte, sem HTTP, no último dia da competência e pelo valor calculado; antes dele, nada; a 2ª passada não escreve', async () => {
      const pj = await novaPj();
      await servico(pj);
      await passar('2026-12-04');
      expect([await oc(pj), await lancamentos(pj)]).toMatchObject([{ state: 'AWAITING_HUMAN', notice: PASSO }, []]);

      expect(await passar(CORTE)).toMatchObject({ failures: 0 });
      const { id } = await oc(pj);
      const [estimada, ...resto] = await lancamentos(pj);
      expect(resto).toEqual([]);
      expect(estimada).toMatchObject({ sourceType: ESTIMADA, sourceId: `${id}:v1`, status: 'Posted', createdById: ATOR_PLATAFORMA });
      expect(await aRecolher(pj)).toEqual({ [NOV]: CALCULADO });
      expect(await vivos(pj)).toEqual(['estimada v1 2026-11-30']);
      expect(await oc(pj)).toMatchObject({ state: 'AWAITING_HUMAN', notice: PASSO, preview: { taxes: { DAS: { dueCents: String(CALCULADO) } } } });

      const antes = await foto(pj);
      await passar(CORTE);
      await passar('2026-12-08');
      expect(await foto(pj)).toEqual(antes);
    }, 60_000);

    it('sem a família na política, ou ligada no dia de corte: nenhuma estimada', async () => {
      const [fora, tarde] = [await novaPj(null), await novaPj(CORTE)];
      for (const pj of [fora, tarde]) await servico(pj);
      await passar('2026-12-10');
      for (const pj of [fora, tarde]) {
        expect(await lancamentos(pj)).toEqual([]);
        expect(await oc(pj)).toMatchObject({ state: 'AWAITING_HUMAN', notice: PASSO });
      }
    }, 60_000);

    it('o aviso que trava a confirmação e a venda que não chegou à contabilidade travam a estimada; saiu a trava, lança', async () => {
      const [semRbt12, comVenda] = [await novaPj(), await novaPj()];
      for (const pj of [semRbt12, comVenda]) await servico(pj);
      const furo = { userId_unitId_competencia: { userId: semRbt12.id, unitId: semRbt12.unitId, competencia: '2026-03' } };
      const mes = await prisma.simplesHistoricoMensal.delete({ where: furo });
      const pendencia = await prisma.reconcilePendingItem.create({ data: { userId: comVenda.id, unitId: comVenda.unitId, sourceType: 'sale.finalized', sourceId: 'x', reasonCode: 'FAILED', reasonDetail: 'x', firstSeenAt: new Date('2026-12-01') } });
      await passar(CORTE);
      expect(await oc(semRbt12)).toMatchObject({ preview: { notices: expect.arrayContaining([expect.objectContaining({ code: 'RBT12_INCOMPLETO', blocking: true })]) } });
      expect(await oc(comVenda)).toMatchObject({ prerequisites: [expect.objectContaining({ code: 'PENDING_SALES' })] });
      for (const pj of [semRbt12, comVenda]) expect(await lancamentos(pj)).toEqual([]);

      await prisma.simplesHistoricoMensal.create({ data: mes });
      await prisma.reconcilePendingItem.delete({ where: { id: pendencia.id } });
      await passar('2026-12-08');
      for (const pj of [semRbt12, comVenda]) expect(await aRecolher(pj)).toEqual({ [NOV]: CALCULADO });
    }, 60_000);

    it('a prévia mudou antes do DAS: a v1 é estornada e a v2 fica viva', async () => {
      const pj = await comEstimada();
      await servico(pj, 1_000_000);
      await passar('2026-12-08');
      expect(await vivos(pj)).toEqual(['estimada v2 2026-11-30']);
      expect(await aRecolher(pj)).toEqual({ [NOV]: 633_600 });
    }, 60_000);

    it('a prévia que nasce zero não lança; a que vai a zero estorna a estimada; se a receita volta, a v2', async () => {
      const vazia = await novaPj();
      const pj = await comEstimada();
      expect(await lancamentos(vazia)).toEqual([]);

      await servico(pj, -5_000_000);
      await passar('2026-12-08');
      expect(await oc(pj)).toMatchObject({ preview: { taxes: { DAS: { dueCents: '0' } } } });
      expect([await vivos(pj), await aRecolher(pj)]).toEqual([[], {}]);
      const antes = await foto(pj);
      await passar('2026-12-09');
      expect(await foto(pj)).toEqual(antes);

      await servico(pj, 1_000_000);
      await passar('2026-12-10');
      expect(await vivos(pj)).toEqual(['estimada v2 2026-11-30']);
      expect(await aRecolher(pj)).toEqual({ [NOV]: 105_600 });
    }, 60_000);

    it('com a competência fechada não lança, e diz; a estimada que já estava viva fica como está', async () => {
      const [sem, com] = [await novaPj(), await comEstimada()];
      await servico(sem);
      await servico(com, 1_000_000);
      for (const pj of [sem, com]) await periodo(pj, NOV, 'SOFT_CLOSED');
      expect(await passar('2026-12-08')).toMatchObject({ failures: 0 });
      expect([await lancamentos(sem), (await oc(sem)).notice]).toEqual([[], `${PASSO} Sem provisão estimada: o período está fechado.`]);
      expect([await vivos(com), (await oc(com)).notice]).toEqual([['estimada v1 2026-11-30'], PASSO]);
    }, 60_000);

    it('sem as contas da provisão: diz o que falta e lança quando elas aparecem', async () => {
      const pj = await novaPj();
      await servico(pj);
      const { simplesRecolherAccountId } = await prisma.fiscalProfile.findUniqueOrThrow({ where: { id: pj.perfilFiscal } });
      await prisma.fiscalProfile.update({ where: { id: pj.perfilFiscal }, data: { simplesRecolherAccountId: null } });
      expect(await passar(CORTE)).toMatchObject({ failures: 0 });
      expect([await lancamentos(pj), (await oc(pj)).notice]).toEqual([[], `${PASSO} Provisão pendente: Conta de Simples Nacional a recolher não configurada no perfil fiscal da unidade.`]);
      await prisma.fiscalProfile.update({ where: { id: pj.perfilFiscal }, data: { simplesRecolherAccountId } });
      await passar('2026-12-08');
      expect([await aRecolher(pj), (await oc(pj)).notice]).toEqual([{ [NOV]: CALCULADO }, PASSO]);
    }, 60_000);

    it('estornada à mão, a estimada não volta; o DAS lança a oficial', async () => {
      const pj = await comEstimada();
      const [estimada] = await lancamentos(pj);
      await getFactory().getPostingService().reverseEntry(pj.scope, { unitId: pj.unitId, lancamentoId: estimada.id, reversalPostingDate: '2026-11-30', reason: 'conferência' });
      await passar('2026-12-08');
      expect([await vivos(pj), (await oc(pj)).notice]).toEqual([[], `${PASSO} Provisão pendente: A provisão estimada de 11/2026 foi estornada à mão: a rotina não lança outra.`]);
      expect(await pendente(pj, 'DAS-1', 530_000)).toBe(false);
      expect(await aRecolher(pj)).toEqual({ [NOV]: 530_000 });
    }, 60_000);

    it('no regime de caixa, pela receita recebida', async () => {
      const caixa = await novaPj(LIGADA, { simplesRegimeApuracao: 'CAIXA', simplesCaixaPrazoCartaoDebitoDias: 1, simplesCaixaPrazoCartaoCreditoDias: 30 });
      const saleId = await servico(caixa);
      await prisma.receitaFiscalRecebimento.create({
        data: { userId: caixa.id, unitId: caixa.unitId, saleId, dia: '2026-11-12', competenciaCaixa: NOV, valorCents: 1_000_000n, meio: 'Pix', origem: 'SALE_SETTLED' },
      });
      await passar(CORTE);
      expect(await aRecolher(caixa)).toEqual({ [NOV]: 105_600 });
      expect(await das(caixa, 'DAS-1', 105_600)).toMatchObject({ regimeApuracao: 'CAIXA', dasOficial: { provisaoPendente: false } });
      expect([await vivos(caixa), await aRecolher(caixa)]).toEqual([['oficial 2026-11-30'], { [NOV]: 105_600 }]);
    }, 60_000);

    it('MEI: a prévia é o valor fixo, sem estimada; sem o cadastro dele falta algo, e não é falha; o DAS registrado conclui e provisiona', async () => {
      const mei = await novaPj(LIGADA, { regime: 'MEI' });
      const perfil = (data: Prisma.CompanyFiscalProfileUpdateManyMutationInput) => prisma.companyFiscalProfile.updateMany({ where: { userId: mei.id }, data });
      const faltando = async (detail: string) => {
        expect(await passar(CORTE)).toMatchObject({ failures: 0 });
        expect(await oc(mei)).toMatchObject({ state: 'AWAITING_PREREQUISITE', dueDate: '2026-12-21', prerequisites: [{ code: 'MEI_CADASTRO_INCOMPLETO', detail: expect.stringContaining(detail) }] });
      };
      await faltando('contribuinte de ICMS e de ISS');
      await perfil({ meiContribuinteIcms: true, meiContribuinteIss: true });
      await faltando('as ocupações do MEI');
      await perfil({ meiOcupacoes: ['A-0002'] });
      expect(await passar(CORTE)).toMatchObject({ failures: 0 });
      expect(await oc(mei)).toMatchObject({
        state: 'AWAITING_HUMAN', prerequisites: [], notice: 'Emita a guia do MEI no PGMEI, pague até 21/12/2026 e registre o DAS.',
        preview: { taxes: { DAS: { baseCents: null, dueCents: '8705', payableCents: '8705' } } },
      });
      expect(await lancamentos(mei)).toEqual([]);

      expect(await pendente(mei, 'DAS-MEI', 8_705)).toBe(false);
      expect(await passar(CORTE)).toMatchObject({ failures: 0 });
      expect([(await oc(mei)).state, await vivos(mei), await aRecolher(mei)]).toEqual(['COMPLETED', ['oficial 2026-11-30'], { [NOV]: 8_705 }]);
    }, 60_000);
  });

  describe('a empresa saiu do Simples', () => {
    // Só o razão é olhado aqui: as famílias do regime novo pedem um perfil que esta PJ não tem.
    const regime = ({ id }: Pj, para: string, familias: string[] = ['SIMPLES']) =>
      prisma.companyFiscalProfile.updateMany({ where: { userId: id, anoCalendario: 2026 }, data: { regime: para, complianceAutoConfirmFamilies: familias } });

    it('saiu do Simples: a rotina estorna a estimada, mesmo desligada; de volta ao Simples, lança outra', async () => {
      const pj = await comEstimada();
      await regime(pj, 'PRESUMIDO', []);
      await passar('2026-12-08');
      expect([await vivos(pj), await aRecolher(pj)]).toEqual([[], {}]);
      expect((await lancamentos(pj)).map((e) => e.createdById)).toEqual([ATOR_PLATAFORMA]);
      const antes = (await foto(pj)).lancamentos;
      await passar('2026-12-09');
      expect((await foto(pj)).lancamentos).toEqual(antes);

      await regime(pj, 'SIMPLES');
      await passar('2026-12-10');
      expect([await vivos(pj), await aRecolher(pj)]).toEqual([['estimada v2 2026-11-30'], { [NOV]: CALCULADO }]);
    }, 60_000);

    it('o regime muda depois do último prazo do ano: a rotina volta ao ano vencido e estorna a estimada', async () => {
      const pj = await comEstimada();
      // Setembro: vencido também o último prazo do Presumido (a ECF, em julho), que manteria 2026 aberto por si só.
      await passar('2027-09-10');
      const antes = await foto(pj);
      await passar('2027-09-11'); // nada mudou em 2026: a rotina não o abre
      expect(await foto(pj)).toEqual(antes);
      expect(await vivos(pj)).toEqual(['estimada v1 2026-11-30']);

      await regime(pj, 'PRESUMIDO', []);
      // O banco carimba com o relógio de verdade, que está antes da última olhada simulada.
      await prisma.companyFiscalProfile.updateMany({ where: { userId: pj.id, anoCalendario: 2026 }, data: { updatedAt: new Date('2027-09-11T18:00:00.000Z') } });
      await passar('2027-09-12');
      expect([await vivos(pj), await aRecolher(pj)]).toEqual([[], {}]);
    }, 60_000);

    it('virou MEI: o DAS continua no calendário, mas o MEI não tem estimada, e a rotina estorna a do Simples uma vez só', async () => {
      const pj = await comEstimada();
      await prisma.companyFiscalProfile.updateMany({ where: { userId: pj.id }, data: { regime: 'MEI', meiContribuinteIcms: true, meiContribuinteIss: true, meiOcupacoes: ['A-0002'] } });
      expect(await passar('2026-12-08')).toMatchObject({ failures: 0 });
      expect([await vivos(pj), await aRecolher(pj)]).toEqual([[], {}]);
      expect(await oc(pj)).toMatchObject({ state: 'AWAITING_HUMAN', dueRuleParameterId: 'prz-das-mensal-mei', preview: { taxes: { DAS: { dueCents: '8705' } } }, notice: expect.stringContaining('PGMEI') });
      const antes = await foto(pj);
      await passar('2026-12-09');
      expect((await foto(pj)).lancamentos).toEqual(antes.lancamentos);
    }, 60_000);

    it('com a competência fechada, o estorno vai ao 1º período aberto; a queda no meio se completa na passada seguinte', async () => {
      const pj = await comEstimada();
      await periodo(pj, NOV, 'SOFT_CLOSED');
      await regime(pj, 'PRESUMIDO');
      const reverseEntry = jest.spyOn(PostingService.prototype, 'reverseEntry').mockRejectedValueOnce(new Error('queda simulada'));
      await passar('2026-12-08');
      expect(reverseEntry).toHaveBeenCalledTimes(1);
      expect(await vivos(pj)).toEqual(['estimada v1 2026-11-30']);
      await passar('2026-12-09');
      expect([await vivos(pj), await aRecolher(pj)]).toEqual([[], { [NOV]: CALCULADO, '2026-12': -CALCULADO }]);
    }, 60_000);

    it('com o DAS já registrado, a estimada e o ajuste ficam', async () => {
      const pj = await comEstimada();
      await periodo(pj, NOV, 'SOFT_CLOSED');
      naData('2026-12-15T15:00:00.000Z');
      expect(await pendente(pj, 'DAS-1', 530_000)).toBe(false);
      const antes = (await foto(pj)).lancamentos;
      await prisma.taxObligationOccurrence.updateMany({ where: { userId: pj.id, obligation: 'DAS', period: NOV }, data: { deletedAt: new Date() } });
      await regime(pj, 'PRESUMIDO');
      await passar('2026-12-16');
      expect((await foto(pj)).lancamentos).toEqual(antes);
    }, 60_000);
  });

  describe('o DAS chegou', () => {
    it('DAS com a competência aberta: a estimada é estornada e só a oficial fica viva; repetir o registro não escreve nada', async () => {
      const pj = await comEstimada();
      expect(await pendente(pj, 'DAS-1', 530_000)).toBe(false);
      expect(await vivos(pj)).toEqual(['oficial 2026-11-30']);
      expect(await aRecolher(pj)).toEqual({ [NOV]: 530_000 });
      await passar('2026-12-08');
      expect(await oc(pj)).toMatchObject({ state: 'COMPLETED', sourceType: 'simples_apuracao', notice: null });

      const antes = await foto(pj);
      await das(pj, 'DAS-1', 530_000);
      await passar('2026-12-09');
      expect(await foto(pj)).toEqual(antes);
    }, 60_000);

    it.each([
      ['maior', 530_000, { [NOV]: CALCULADO, '2026-12': 2_000 }, ['ajuste 2026-12-15', 'estimada v1 2026-11-30']],
      ['menor', 500_000, { [NOV]: CALCULADO, '2026-12': -28_000 }, ['ajuste 2026-12-15', 'estimada v1 2026-11-30']],
      ['igual', CALCULADO, { [NOV]: CALCULADO }, ['estimada v1 2026-11-30']],
    ])('DAS com a competência fechada: a estimada fica e a diferença, com sinal, vai ao 1º período aberto (oficial %s)', async (_caso, oficial, saldo, vivosEsperados) => {
      const pj = await comEstimada();
      await periodo(pj, NOV, 'SOFT_CLOSED');
      naData('2026-12-15T15:00:00.000Z');
      expect(await pendente(pj, 'DAS-1', oficial)).toBe(false);
      expect([await vivos(pj), await aRecolher(pj)]).toEqual([vivosEsperados, saldo]);
      const { id } = await prisma.simplesApuracao.findFirstOrThrow({ where: { userId: pj.id } });
      for (const ajuste of (await lancamentos(pj)).filter((e) => e.sourceType === AJUSTE)) {
        expect(ajuste).toMatchObject({ sourceId: id, description: expect.stringContaining('competência 2026-11') });
      }

      await passar('2026-12-16');
      const antes = await foto(pj);
      expect(antes.ocorrencias.find((o) => o.period === NOV && o.obligation === 'DAS')).toMatchObject({ state: 'COMPLETED', notice: null });
      await das(pj, 'DAS-1', oficial);
      await passar('2026-12-17');
      expect(await foto(pj)).toEqual(antes);
    }, 60_000);

    it('o ajuste entra no 1º período aberto depois da competência, e não no de hoje', async () => {
      const pj = await comEstimada();
      for (const mes of [NOV, '2026-12']) await periodo(pj, mes, 'SOFT_CLOSED');
      naData('2026-12-15T15:00:00.000Z');
      await das(pj, 'DAS-1', 530_000);
      expect(await vivos(pj)).toEqual(['ajuste 2027-01-01', 'estimada v1 2026-11-30']);
      naData('2027-02-10T15:00:00.000Z');
      const outra = await comEstimada();
      await periodo(outra, NOV, 'SOFT_CLOSED');
      naData('2027-02-10T15:00:00.000Z');
      await das(outra, 'DAS-1', 530_000);
      expect(await vivos(outra)).toEqual(['ajuste 2026-12-31', 'estimada v1 2026-11-30']);
      for (const p of [pj, outra]) expect(Object.values(await aRecolher(p)).reduce((a, b) => a + b, 0)).toBe(530_000);
    }, 60_000);

    it('DAS retificado com a competência aberta: só a última oficial fica viva', async () => {
      const pj = await comEstimada();
      for (const [numero, valor] of [['DAS-1', 530_000], ['DAS-2', 510_000], ['DAS-3', 540_000]] as const) expect(await pendente(pj, numero, valor)).toBe(false);
      expect([await vivos(pj), await aRecolher(pj)]).toEqual([['oficial 2026-11-30'], { [NOV]: 540_000 }]);
    }, 60_000);

    it('DAS retificado com a competência fechada e um ajuste já lançado: estimada + ajuste vivo = último oficial', async () => {
      const pj = await comEstimada();
      await periodo(pj, NOV, 'SOFT_CLOSED');
      naData('2026-12-15T15:00:00.000Z');
      await das(pj, 'DAS-1', 530_000);
      expect(await pendente(pj, 'DAS-2', 510_000)).toBe(false);
      expect([await vivos(pj), await aRecolher(pj)]).toEqual([['ajuste 2026-12-15', 'estimada v1 2026-11-30'], { [NOV]: CALCULADO, '2026-12': -18_000 }]);

      // O período do ajuste anterior também fechou: o estorno dele e o novo ajuste vão ao aberto seguinte.
      await periodo(pj, '2026-12', 'SOFT_CLOSED');
      naData('2027-01-10T15:00:00.000Z');
      expect(await pendente(pj, 'DAS-3', 540_000)).toBe(false);
      expect([await vivos(pj), await aRecolher(pj)]).toEqual([['ajuste 2027-01-10', 'estimada v1 2026-11-30'], { [NOV]: CALCULADO, '2026-12': -18_000, '2027-01': 30_000 }]);

      // De volta ao valor estimado: o ajuste sai e nenhum entra.
      expect(await pendente(pj, 'DAS-4', CALCULADO)).toBe(false);
      expect(await vivos(pj)).toEqual(['estimada v1 2026-11-30']);
      expect(await aRecolher(pj)).toEqual({ [NOV]: CALCULADO, '2026-12': -18_000, '2027-01': 18_000 });
    }, 60_000);

    it('a competência reabre depois do ajuste: nada muda até outro DAS, que deixa só a oficial na competência', async () => {
      const pj = await comEstimada();
      await periodo(pj, NOV, 'SOFT_CLOSED');
      naData('2026-12-15T15:00:00.000Z');
      await das(pj, 'DAS-1', 530_000);
      await passar('2026-12-16');
      await periodo(pj, NOV, 'OPEN');
      const antes = await foto(pj);
      await das(pj, 'DAS-1', 530_000);
      await passar('2026-12-17');
      expect(await foto(pj)).toEqual(antes);
      expect(await pendente(pj, 'DAS-2', 510_000)).toBe(false);
      expect([await vivos(pj), await aRecolher(pj)]).toEqual([['oficial 2026-11-30'], { [NOV]: 510_000 }]);
    }, 60_000);

    it('fechou e reabriu antes do DAS: estorna a estimada e lança a oficial, como na aberta', async () => {
      const pj = await comEstimada();
      await periodo(pj, NOV, 'SOFT_CLOSED');
      await periodo(pj, NOV, 'OPEN');
      expect(await pendente(pj, 'DAS-1', 530_000)).toBe(false);
      expect([await vivos(pj), await aRecolher(pj)]).toEqual([['oficial 2026-11-30'], { [NOV]: 530_000 }]);
    }, 60_000);

    it('nenhum período aberto para o ajuste: o DAS fica, a estimada fica, o aviso diz o que falta e a passada seguinte completa', async () => {
      const pj = await comEstimada();
      await prisma.accountingPeriod.updateMany({ where: { userId: pj.id }, data: { status: 'SOFT_CLOSED' } });
      expect(await pendente(pj, 'DAS-1', 530_000)).toBe(true);
      expect(await aRecolher(pj)).toEqual({ [NOV]: CALCULADO });
      await passar('2026-12-08');
      expect(await oc(pj)).toMatchObject({ state: 'COMPLETED', notice: 'Provisão pendente: Nenhum período contábil aberto a partir de 11/2026 para acertar a provisão do DAS: abra um.' });
      const antes = await foto(pj);
      await passar('2026-12-09');
      expect(await foto(pj)).toEqual(antes);

      await periodo(pj, '2026-12', 'OPEN');
      expect(await passar('2026-12-10')).toMatchObject({ failures: 0, completed: 0 });
      expect([await vivos(pj), await aRecolher(pj)]).toEqual([['ajuste 2026-12-10', 'estimada v1 2026-11-30'], { [NOV]: CALCULADO, '2026-12': 2_000 }]);
      expect(await oc(pj)).toMatchObject({ state: 'COMPLETED', notice: null });
    }, 60_000);

    it('competência fechada sem estimada viva: a retificação espera reabrir, como antes do item 17b', async () => {
      const pj = await comEstimada();
      await das(pj, 'DAS-1', 530_000);
      await periodo(pj, NOV, 'SOFT_CLOSED');
      expect(await pendente(pj, 'DAS-2', 510_000)).toBe(true);
      await passar('2026-12-08');
      expect((await oc(pj)).notice).toBe('Reabra o período para lançar a provisão.');
      expect(await aRecolher(pj)).toEqual({ [NOV]: 530_000 });
      expect(await motivo(pj)).toBe(REABRA);
      await periodo(pj, NOV, 'OPEN');
      expect(await motivo(pj)).toBe(JA_PODE);
      await passar('2026-12-09');
      expect([await vivos(pj), await aRecolher(pj), (await oc(pj)).notice]).toEqual([['oficial 2026-11-30'], { [NOV]: 510_000 }, null]);
    }, 60_000);

    it('sem as contas da provisão: o motivo diz a que falta, também para quem só lê', async () => {
      const pj = await novaPj(null);
      await servico(pj);
      const { simplesRecolherAccountId } = await prisma.fiscalProfile.findUniqueOrThrow({ where: { id: pj.perfilFiscal } });
      await prisma.fiscalProfile.update({ where: { id: pj.perfilFiscal }, data: { simplesRecolherAccountId: null } });
      expect(await pendente(pj, 'DAS-1', 530_000)).toBe(true);
      const leitor: Pj['scope'] = { ...pj.scope, access: { membershipId: 'm', roleKeys: [], capabilities: new Set(['fiscal.read']), tableGrants: new Map(), unitIds: null } };
      for (const scope of [pj.scope, leitor]) expect(await motivo({ ...pj, scope })).toBe('Conta de Simples Nacional a recolher não configurada no perfil fiscal da unidade.');
      await prisma.fiscalProfile.update({ where: { id: pj.perfilFiscal }, data: { simplesRecolherAccountId } });
      const antes = await foto(pj);
      expect(await motivo(pj)).toBe(JA_PODE);
      expect(await motivo({ ...pj, scope: leitor })).toMatch(/^A provisão já pode ser lançada, mas o seu acesso não lança na contabilidade/);
      expect(await foto(pj)).toEqual(antes);
    }, 60_000);

    it('a oficial não pode entrar: a estimada não é estornada, e a repetição completa', async () => {
      const pj = await comEstimada();
      // A conta existe, mas virou sintética: só a conferência do lançamento inteiro pega.
      const contaAceita = (acceptsEntries: boolean) => prisma.account.updateMany({ where: { userId: pj.id, code: '2.1.9' }, data: { acceptsEntries } });
      await contaAceita(false);
      expect(await pendente(pj, 'DAS-1', 530_000)).toBe(true);
      expect([await vivos(pj), await aRecolher(pj)]).toEqual([['estimada v1 2026-11-30'], { [NOV]: CALCULADO }]);
      await contaAceita(true);
      expect(await pendente(pj, 'DAS-1', 530_000)).toBe(false);
      expect([await vivos(pj), await aRecolher(pj)]).toEqual([['oficial 2026-11-30'], { [NOV]: 530_000 }]);
    }, 60_000);

    it('a empresa virou MEI depois da estimada: o DAS do MEI a estorna e provisiona o valor dele', async () => {
      const pj = await comEstimada();
      await prisma.companyFiscalProfile.updateMany({ where: { userId: pj.id }, data: { regime: 'MEI', meiContribuinteIcms: true, meiContribuinteIss: true, meiOcupacoes: ['A-0002'] } });
      expect(await das(pj, 'DAS-MEI', 8_705)).toMatchObject({ regime: 'MEI', dasOficial: { provisaoPendente: false } });
      expect([await vivos(pj), await aRecolher(pj)]).toEqual([['oficial 2026-11-30'], { [NOV]: 8_705 }]);
    }, 60_000);

    it('com a família desligada, o registro do DAS acerta a estimada do mesmo jeito', async () => {
      const pj = await comEstimada();
      await prisma.companyFiscalProfile.updateMany({ where: { userId: pj.id }, data: { complianceAutoConfirmFamilies: [] } });
      expect(await pendente(pj, 'DAS-1', 530_000)).toBe(false);
      expect([await vivos(pj), await aRecolher(pj)]).toEqual([['oficial 2026-11-30'], { [NOV]: 530_000 }]);
    }, 60_000);
  });

  describe('sem estimada e com a competência fechada em definitivo (dono, 23/12/2026)', () => {
    /** Serviço de novembro, sem a rotina, e novembro fechado para sempre; a pessoa está em 15/12. */
    async function definitiva(perfil?: { desde: string }): Promise<Pj> {
      const pj = await novaPj(perfil?.desde ?? null);
      await servico(pj);
      await periodo(pj, NOV, 'HARD_CLOSED');
      naData('2026-12-15T15:00:00.000Z');
      return pj;
    }

    it('sem estimada, fechada em definitivo: a provisão entra no 1º mês aberto do ano, cita a competência e o DAS, e repetir não duplica', async () => {
      const pj = await definitiva();
      expect(await das(pj, 'DAS-1', 530_000)).toMatchObject({ dasOficial: { provisaoPendente: false, provisaoPendenteMotivo: null } });
      expect([await vivos(pj), await aRecolher(pj)]).toEqual([['ajuste 2026-12-15'], { '2026-12': 530_000 }]);
      const { id } = await prisma.simplesApuracao.findFirstOrThrow({ where: { userId: pj.id } });
      const [provisao] = await lancamentos(pj);
      expect(provisao).toMatchObject({ sourceId: id, description: `Provisão do DAS do Simples Nacional da competência 2026-11 (DAS DAS-1, apuração ${id})` });

      const antes = await foto(pj);
      await das(pj, 'DAS-1', 530_000);
      expect(await foto(pj)).toEqual(antes);
    }, 60_000);

    it('só o ano seguinte tem mês aberto: não lança, e o motivo diz que é do contador; a rotina também', async () => {
      const pj = await definitiva({ desde: LIGADA });
      await periodo(pj, '2026-12', 'SOFT_CLOSED');
      expect(await pendente(pj, 'DAS-1', 530_000)).toBe(true);
      const esperado = 'A contabilidade de 11/2026 já fechou e nenhum mês seguinte de 2026 está aberto. No ano seguinte, a provisão seria despesa de exercício anterior: quem decide como lançá-la é o contador.';
      expect(await motivo(pj)).toBe(esperado);
      expect(await passar('2027-01-10')).toMatchObject({ failures: 0 });
      expect([await lancamentos(pj), (await oc(pj)).notice]).toEqual([[], `Provisão pendente: ${esperado}`]);

      // Dezembro reaberto: ainda é despesa do ano.
      await periodo(pj, '2026-12', 'OPEN');
      await passar('2027-01-11');
      expect([await vivos(pj), await aRecolher(pj), await motivo(pj), (await oc(pj)).notice]).toEqual([['ajuste 2026-12-31'], { '2026-12': 530_000 }, null, null]);
    }, 60_000);

    it('dezembro fechado em definitivo com janeiro aberto: não lança', async () => {
      const pj = await novaPj(null);
      await servico(pj);
      await servico(pj, 5_000_000, '2026-12-10');
      await periodo(pj, '2026-12', 'HARD_CLOSED');
      naData('2027-01-10T15:00:00.000Z');
      const visao = await das(pj, 'DAS-1', 530_000, '2026-12', '2027-01-20');
      expect(visao.dasOficial).toMatchObject({ provisaoPendente: true, provisaoPendenteMotivo: expect.stringMatching(/^A contabilidade de 12\/2026 .* despesa de exercício anterior: quem decide como lançá-la é o contador\.$/) });
      expect(await lancamentos(pj)).toEqual([]);
    }, 60_000);

    it('o mês que estava só fechado passa a definitivo depois do registro: a passada seguinte lança', async () => {
      const pj = await novaPj();
      await servico(pj);
      await periodo(pj, NOV, 'SOFT_CLOSED');
      naData('2026-12-04T15:00:00.000Z');
      expect(await pendente(pj, 'DAS-1', 530_000)).toBe(true);
      await passar('2026-12-08');
      expect([await lancamentos(pj), await motivo(pj), (await oc(pj)).notice]).toEqual([[], REABRA, 'Reabra o período para lançar a provisão.']);

      await periodo(pj, NOV, 'HARD_CLOSED');
      expect(await motivo(pj)).toBe(JA_PODE);
      expect(await passar('2026-12-09')).toMatchObject({ failures: 0 });
      expect([await vivos(pj), await aRecolher(pj), await motivo(pj)]).toEqual([['ajuste 2026-12-09'], { '2026-12': 530_000 }, null]);
      expect(await oc(pj)).toMatchObject({ state: 'COMPLETED', notice: null });
      const antes = await foto(pj);
      await passar('2026-12-10');
      expect(await foto(pj)).toEqual(antes);
    }, 60_000);

    // L-20261223-221603-63fa (dono, 24/12/2026): trava como nos outros tributos.
    it('encerrar o exercício com o DAS pendente: recusa em qualquer unidade e diz por quê; com a provisão lançada, encerra', async () => {
      const pj = await novaPj();
      await servico(pj);
      await periodo(pj, NOV, 'SOFT_CLOSED');
      naData('2026-12-31T15:00:00.000Z');
      expect(await pendente(pj, 'DAS-1', 530_000)).toBe(true);
      const { id } = await prisma.simplesApuracao.findFirstOrThrow({ where: { userId: pj.id } });
      const outra = `${pj.unitId}-b`;
      await seedUnit({ userId: pj.id, id: outra });
      const encerrar = (scope: Pj['scope']) => getFactory().getExerciseClosingService().closeExercise(scope, 2026);
      for (const scope of [pj.scope, resolveAccountingScopeInternal({ userId: pj.id }, outra)]) {
        await expect(encerrar(scope)).rejects.toMatchObject({ message: expect.stringContaining(`11/2026 (documento DAS-1): ${REABRA}`), details: { simplesApuracaoIds: [id] } });
      }

      await periodo(pj, NOV, 'OPEN');
      expect(await pendente(pj, 'DAS-1', 530_000)).toBe(false);
      expect(await encerrar(pj.scope)).toMatchObject({ postings: expect.arrayContaining([expect.objectContaining({ creditCents: 530_000n })]) });
    }, 60_000);

    it('retificado para mais e para menos depois do lançamento em mês posterior: uma provisão viva, no valor do último', async () => {
      const pj = await definitiva();
      for (const [numero, valor] of [['DAS-1', 530_000], ['DAS-2', 560_000], ['DAS-3', 490_000]] as const) {
        expect(await pendente(pj, numero, valor)).toBe(false);
        expect([await vivos(pj), await aRecolher(pj)]).toEqual([['ajuste 2026-12-15'], { '2026-12': valor }]);
      }

      // O ano acabou de fechar: a retificação espera o contador, e a provisão anterior não é estornada.
      await periodo(pj, '2026-12', 'HARD_CLOSED');
      const antes = await lancamentos(pj);
      expect(await pendente(pj, 'DAS-4', 500_000)).toBe(true);
      expect(await motivo(pj)).toContain('despesa de exercício anterior');
      expect(await lancamentos(pj)).toEqual(antes);
    }, 60_000);

    it.each([
      ['para mais', 560_000, ['ajuste 2026-12-15', 'oficial 2026-11-30'], { [NOV]: 530_000, '2026-12': 30_000 }],
      ['para menos', 490_000, ['ajuste 2026-12-15', 'oficial 2026-11-30'], { [NOV]: 530_000, '2026-12': -40_000 }],
      ['só o número', 530_000, ['oficial 2026-11-30'], { [NOV]: 530_000 }],
    ])('retificado com a provisão do DAS anterior na competência (%s): ela fica, e só a diferença vai ao mês aberto', async (_caso, valor, esperado, saldo) => {
      const pj = await novaPj(null);
      await servico(pj);
      expect(await pendente(pj, 'DAS-1', 530_000)).toBe(false);
      await periodo(pj, NOV, 'HARD_CLOSED');
      naData('2026-12-15T15:00:00.000Z');
      // O perfil mudou de conta: a diferença fecha na conta em que a provisão está.
      const outra = await prisma.account.create({ data: { userId: pj.id, unitId: pj.unitId, code: '2.1.7.99', name: 'Outra conta', nature: 'Liability', acceptsEntries: true } });
      await prisma.fiscalProfile.update({ where: { id: pj.perfilFiscal }, data: { simplesRecolherAccountId: outra.id } });
      expect(await pendente(pj, 'DAS-2', valor)).toBe(false);
      expect([await vivos(pj), await aRecolher(pj)]).toEqual([esperado, saldo]);

      const antes = await foto(pj);
      await das(pj, 'DAS-2', valor);
      expect(await foto(pj)).toEqual(antes);

      // Outra retificação: a diferença é sempre contra o que ficou na competência.
      expect(await pendente(pj, 'DAS-3', 520_000)).toBe(false);
      expect(await aRecolher(pj)).toEqual({ [NOV]: 530_000, '2026-12': -10_000 });
    }, 60_000);

    it('outro DAS registrado enquanto o primeiro provisiona: vale o último; queda no meio da troca se completa sem duplicar', async () => {
      const pj = await definitiva();
      noMeio(doTipo(AJUSTE), () => das(pj, 'DAS-2', 510_000));
      await das(pj, 'DAS-1', 530_000);
      expect([await vivos(pj), await aRecolher(pj)]).toEqual([['ajuste 2026-12-15'], { '2026-12': 510_000 }]);

      cai(PostingService.prototype, 'postEntry', doTipo(AJUSTE));
      expect(await pendente(pj, 'DAS-3', 540_000)).toBe(true);
      expect([await vivos(pj), await motivo(pj)]).toEqual([[], JA_PODE]);
      expect(await pendente(pj, 'DAS-3', 540_000)).toBe(false);
      expect([await vivos(pj), await aRecolher(pj)]).toEqual([['ajuste 2026-12-15'], { '2026-12': 540_000 }]);
    }, 60_000);

    it('a estimada entra e o mês fecha em definitivo no meio do registro: a provisão não sai em dobro', async () => {
      const pj = await novaPj(null);
      await servico(pj);
      naData('2026-12-15T15:00:00.000Z');
      let feito = false;
      const depoisDaPrimeiraLeitura = <T extends object>(alvo: T, metodo: keyof T & string) => {
        const original = alvo[metodo] as (...args: unknown[]) => Promise<unknown>;
        jest.spyOn(alvo as never, metodo as never).mockImplementation(async function (this: unknown, ...args: unknown[]) {
          const lido = await original.apply(this, args);
          if (!feito && (await prisma.simplesApuracao.count({ where: { userId: pj.id } })) > 0) {
            feito = true;
            await getFactory().getPostingService().postEntry(pj.scope, {
              unitId: pj.unitId, date: '2026-11-30', sourceType: ESTIMADA, sourceId: 'oc:v1', automaticWriter: true, description: 'Provisão estimada',
              lines: [{ accountCode: '3.6.3', debitCents: CALCULADO, creditCents: 0 }, { accountCode: '2.1.9', debitCents: 0, creditCents: CALCULADO }],
            });
            await periodo(pj, NOV, 'HARD_CLOSED');
          }
          return lido;
        } as never);
      };
      depoisDaPrimeiraLeitura(AccountingPeriodRepository.prototype, 'findByYearMonth');
      depoisDaPrimeiraLeitura(JournalEntryRepository.prototype, 'findManyBySource');
      await das(pj, 'DAS-1', 530_000);
      expect(feito).toBe(true);
      await das(pj, 'DAS-1', 530_000);
      expect([await vivos(pj), await aRecolher(pj)]).toEqual([['ajuste 2026-12-15', 'estimada v1 2026-11-30'], { [NOV]: CALCULADO, '2026-12': 2_000 }]);
    }, 60_000);
  });

  describe('corrida e queda', () => {
    it.each([['aberta', 'OPEN'], ['fechada logo depois', 'SOFT_CLOSED']] as const)('a pessoa registra o DAS depois de a rotina olhar e antes de a estimada entrar (competência %s): uma provisão só', async (_caso, status) => {
      const pj = await novaPj();
      await servico(pj);
      noMeio(doTipo(ESTIMADA), async () => expect(await pendente(pj, 'DAS-1', 530_000)).toBe(false), () => periodo(pj, NOV, status));
      expect(await passar(CORTE)).toMatchObject({ failures: 0 });
      expect(await vivos(pj)).toEqual(['oficial 2026-11-30']);
      expect(Object.values(await aRecolher(pj)).reduce((a, b) => a + b, 0)).toBe(530_000);
      await passar('2026-12-08');
      expect(await oc(pj)).toMatchObject({ state: 'COMPLETED', notice: null });
      expect(await vivos(pj)).toEqual(['oficial 2026-11-30']);
    }, 60_000);

    it('a rotina e a pessoa ao mesmo tempo: uma provisão só', async () => {
      const pj = await novaPj();
      await servico(pj);
      await Promise.all([passar(CORTE), das(pj, 'DAS-1', 530_000)]);
      await das(pj, 'DAS-1', 530_000);
      expect([await vivos(pj), await aRecolher(pj)]).toEqual([['oficial 2026-11-30'], { [NOV]: 530_000 }]);
    }, 60_000);

    it.each([['aberta', 'OPEN', ['oficial 2026-11-30']], ['fechada', 'SOFT_CLOSED', ['ajuste 2026-12-15', 'estimada v1 2026-11-30']]] as const)(
      'outro DAS registrado enquanto o primeiro provisiona (competência %s): vale o último',
      async (_caso, status, esperado) => {
        const pj = await comEstimada();
        await periodo(pj, NOV, status);
        naData('2026-12-15T15:00:00.000Z');
        noMeio((s, i) => doTipo(OFICIAL)(s, i) || doTipo(AJUSTE)(s, i), () => das(pj, 'DAS-2', 510_000));
        await das(pj, 'DAS-1', 530_000);
        expect(await vivos(pj)).toEqual(esperado);
        expect(Object.values(await aRecolher(pj)).reduce((a, b) => a + b, 0)).toBe(510_000);
      },
      60_000,
    );

    it('queda entre dois commits: a passada seguinte completa sem duplicar', async () => {
      // v1 estornada, v2 não entrou.
      const a = await comEstimada();
      await servico(a, 1_000_000);
      cai(PostingService.prototype, 'postEntry', doTipo(ESTIMADA));
      expect(await passar('2026-12-08')).toMatchObject({ failures: 1 });
      expect([await vivos(a), (await oc(a)).preview]).toMatchObject([[], { taxes: { DAS: { dueCents: '633600' } } }]);
      expect(await passar('2026-12-09')).toMatchObject({ failures: 0 });
      expect([await vivos(a), await aRecolher(a)]).toEqual([['estimada v2 2026-11-30'], { [NOV]: 633_600 }]);

      // Estimada estornada, oficial não entrou.
      cai(PostingService.prototype, 'postEntry', doTipo(OFICIAL));
      expect(await pendente(a, 'DAS-1', 630_000)).toBe(true);
      expect(await vivos(a)).toEqual([]);
      await passar('2026-12-10');
      expect([await vivos(a), await aRecolher(a)]).toEqual([['oficial 2026-11-30'], { [NOV]: 630_000 }]);
      expect(await oc(a)).toMatchObject({ state: 'COMPLETED', notice: null });

      // Já concluída, a retificação cai do mesmo jeito.
      cai(PostingService.prototype, 'postEntry', doTipo(OFICIAL));
      expect(await pendente(a, 'DAS-2', 620_000)).toBe(true);
      await passar('2026-12-11');
      expect([await vivos(a), await aRecolher(a)]).toEqual([['oficial 2026-11-30'], { [NOV]: 620_000 }]);
    }, 60_000);

    it('a rotina cai entre lançar a estimada e conferir, com um DAS no meio: a passada seguinte tira a que sobrou', async () => {
      const pj = await novaPj();
      await servico(pj);
      noMeio(doTipo(ESTIMADA), () => das(pj, 'DAS-1', 530_000), () => Promise.reject(new Error('queda simulada')));
      expect(await passar(CORTE)).toMatchObject({ failures: 1 });
      expect(await vivos(pj)).toEqual(['estimada v1 2026-11-30', 'oficial 2026-11-30']);
      // E o acerto dela também cai uma vez: o DAS sai concluído assim mesmo, e a rotina volta a ele.
      const reverseEntry = jest.spyOn(PostingService.prototype, 'reverseEntry').mockRejectedValueOnce(new Error('queda simulada'));
      expect(await passar('2026-12-08')).toMatchObject({ failures: 1, completed: 1 });
      expect(reverseEntry).toHaveBeenCalledTimes(1);
      expect(await oc(pj)).toMatchObject({ state: 'COMPLETED', notice: 'Provisão pendente: a rotina tenta de novo na próxima passada.' });
      expect(await passar('2026-12-09')).toMatchObject({ failures: 0 });
      expect([await vivos(pj), await aRecolher(pj)]).toEqual([['oficial 2026-11-30'], { [NOV]: 530_000 }]);
      expect(await oc(pj)).toMatchObject({ state: 'COMPLETED', notice: null });
    }, 60_000);

    it('a rotina cai sem gravar nem o aviso, com um DAS no meio: a obrigação ainda aberta passa pelo acerto antes de concluir', async () => {
      const pj = await novaPj();
      await servico(pj);
      noMeio(doTipo(ESTIMADA), () => das(pj, 'DAS-1', 530_000), () => Promise.reject(new Error('queda simulada')));
      // Cai também a gravação que levaria o aviso: é o processo morrendo, não um erro que a rotina ainda anota.
      cai(TaxObligationOccurrenceRepository.prototype, 'transition', (_dono, _id, _passo, dados: { notice?: string | null }) => !!dados?.notice?.includes('Provisão pendente'));
      expect(await passar(CORTE)).toMatchObject({ failures: 1 });
      // O DAS já tem a provisão dele e nada na obrigação diz que sobrou uma estimada.
      expect(await oc(pj)).toMatchObject({ state: 'EXPECTED', notice: null });
      expect(await prisma.simplesApuracao.findFirstOrThrow({ where: { userId: pj.id } })).toMatchObject({ provisaoEntryId: expect.any(String) });
      expect(await vivos(pj)).toEqual(['estimada v1 2026-11-30', 'oficial 2026-11-30']);
      expect(await passar('2026-12-08')).toMatchObject({ failures: 0, completed: 1 });
      expect([await vivos(pj), await aRecolher(pj)]).toEqual([['oficial 2026-11-30'], { [NOV]: 530_000 }]);
      expect(await oc(pj)).toMatchObject({ state: 'COMPLETED', notice: null });
    }, 60_000);

    it('queda entre o lançamento e o vínculo (competência fechada): a passada seguinte só grava o vínculo', async () => {
      const pj = await comEstimada();
      await periodo(pj, NOV, 'SOFT_CLOSED');
      naData('2026-12-15T15:00:00.000Z');
      cai(SimplesApuracaoRepository.prototype, 'setProvisaoEntryId', () => true);
      expect(await pendente(pj, 'DAS-1', 530_000)).toBe(true);
      const antes = (await foto(pj)).lancamentos;
      await passar('2026-12-16');
      expect((await foto(pj)).lancamentos).toEqual(antes);
      const ajuste = antes.find((e) => e.sourceType === AJUSTE)!;
      expect(await prisma.simplesApuracao.findFirstOrThrow({ where: { userId: pj.id } })).toMatchObject({ provisaoEntryId: ajuste.id });
      expect(await aRecolher(pj)).toEqual({ [NOV]: CALCULADO, '2026-12': 2_000 });
    }, 60_000);
  });
});
