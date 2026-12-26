/**
 * BE-INCR-ESTOQUE-COM-VALOR EV-9: 2.3.4 e 2.3.4.01 são contas do sistema criadas sob demanda. O código é reservado como o do
 * plano padrão, mas a conta só nasce na unidade que a usa: folha sem referencial não derruba a cobertura das outras.
 */
import request from 'supertest';
import prisma from '@/lib/prisma';
import { getFactory } from '@/lib/factory';
import type { AccountingScope } from '@/features/platform/public/accountingScope.types';
import { makeApp, pushTestSchema, authHeader, seedUnit, seedUser } from '@test/helpers';

const app = makeApp();
const [SINTETICA, FOLHA] = ['2.3.4', '2.3.4.01'];
let dono: { id: string; username: string };
let n = 0;

const scope = (unitId: string): AccountingScope => ({
  ownerUserId: dono.id, actorUserId: dono.id, unitId, ledgerCode: 'DEFAULT', baseCurrencyCode: 'BRL', timeZone: 'America/Sao_Paulo',
});
const posting = () => getFactory().getPostingService();
/** Unidade nova com o plano padrão instalado, como a tela de contas deixa. */
const unidade = async () => {
  const id = `unit-demanda-${(n += 1)}`;
  await seedUnit({ userId: dono.id, id });
  await posting().listAccounts(scope(id));
  return id;
};
const vivas = async (unitId: string) =>
  (await prisma.account.findMany({ where: { unitId, code: { startsWith: SINTETICA }, deletedAt: null }, orderBy: { code: 'asc' } }))
    .map((a) => [a.code, a.name, a.nature, a.acceptsEntries]);
const DO_SISTEMA = [
  [SINTETICA, 'Saldos de Abertura', 'Equity', false],
  [FOLHA, 'Saldos de Abertura a Classificar', 'Equity', true],
];
const contaDoUsuario = (unitId: string, code: string, deletedAt: Date | null = null) =>
  prisma.account.create({ data: { userId: dono.id, unitId, code, name: 'Conta Minha', nature: 'Equity', acceptsEntries: true, deletedAt } });

beforeAll(async () => {
  pushTestSchema();
  dono = { id: (await seedUser({ username: 'conta-demanda' })).id, username: 'conta-demanda' };
}, 120_000);
afterAll(() => prisma.$disconnect());

describe('quando a conta nasce', () => {
  it('o plano padrão não a cria; o pedido explícito cria a sintética e a folha', async () => {
    const u = await unidade();
    expect(await vivas(u)).toEqual([]);
    await posting().ensureOnDemandAccounts(scope(u));
    expect(await vivas(u)).toEqual(DO_SISTEMA);
  });

  it('pedida de novo e duas vezes ao mesmo tempo, é uma só', async () => {
    const u = await unidade();
    await Promise.all([posting().ensureOnDemandAccounts(scope(u)), posting().ensureOnDemandAccounts(scope(u))]);
    await posting().ensureOnDemandAccounts(scope(u));
    expect(await vivas(u)).toEqual(DO_SISTEMA);
  });

  it('a do sistema apagada volta com o mesmo id; a do usuário apagada libera o código', async () => {
    const [u, outra] = [await unidade(), await unidade()];
    await posting().ensureOnDemandAccounts(scope(u));
    const folha = await prisma.account.findFirstOrThrow({ where: { unitId: u, code: FOLHA } });
    await prisma.account.update({ where: { id: folha.id }, data: { deletedAt: new Date() } });
    await posting().ensureOnDemandAccounts(scope(u));
    expect(await prisma.account.findFirstOrThrow({ where: { unitId: u, code: FOLHA } })).toMatchObject({ id: folha.id, deletedAt: null });

    const apagada = await contaDoUsuario(outra, FOLHA, new Date());
    await posting().ensureOnDemandAccounts(scope(outra));
    expect(await vivas(outra)).toEqual(DO_SISTEMA);
    expect((await prisma.account.findUniqueOrThrow({ where: { id: apagada.id } })).code).not.toBe(FOLHA);
  });
});

it('cobertura do referencial: a conta só entra na conta da unidade que a usa', async () => {
  const [sem, com] = [await unidade(), await unidade()];
  const referencial = getFactory().getReferentialMappingService();
  for (const u of [sem, com]) {
    const caixa = await prisma.account.findFirstOrThrow({ where: { unitId: u, code: '1.1.1.01' } });
    await prisma.referentialMapping.create({ data: { userId: dono.id, unitId: u, accountId: caixa.id, referentialCode: '1.01.01.01.01', label: 'Caixa', mappingVersion: '2025' } });
    await referencial.ensureCanonicalMappings(scope(u));
  }
  const faltam = async (u: string) => (await referencial.coverage(scope(u), '2025')).unmappedAccounts.map((a) => a.code).sort();
  const antes = await faltam(com);
  expect(antes).not.toContain(FOLHA);
  await posting().ensureOnDemandAccounts(scope(com));
  expect(await faltam(com)).toEqual([...antes, FOLHA].sort());
  expect(await faltam(sem)).toEqual(antes);
});

describe('conta viva do usuário no código', () => {
  it.each([SINTETICA, FOLHA])('%s ocupado: 409 SYSTEM_ACCOUNT_CODE_TAKEN com o código e o nome, e nada nasce', async (code) => {
    const u = await unidade();
    await contaDoUsuario(u, code);
    const recusa = { statusCode: 409, errorCode: 'SYSTEM_ACCOUNT_CODE_TAKEN', message: expect.stringContaining(`${code} (Conta Minha)`) };
    await expect(posting().assertOnDemandAccountsFree(scope(u))).rejects.toMatchObject(recusa);
    await expect(posting().ensureOnDemandAccounts(scope(u))).rejects.toMatchObject(recusa);
    expect(await vivas(u)).toEqual([[code, 'Conta Minha', 'Equity', true]]);
  });

  it('apagada pelo usuário, o código fica livre para o sistema', async () => {
    const u = await unidade();
    const conta = await contaDoUsuario(u, FOLHA);
    const r = await request(app).delete(`/api/accounting/accounts/${conta.id}`).set(authHeader(dono)).query({ unitId: u });
    expect(r.status).toBeLessThan(300);
    await posting().ensureOnDemandAccounts(scope(u));
    expect(await vivas(u)).toEqual(DO_SISTEMA);
  });
});

describe('o código é reservado mesmo antes de a conta existir', () => {
  it.each([SINTETICA, FOLHA])('criar %s à mão: 400, nada gravado', async (code) => {
    const u = await unidade();
    const r = await request(app).post('/api/accounting/accounts').set(authHeader(dono)).send({ unitId: u, code, name: 'Conta Minha', nature: 'Equity', acceptsEntries: true });
    expect(r.status).toBe(400);
    expect(JSON.stringify(r.body)).toContain('reservado');
    expect(await vivas(u)).toEqual([]);
  });

  it('importar o plano de contas com o código: a linha é recusada com o motivo e as outras entram', async () => {
    const u = await unidade();
    const imports = getFactory().getDataExchangeImportService();
    const csv = 'code,name,nature,acceptsEntries,parentCode\n2.3.4.01,Conta Minha,Equity,true,2.3\n2.3.9,Reserva Nova,Equity,false,2.3\n';
    const job = await imports.uploadAndValidate(scope(u), 'IMPORT_CHART_OF_ACCOUNTS', { buffer: Buffer.from(csv), originalname: 'plano.csv', mimetype: 'text/csv' } as never);
    await imports.commit(scope(u), job.id);
    expect((await imports.listRows(scope(u), job.id)).map((l) => [l.errorCode, l.errorMessage])).toEqual([['CREATE_FAILED', expect.stringContaining('reservado')], [null, null]]);
    expect(await vivas(u)).toEqual([]);
    expect(await prisma.account.count({ where: { unitId: u, code: '2.3.9' } })).toBe(1);
  });

  it('apagar a conta do sistema: 409', async () => {
    const u = await unidade();
    await posting().ensureOnDemandAccounts(scope(u));
    const folha = await prisma.account.findFirstOrThrow({ where: { unitId: u, code: FOLHA } });
    const r = await request(app).delete(`/api/accounting/accounts/${folha.id}`).set(authHeader(dono)).query({ unitId: u });
    expect(r.status).toBe(409);
    expect(await vivas(u)).toEqual(DO_SISTEMA);
  });
});
