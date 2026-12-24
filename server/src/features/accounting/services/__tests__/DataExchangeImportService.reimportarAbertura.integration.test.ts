/**
 * Reimportar o MESMO arquivo de saldos iniciais (L-20261223-183926-af38).
 *
 * A chave do lançamento é o conteúdo do arquivo. Enquanto o lançamento vale, repetir o arquivo não lança de novo; depois de
 * estornado, repetir lança outra vez. Antes, o lote saía COMMITTED apontando para o lançamento estornado e o razão ficava
 * sem o balanço.
 *
 * SQLite real, serviços da factory, sem mock.
 */
import prisma from '@/lib/prisma';
import { pushTestSchema, seedUnit } from '@test/helpers';
import { getFactory } from '@/lib/factory';
import { resolveAccountingScopeInternal } from '@/features/accounting/models/resolveAccountingScopeInternal';

const SOURCE = 'ACCOUNTING_OPENING_BALANCE_IMPORT';
const DIA = '2026-07-01';
const CENTAVOS = 150_000;

let dono: { id: string };
let n = 0;

const posting = () => getFactory().getPostingService();
const importador = () => getFactory().getDataExchangeImportService();

/** Unidade nova por teste, com julho aberto e o plano de contas semeado. */
async function unidade() {
  const id = `unit-reimporta-${++n}`;
  await seedUnit({ userId: dono.id, id });
  await prisma.accountingPeriod.create({
    data: { userId: dono.id, unitId: id, year: 2026, month: 7, status: 'OPEN', openedAt: new Date(), openedById: dono.id },
  });
  const scope = resolveAccountingScopeInternal({ userId: dono.id }, id);
  await posting().ensureChartOfAccounts(scope);
  return scope;
}

type Scope = Awaited<ReturnType<typeof unidade>>;

const arquivo = () => ({
  originalname: 'saldos.csv',
  mimetype: 'text/csv',
  buffer: Buffer.from(
    'accountCode,postingDate,description,debitCents,creditCents\n' +
      `1.1.1.01,${DIA},Saldo,${CENTAVOS},0\n` +
      `4.1,${DIA},Saldo,0,${CENTAVOS}\n`,
    'utf8',
  ),
});

const enviar = (scope: Scope) => importador().uploadAndValidate(scope, 'IMPORT_OPENING_BALANCES', arquivo());

async function importar(scope: Scope) {
  const lote = await enviar(scope);
  expect(lote).toMatchObject({ validRows: 2, invalidRows: 0 });
  const gravado = await importador().commit(scope, lote.id);
  expect(gravado).toMatchObject({ status: 'COMMITTED', committedRows: 2 });
  const linhas = await prisma.accountingDataExchangeRow.findMany({ where: { jobId: lote.id } });
  const alvos = new Set(linhas.map((l) => l.targetId));
  expect(alvos.size).toBe(1);
  return [...alvos][0] as string;
}

const estornar = async (scope: Scope, entryId: string) =>
  (await posting().reverseEntry(scope, { unitId: scope.unitId, lancamentoId: entryId, reversalPostingDate: DIA, reason: 'arquivo errado' })).reversal.id;

const aberturas = (scope: Scope) =>
  prisma.journalEntry.findMany({ where: { userId: dono.id, unitId: scope.unitId, sourceType: SOURCE }, orderBy: { entryNumber: 'asc' } });

/** Saldo do caixa pelo razão: débitos menos créditos de tudo o que foi lançado, estornos inclusive. */
async function saldoDoCaixa(scope: Scope) {
  const partidas = await prisma.posting.findMany({ where: { userId: dono.id, unitId: scope.unitId, account: { code: '1.1.1.01' } } });
  return partidas.reduce((acc, p) => acc + Number(p.debitCents) - Number(p.creditCents), 0);
}

describe('Reimportar o mesmo arquivo de saldos iniciais', () => {
  beforeAll(async () => {
    pushTestSchema();
    dono = await prisma.user.create({
      data: { name: 'reimporta', username: 'reimporta', email: 'reimporta@test.local', password: 'x', role: 'USER' },
    });
  }, 120000);

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('CONTROLE: com o lançamento valendo, repetir o arquivo não lança de novo', async () => {
    const scope = await unidade();
    const primeiro = await importar(scope);
    expect(await importar(scope)).toBe(primeiro);

    expect(await aberturas(scope)).toHaveLength(1);
    expect(await saldoDoCaixa(scope)).toBe(CENTAVOS);
  });

  it('depois de estornado, o mesmo arquivo volta a lançar, e o lote aponta o lançamento novo', async () => {
    const scope = await unidade();
    const primeiro = await importar(scope);
    await estornar(scope, primeiro);
    expect(await saldoDoCaixa(scope)).toBe(0);

    const segundo = await importar(scope);

    expect(segundo).not.toBe(primeiro);
    expect(await saldoDoCaixa(scope)).toBe(CENTAVOS);
    expect((await aberturas(scope)).map((e) => e.status)).toEqual(['Reversed', 'Posted']);
  });

  it('o relançado também não dobra ao repetir, e estornado de novo volta a lançar', async () => {
    const scope = await unidade();
    await estornar(scope, await importar(scope));
    const segundo = await importar(scope);
    expect(await importar(scope)).toBe(segundo);
    expect(await saldoDoCaixa(scope)).toBe(CENTAVOS);

    await estornar(scope, segundo);
    const terceiro = await importar(scope);

    expect(terceiro).not.toBe(segundo);
    expect(await aberturas(scope)).toHaveLength(3);
    expect(await saldoDoCaixa(scope)).toBe(CENTAVOS);
  });

  it('estorno desfeito (o estorno foi estornado): o lançamento voltou a valer e repetir não dobra', async () => {
    const scope = await unidade();
    const primeiro = await importar(scope);
    await estornar(scope, await estornar(scope, primeiro));
    expect(await saldoDoCaixa(scope)).toBe(CENTAVOS);

    expect(await importar(scope)).toBe(primeiro);

    expect(await aberturas(scope)).toHaveLength(1);
    expect(await saldoDoCaixa(scope)).toBe(CENTAVOS);
  });

  it('duas confirmações ao mesmo tempo depois do estorno lançam uma vez só', async () => {
    const scope = await unidade();
    await estornar(scope, await importar(scope));
    const [a, b] = [await enviar(scope), await enviar(scope)];

    await Promise.all([importador().commit(scope, a.id), importador().commit(scope, b.id)]);

    expect(await aberturas(scope)).toHaveLength(2);
    expect(await saldoDoCaixa(scope)).toBe(CENTAVOS);
  });

  it('CONTROLE: mês fechado depois do estorno: o lote falha com o motivo, em vez de dizer que importou', async () => {
    const scope = await unidade();
    await estornar(scope, await importar(scope));
    const lote = await enviar(scope);
    await prisma.accountingPeriod.updateMany({ where: { userId: dono.id, unitId: scope.unitId }, data: { status: 'SOFT_CLOSED' } });

    const gravado = await importador().commit(scope, lote.id);

    expect(gravado).toMatchObject({ status: 'FAILED', committedRows: 0 });
    const linhas = await prisma.accountingDataExchangeRow.findMany({ where: { jobId: lote.id } });
    expect(linhas.every((l) => l.errorCode === 'POST_FAILED' && !!l.errorMessage)).toBe(true);
    expect(await saldoDoCaixa(scope)).toBe(0);
  });

  it('arquivo salvo por Excel brasileiro (`;` e Windows-1252) lança os mesmos valores, com o acento certo', async () => {
    const scope = await unidade();
    const texto =
      'accountCode;postingDate;description;debitCents;creditCents\r\n' +
      `1.1.1.01;${DIA};Saldo de março;${CENTAVOS};0\r\n` +
      `4.1;${DIA};Saldo de março;0;${CENTAVOS}\r\n`;
    const lote = await importador().uploadAndValidate(scope, 'IMPORT_OPENING_BALANCES', {
      originalname: 'saldos.csv',
      mimetype: 'text/csv',
      buffer: Buffer.from(texto, 'latin1'),
    });
    expect(lote).toMatchObject({ validRows: 2, invalidRows: 0 });
    expect(await importador().commit(scope, lote.id)).toMatchObject({ status: 'COMMITTED', committedRows: 2 });

    const linhas = await prisma.accountingDataExchangeRow.findMany({ where: { jobId: lote.id } });
    expect(linhas.map((l) => l.rawJson).join()).toContain('Saldo de março');
    expect(await saldoDoCaixa(scope)).toBe(CENTAVOS);
  });
});
