/**
 * BE-INCR-CICLO-FISCAL PR-3 (item 21) — o rascunho de ECD e ECF com os serviços de geração e os repositórios reais.
 */
import { readFile } from 'node:fs/promises';
import prisma from '@/lib/prisma';
import { ApplicationFactory } from '@/lib/factory';
import { resolveReadPath } from '@/lib/attachmentStorage';
import { ValidationError } from '@/lib/errors';
import { pushTestSchema, resetDb } from '@test/helpers/db';
import { seedUser, seedUnit } from '@test/helpers/seed';
import type { AccountingScope } from '@/features/platform/public/accountingScope.types';
import type { SpedEcdRequestDto } from '@/features/accounting/dtos/SpedEcdDto';
import type { SpedEcfRequestDto } from '@/features/accounting/dtos/SpedEcfDto';
import type { SpedEcfRealRequestDto } from '@/features/accounting/dtos/SpedEcfRealDto';
import type { OccurrenceRef } from '@/features/accounting/ports/ObligationHandlerPort';
import { AccountingContactRepository } from '@/features/accounting/repositories/AccountingContactRepository';
import { CompanyFiscalProfileRepository } from '@/features/accounting/repositories/CompanyFiscalProfileRepository';
import { DataExchangeRepository } from '@/features/accounting/repositories/DataExchangeRepository';
import { AccountingPeriodRepository } from '@/features/accounting/repositories/AccountingPeriodRepository';
import { JournalEntryRepository } from '@/features/accounting/repositories/JournalEntryRepository';
import { toJobResponse } from '@/features/accounting/services/dataExchangeMappers';
import { SpedObrigacaoAdapter, type SpedObrigacaoDeps } from '../SpedObrigacaoAdapter';

const UN = 'un-sped';
const CONTADOR_CPF = '11122233396';
const SOCIO_CPF = '98765432100';

const scopeOf = (pj: string, unitId = UN): AccountingScope => ({
  ownerUserId: pj, actorUserId: pj, unitId, ledgerCode: 'DEFAULT', baseCurrencyCode: 'BRL', timeZone: 'America/Sao_Paulo',
});
const platformScope = (pj: string, unitId: string): AccountingScope => ({ ...scopeOf(pj, unitId), actorUserId: 'PLATFORM' });
const ocorrencia = (obligation: 'ECD' | 'ECF', year: number): OccurrenceRef =>
  ({ id: `oc-${obligation}-${year}`, obligation, period: String(year), fiscalYear: year, dueDate: `${year + 1}-06-30`, informedInput: null }) as OccurrenceRef;

const factory = () => ApplicationFactory.getInstance();
const deps = (over: Partial<SpedObrigacaoDeps> = {}): SpedObrigacaoDeps => ({
  ecd: factory().getSpedGenerationService(),
  ecf: factory().getSpedEcfGenerationService(),
  ecfReal: factory().getSpedEcfRealGenerationService(),
  jobs: new DataExchangeRepository(),
  journal: new JournalEntryRepository(),
  closing: factory().getExerciseClosingService(),
  periods: new AccountingPeriodRepository(),
  profiles: new CompanyFiscalProfileRepository(),
  prefill: factory().getCompanyFiscalProfileService(),
  contacts: new AccountingContactRepository(),
  ...over,
});

const declarante = {
  cnpj: '11222333000181', nome: 'SALAO TESTE LTDA', codNat: '2062', cnaeFiscal: '9602501',
  endereco: 'RUA DAS FLORES', num: '100', bairro: 'CENTRO', uf: 'DF' as const, codMun: '5300108',
  cep: '70000000', numTel: '6133334444', email: 'salao@teste.com',
};

const ecdDe = (year: number): SpedEcdRequestDto => ({
  unitId: UN,
  mappingVersion: 'v1',
  year,
  declarant: {
    nome: declarante.nome, cnpj: declarante.cnpj, uf: 'DF', codMun: '5300108', indSitIniPer: '0', indNire: '0',
    indFinEsc: '0', indGrandePorte: '0', tipEcd: '0', identMf: 'N', indEscCons: 'N', indCentralizada: '0', indMudancPc: '1',
  },
  book: { numOrd: '7', natLivr: 'DIARIO GERAL', dtExSocial: `${year}-12-31` },
  signers: [
    { identNom: 'CONTADOR ANTIGO', identCpfCnpj: '52998224725', codAssin: '900', indCrc: 'DF-000001/O-1', email: 'velho@c.com', fone: '6100000000', ufCrc: 'DF', numSeqCrc: 'DF/2024/1', dtCrc: '2024-12-31', indRespLegal: 'N' },
    { identNom: 'SOCIO UM', identCpfCnpj: SOCIO_CPF, codAssin: '205', indRespLegal: 'S' },
  ],
});

const valores = { remTrabCents: 0, lucDivCents: 0, jurCapCents: 0, demRendCents: 0, irRetCents: 0 };
const ecfDe = (year: number): SpedEcfRequestDto => ({
  unitId: UN,
  year,
  declarant: { ...declarante, num: '100' },
  fiscal: { indAliqCsll: '1', indRecReceita: '2' },
  signers: [
    { identNom: 'CONTADOR', identCpfCnpj: CONTADOR_CPF, identQualif: '900', indCrc: 'DF-123456/O-1', email: 'c@d.com', fone: '6133334444' },
    { identNom: 'SOCIO UM', identCpfCnpj: SOCIO_CPF, identQualif: '205', email: 's@d.com', fone: '6133335555' },
  ],
  socios: [],
  dirigentes: [{ nome: 'DIRETORA', cpf: '52998224725', qualif: '10', dtAltSoc: '2020-01-01', valores }],
  retificadora: 'N',
});

let pj: string;

async function unidade(unitId: string) {
  await seedUnit({ userId: pj, id: unitId }); // a rotina só usa unidade que existe no cadastro
  for (const acc of [
    { code: '1.1.1', name: 'Banco', nature: 'Asset' },
    { code: '2.3.1', name: 'Lucros ou Prejuízos Acumulados', nature: 'Equity' },
    { code: '3.1', name: 'Receita de serviços', nature: 'Revenue' },
  ]) {
    await prisma.account.create({ data: { userId: pj, unitId, ...acc, acceptsEntries: true } });
  }
  for (const year of [2025, 2026, 2027]) {
    for (let month = 1; month <= 12; month++) {
      await prisma.accountingPeriod.create({ data: { userId: pj, unitId, year, month, status: 'OPEN', openedAt: new Date() } });
    }
  }
}

const lancar = (date: string, cents = 100_000, unitId = UN) =>
  factory().getPostingService().postEntry(scopeOf(pj, unitId), {
    unitId, date, sourceType: 'manual', description: 'Serviço',
    lines: [{ accountCode: '1.1.1', debitCents: cents, creditCents: 0 }, { accountCode: '3.1', debitCents: 0, creditCents: cents }],
  });
const encerrar = (year: number, unitId = UN) => factory().getExerciseClosingService().closeExercise(scopeOf(pj, unitId), year);
const exercicio = async (year: number, unitId = UN) => {
  await lancar(`${year}-03-10`, 100_000, unitId);
  return encerrar(year, unitId);
};

async function perfil(year: number, over: Record<string, unknown> = {}) {
  return prisma.companyFiscalProfile.create({ data: { userId: pj, anoCalendario: year, regime: 'PRESUMIDO', createdById: pj, updatedById: pj, ...over } });
}

const jobs = (kind = 'EXPORT_SPED_ECD') => prisma.accountingDataExchangeJob.findMany({ where: { userId: pj, kind }, orderBy: { createdAt: 'asc' } });
const texto = async (id: string) => {
  const row = await prisma.accountingDataExchangeJob.findUniqueOrThrow({ where: { id } });
  return (await readFile(resolveReadPath(row.storageKey!))).toString('latin1');
};

const gerar = (obligation: 'ECD' | 'ECF', year: number, over: Partial<SpedObrigacaoDeps> = {}, unitId = UN) =>
  new SpedObrigacaoAdapter(deps(over)).generateFile(platformScope(pj, unitId), ocorrencia(obligation, year));
const arquivo = async (obligation: 'ECD' | 'ECF', year: number) => {
  const r = await gerar(obligation, year);
  if (r.kind !== 'GENERATED') throw new Error(JSON.stringify(r));
  return r;
};
const falta = async (obligation: 'ECD' | 'ECF', year: number, over: Partial<SpedObrigacaoDeps> = {}, unitId = UN) => {
  const r = await gerar(obligation, year, over, unitId);
  if (r.kind !== 'AWAITING_PREREQUISITE') throw new Error(JSON.stringify(r));
  return r.prerequisites[0];
};
const pelaPessoa = (year: number) => factory().getSpedGenerationService().generate(scopeOf(pj), ecdDe(year));

jest.setTimeout(30_000);
beforeAll(() => pushTestSchema());
beforeEach(async () => {
  await resetDb();
  pj = (await seedUser({ username: 'pj-sped' })).id;
  await unidade(UN);
});
afterAll(() => prisma.$disconnect());

describe('ECD', () => {
  it('sem perfil, sem encerramento e sem geração anterior: pré-requisito nomeado e nenhum arquivo', async () => {
    expect(await falta('ECD', 2025)).toMatchObject({ code: 'NO_PROFILE_FOR_YEAR' });
    await perfil(2025);
    await lancar('2025-03-10');
    expect(await falta('ECD', 2025)).toMatchObject({ code: 'YEAR_NOT_CLOSED' });
    await encerrar(2025);
    expect(await falta('ECD', 2025)).toMatchObject({ code: 'SPED_SEM_GERACAO_ANTERIOR' });
    expect(await jobs()).toEqual([]);
  });

  // L-20261223-175220-ba54: sem resultado não há encerramento a lançar; vale o ano com os períodos fechados.
  it('exercício sem resultado: com período aberto continua YEAR_NOT_CLOSED; todos fechados, passa do encerramento', async () => {
    await perfil(2025);
    const periodos = (status: 'OPEN' | 'SOFT_CLOSED' | 'HARD_CLOSED', month?: number) => prisma.accountingPeriod.updateMany({ where: { userId: pj, year: 2025, month }, data: { status } });
    await periodos('SOFT_CLOSED');
    await periodos('OPEN', 2);
    expect(await falta('ECD', 2025)).toMatchObject({ code: 'YEAR_NOT_CLOSED' });
    await periodos('HARD_CLOSED', 2);
    expect(await falta('ECD', 2025)).toMatchObject({ code: 'SPED_SEM_GERACAO_ANTERIOR' });
    // Com saldo de resultado, fechar os períodos não dispensa o encerramento.
    await periodos('OPEN');
    await lancar('2025-01-10');
    await periodos('SOFT_CLOSED');
    expect(await falta('ECD', 2025)).toMatchObject({ code: 'YEAR_NOT_CLOSED' });
  });

  it('a geração da pessoa neste ano vale; o pedido fica guardado e não sai na resposta', async () => {
    await perfil(2025);
    await exercicio(2025);
    const { job } = await pelaPessoa(2025);
    expect(await arquivo('ECD', 2025)).toEqual({
      kind: 'GENERATED', record: { sourceType: 'data_exchange_job', sourceId: job.id }, created: false, humanStep: 'Assine e transmita a ECD pelo PVA.',
    });
    const [row] = await jobs();
    expect(JSON.parse(row.requestJson!)).toEqual({ razao: 2, pedido: ecdDe(2025) });
    expect(JSON.stringify(job)).not.toContain(SOCIO_CPF);
    expect(Object.keys(toJobResponse(row))).not.toContain('requestJson');
    expect(JSON.stringify(await factory().getDataExchangeExportService().listJobs(scopeOf(pj), { page: 1, limit: 10 }))).not.toContain(SOCIO_CPF);
    const trilha = await prisma.auditEvent.findMany();
    expect(trilha.length).toBeGreaterThan(0);
    expect(JSON.stringify(trilha, (_k, v) => (typeof v === 'bigint' ? String(v) : v))).not.toContain(SOCIO_CPF);
  });

  it('ano novo: repete o pedido com o perfil do ano por cima, sem o que era do ano anterior; a 2ª passada devolve o mesmo job', async () => {
    await perfil(2025);
    await exercicio(2025);
    await pelaPessoa(2025);
    await exercicio(2026);
    const contato = await prisma.accountingContact.create({
      data: { userId: pj, unitId: UN, name: 'CONTADORA NOVA', email: 'nova@c.com', cpf: CONTADOR_CPF, phone: '6199998888', crcNumber: 'DF-123456/O-1', crcUf: 'DF' },
    });
    const p = await perfil(2026, { contadorContactId: contato.id, declarante: { cnpj: '11222333000262' }, ecdNumOrd: null });
    expect(await falta('ECD', 2026)).toMatchObject({ code: 'SPED_ENTRADA_INVALIDA', detail: expect.stringContaining('número de ordem') });
    await prisma.companyFiscalProfile.update({ where: { id: p.id }, data: { ecdNumOrd: '8' } });

    const r = await arquivo('ECD', 2026);
    expect(r.created).toBe(true);
    const t = await texto(r.record.sourceId);
    expect(t).toContain('|I030|TERMO DE ABERTURA|8|');
    expect(t).toContain('31122026');
    expect(t).toContain('11222333000262');
    expect(t).toContain('CONTADORA NOVA');
    expect(t).toContain('SOCIO UM');
    expect(t).not.toContain('CONTADOR ANTIGO');
    const guardado = JSON.parse((await jobs())[1].requestJson!).pedido;
    expect(guardado).toMatchObject({ year: 2026, declarant: { indMudancPc: '0', indFinEsc: '0' }, book: { numOrd: '8', dtExSocial: '2026-12-31' } });
    expect((await jobs())[1].requestedById).toBe('PLATFORM');

    expect(await arquivo('ECD', 2026)).toMatchObject({ created: false, record: { sourceId: r.record.sourceId } });
    expect(await jobs()).toHaveLength(2);
  });

  it('empresa encerrada no ano: não gera nem adota o arquivo de janeiro a dezembro, e a ocorrência do encerramento fica com a pergunta dela', async () => {
    await perfil(2025);
    await exercicio(2025);
    await pelaPessoa(2025);
    expect(await arquivo('ECD', 2025)).toMatchObject({ created: false });
    await prisma.companyFiscalProfile.updateMany({ where: { userId: pj, anoCalendario: 2025 }, data: { encerramentoAtividadeEm: '2025-08-10' } });
    for (const obligation of ['ECD', 'ECF'] as const) {
      expect(await falta(obligation, 2025)).toMatchObject({ code: 'SPED_ENTRADA_INVALIDA', detail: expect.stringContaining('A atividade terminou em 2025') });
      const doEncerramento = { ...ocorrencia(obligation, 2025), period: '2025-08-10' };
      expect(await new SpedObrigacaoAdapter(deps()).generateFile(platformScope(pj, UN), doEncerramento)).toEqual({ kind: 'AWAITING_PREREQUISITE', prerequisites: [] });
    }
    expect([(await jobs()).length, (await jobs('EXPORT_SPED_ECF')).length]).toEqual([1, 0]);
  });

  it('certidão do contador vencida não passa para o ano novo', async () => {
    await perfil(2025);
    await exercicio(2025);
    await pelaPessoa(2025);
    await exercicio(2026);
    await perfil(2026, { ecdNumOrd: '8' });
    const t = await texto((await arquivo('ECD', 2026)).record.sourceId);
    expect(t).toContain('CONTADOR ANTIGO');
    expect(t).not.toContain('DF/2024/1');
  });

  it('só o que entra no arquivo pede outro: lançamento, retroativo e estorno contam; rascunho e ano seguinte não', async () => {
    await perfil(2025);
    await perfil(2026, { ecdNumOrd: '8' });
    await exercicio(2025);
    await pelaPessoa(2025);
    await exercicio(2026);
    const primeiro = (await arquivo('ECD', 2026)).record.sourceId;
    const mesmo = async () => expect(await arquivo('ECD', 2026)).toMatchObject({ created: false });
    const novo = async () => {
      expect(await arquivo('ECD', 2026)).toMatchObject({ created: true });
      await mesmo();
    };

    await lancar('2027-01-05');
    await prisma.journalEntry.create({ data: { userId: pj, unitId: UN, date: new Date('2026-05-01T00:00:00.000Z'), description: 'rascunho', status: 'Draft' } });
    await mesmo();

    await lancar('2026-05-10');
    await novo();
    await lancar('2025-11-10'); // muda o saldo de abertura de 2026
    await novo();
    const alvo = await lancar('2026-06-10');
    await novo();
    await factory().getPostingService().reverseEntry(scopeOf(pj), { unitId: UN, lancamentoId: alvo.id, reversalPostingDate: '2026-07-01', reason: 'erro' } as never);
    await novo();
    expect((await jobs()).map((j) => j.status)).toEqual(Array(6).fill('EXPORTED'));
    expect((await jobs())[1].id).toBe(primeiro);
    expect((await jobs()).every((j) => j.supersedesJobId === null)).toBe(true);
  });

  it('encerramento estornado ⇒ YEAR_NOT_CLOSED; encerrado de novo ⇒ outro arquivo, porque o encerramento vai nele', async () => {
    await perfil(2025);
    const fecho = await exercicio(2025);
    await pelaPessoa(2025);
    await factory().getPostingService().reverseEntry(scopeOf(pj), { unitId: UN, lancamentoId: fecho.id, reversalPostingDate: '2025-12-31', reason: 'reabrir' } as never);
    expect(await falta('ECD', 2025)).toMatchObject({ code: 'YEAR_NOT_CLOSED' });
    await encerrar(2025);
    expect(await arquivo('ECD', 2025)).toMatchObject({ created: true });
    expect(await arquivo('ECD', 2025)).toMatchObject({ created: false });
  });

  it('gerado pela pessoa antes do encerramento ⇒ outro depois dele, já com o resultado encerrado (I355)', async () => {
    await perfil(2025);
    await lancar('2025-03-10');
    const { job } = await pelaPessoa(2025);
    expect(await falta('ECD', 2025)).toMatchObject({ code: 'YEAR_NOT_CLOSED' });
    await encerrar(2025);
    const novo = await arquivo('ECD', 2025);
    expect(novo).toMatchObject({ created: true });
    expect([(await texto(job.id)).includes('|I355|'), (await texto(novo.record.sourceId)).includes('|I355|')]).toEqual([false, true]);
  });

  it('geração sem o pedido guardado (anterior à coluna): vale enquanto nada entrar depois dela', async () => {
    await perfil(2025);
    await exercicio(2025);
    const { job } = await pelaPessoa(2025);
    await prisma.accountingDataExchangeJob.update({ where: { id: job.id }, data: { requestJson: null } });
    expect(await arquivo('ECD', 2025)).toMatchObject({ created: false });
    await lancar('2025-05-10');
    expect(await falta('ECD', 2025)).toMatchObject({ code: 'SPED_SEM_GERACAO_ANTERIOR' });
  });

  it('geração que falhou não vale nem serve de base', async () => {
    await perfil(2025);
    await exercicio(2025);
    const { job } = await pelaPessoa(2025);
    await prisma.accountingDataExchangeJob.update({ where: { id: job.id }, data: { status: 'FAILED' } });
    expect(await falta('ECD', 2025)).toMatchObject({ code: 'SPED_SEM_GERACAO_ANTERIOR' });
  });

  it('substituta, revisão assinada, entrega ao contador ou ECF transmitida: nenhum rascunho por cima', async () => {
    const p = await perfil(2025);
    await exercicio(2025);
    const { job } = await pelaPessoa(2025);
    const revisao = await prisma.accountingReview.create({
      data: { userId: pj, unitId: UN, year: 2025, ecdJobId: job.id, status: 'SIGNED_OFF', reviewerUserId: pj },
    });
    await lancar('2025-05-10');
    const recusa = { code: 'SPED_ENTRADA_INVALIDA', detail: expect.stringContaining('não recebe rascunho automático') };
    expect(await falta('ECD', 2025)).toMatchObject(recusa);

    await prisma.accountingReview.update({ where: { id: revisao.id }, data: { status: 'OPEN' } });
    const contato = await prisma.accountingContact.create({ data: { userId: pj, unitId: UN, name: 'C', email: 'c@c.com', cpf: CONTADOR_CPF, crcNumber: 'DF-1/O-1', crcUf: 'DF' } });
    const entrega = await prisma.accountingDeliveryLog.create({
      data: {
        userId: pj, unitId: UN, contactId: contato.id, ecdJobId: job.id, ecfJobId: job.id, periodStart: new Date('2025-01-01'), periodEnd: new Date('2025-12-31'),
        manifestSha256Ecd: 'a', manifestSha256Ecf: 'b', status: 'SENT', requestedById: pj,
      },
    });
    expect(await falta('ECD', 2025)).toMatchObject(recusa);
    await prisma.accountingDeliveryLog.delete({ where: { id: entrega.id } });

    await prisma.companyFiscalProfile.update({ where: { id: p.id }, data: { ecfRecibo: 'RECIBO' } });
    expect(await falta('ECD', 2025)).toMatchObject(recusa);
    await prisma.companyFiscalProfile.update({ where: { id: p.id }, data: { ecfRecibo: null } });

    const original = await prisma.accountingDataExchangeJob.create({ data: { userId: pj, unitId: UN, direction: 'EXPORT', kind: 'OUTRO', status: 'EXPORTED', requestedById: pj } });
    await prisma.accountingDataExchangeJob.update({ where: { id: job.id }, data: { supersedesJobId: original.id } });
    expect(await falta('ECD', 2025)).toMatchObject(recusa);
    expect(await jobs()).toHaveLength(1);
  });

  it('contabilidade em duas unidades: nem gera nem aponta para o arquivo de uma delas; unidade sem lançamento não conta', async () => {
    await unidade('un-2');
    await perfil(2025);
    expect(await falta('ECD', 2025, {}, 'un-2')).toMatchObject({ code: 'YEAR_NOT_CLOSED' });
    await exercicio(2025);
    await pelaPessoa(2025);
    expect(await arquivo('ECD', 2025)).toMatchObject({ created: false });

    await lancar('2025-04-01', 100_000, 'un-2');
    const recusa = { code: 'SPED_MAIS_DE_UMA_UNIDADE', detail: expect.stringContaining('mais de uma unidade') };
    expect(await falta('ECD', 2025)).toMatchObject(recusa);
    expect(await falta('ECD', 2025, {}, 'un-2')).toMatchObject(recusa);
    expect(await jobs()).toHaveLength(1);
  });

  it('o saldo de anos anteriores de outra unidade entra na conta da ECD, não na da ECF', async () => {
    await unidade('un-2');
    await lancar('2025-04-01', 100_000, 'un-2');
    await perfil(2026);
    await exercicio(2026);
    expect(await falta('ECD', 2026)).toMatchObject({ code: 'SPED_MAIS_DE_UMA_UNIDADE' });
    expect(await falta('ECF', 2026)).toMatchObject({ code: 'SPED_SEM_GERACAO_ANTERIOR' });
  });

  it('lançamento de outra PJ não conta', async () => {
    const outra = pj;
    pj = (await seedUser({ username: 'outra-pj' })).id;
    await unidade('un-outra');
    await lancar('2025-04-01', 100_000, 'un-outra');
    pj = outra;
    await perfil(2025);
    await exercicio(2025);
    await pelaPessoa(2025);
    expect(await arquivo('ECD', 2025)).toMatchObject({ created: false });
  });

  describe('pela rotina', () => {
    const passar = () => factory().getComplianceCycleService().process('2027-02-10');
    const ecd = () => prisma.taxObligationOccurrence.findFirstOrThrow({ where: { userId: pj, obligation: 'ECD', period: '2026' } });
    const preparar = async () => {
      await perfil(2025);
      await exercicio(2025);
      await pelaPessoa(2025);
      await perfil(2026, { ecdNumOrd: '8', assessmentUnitId: UN });
      await exercicio(2026);
    };

    it('gera o rascunho e aponta para o job; a 2ª passada não escreve; a 2ª unidade faz o arquivo não valer mais', async () => {
      await preparar();
      await passar();
      const linha = await ecd();
      const [, rascunho] = await jobs();
      expect(linha).toMatchObject({ state: 'FILE_GENERATED', sourceType: 'data_exchange_job', sourceId: rascunho.id, prerequisites: [] });
      await passar();
      expect(await ecd()).toEqual(linha);
      expect(await jobs()).toHaveLength(2);

      await unidade('un-2');
      await lancar('2026-04-01', 100_000, 'un-2');
      await passar();
      expect(await ecd()).toMatchObject({
        state: 'FILE_GENERATED', sourceId: rascunho.id, notice: expect.stringContaining('não vale mais'),
        prerequisites: [expect.objectContaining({ code: 'SPED_MAIS_DE_UMA_UNIDADE' })],
      });
      expect(await jobs()).toHaveLength(2);
    });

    it('com duas unidades desde o começo: AWAITING_PREREQUISITE com o código e nenhum job novo', async () => {
      await preparar();
      await unidade('un-2');
      await lancar('2026-04-01', 100_000, 'un-2');
      await passar();
      expect(await ecd()).toMatchObject({
        state: 'AWAITING_PREREQUISITE', sourceId: null, prerequisites: [expect.objectContaining({ code: 'SPED_MAIS_DE_UMA_UNIDADE' })],
      });
      expect(await jobs()).toHaveLength(1);
    });
  });

  it('a recusa do gerador sai sem dado pessoal; falha que não é recusa sobe', async () => {
    await perfil(2025);
    await exercicio(2025);
    await pelaPessoa(2025);
    await lancar('2025-05-10');
    const erro = (e: Error) => ({ ecd: { gerarPeloSistema: async () => { throw e; } } });
    const detalhe = (await falta('ECD', 2025, erro(new ValidationError(`SOCIO UM (${SOCIO_CPF}, velho@c.com) recusado`)))).detail;
    expect(detalhe).toBe('[omitido] ([omitido], [omitido]) recusado');
    await expect(gerar('ECD', 2025, erro(new Error('disco cheio')))).rejects.toThrow('disco cheio');
  });

  it('pedido que o schema recusa vira pré-requisito', async () => {
    await perfil(2025);
    await exercicio(2025);
    await pelaPessoa(2025);
    const contato = await prisma.accountingContact.create({ data: { userId: pj, unitId: UN, name: 'SEM FONE', email: 'f@c.com', cpf: CONTADOR_CPF, crcNumber: 'DF-123456/O-1', crcUf: 'DF' } });
    await exercicio(2026);
    await perfil(2026, { ecdNumOrd: '8', contadorContactId: contato.id });
    const p = await falta('ECD', 2026);
    expect(p).toMatchObject({ code: 'SPED_ENTRADA_INVALIDA', detail: expect.stringContaining('fone') });
    expect(p.detail).not.toContain(CONTADOR_CPF);
  });
});

describe('ECF', () => {
  it('Presumido: a da pessoa vale; lançamento novo gera outra; de um ano para o outro os valores do Y600 não se copiam', async () => {
    await perfil(2025);
    await exercicio(2025);
    await factory().getSpedEcfGenerationService().generate(scopeOf(pj), ecfDe(2025));
    expect(await arquivo('ECF', 2025)).toMatchObject({ created: false, humanStep: 'Assine e transmita a ECF pelo PVA.' });
    await lancar('2025-05-10');
    expect(await arquivo('ECF', 2025)).toMatchObject({ created: true });
    expect(await arquivo('ECF', 2025)).toMatchObject({ created: false });
    await exercicio(2026);
    await perfil(2026);
    expect(await falta('ECF', 2026)).toMatchObject({ code: 'SPED_SEM_GERACAO_ANTERIOR', detail: expect.stringContaining('Y600') });
    expect(await jobs('EXPORT_SPED_ECF')).toHaveLength(2);
  });

  it('Lucro Real: gera pelo gerador do Real, não pelo do Presumido', async () => {
    await perfil(2025, { regime: 'REAL' });
    await exercicio(2025);
    for (const quarter of ['T01', 'T02', 'T03', 'T04']) {
      await factory().getLalurService().closeParteB(scopeOf(pj), { unitId: UN, year: 2025, quarter } as never);
    }
    const { signers, socios, dirigentes } = ecfDe(2025);
    const pedido = {
      unitId: UN, year: 2025, declarant: ecfDe(2025).declarant, signers, socios, dirigentes, retificadora: 'N',
      fiscal: { formaTrib: '1', formaTribPer: 'RRRR', indAliqCsll: '1', indRecReceita: '2' },
    } as SpedEcfRealRequestDto;
    await factory().getSpedEcfRealGenerationService().generate(scopeOf(pj), pedido);
    await lancar('2025-05-10');
    expect(await arquivo('ECF', 2025)).toMatchObject({ created: true });
    expect(await jobs('EXPORT_SPED_ECF_REAL')).toHaveLength(2);
    expect(await jobs('EXPORT_SPED_ECF')).toHaveLength(0);
  });

  it('forma que o sistema não gera: pré-requisito, nunca o gerador errado', async () => {
    await perfil(2025, { regime: 'SIMPLES' });
    await exercicio(2025);
    expect(await falta('ECF', 2025)).toMatchObject({ code: 'SPED_ENTRADA_INVALIDA', detail: expect.stringContaining('não entrega ECF') });
  });
});
