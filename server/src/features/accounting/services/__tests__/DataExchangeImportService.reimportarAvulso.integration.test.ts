/**
 * Reimportar lançamento avulso já estornado (L-20261223-195807-cab1).
 *
 * A chave do lançamento é a externalReference ou, sem ela, o conteúdo do arquivo + entryKey. Enquanto o lançamento vale,
 * repetir não lança de novo. Depois de estornado, a linha é recusada com o motivo (dono, chat, 23/12/2026: "Pode corrigir os
 * três"); antes, o lote saía COMMITTED apontando para o lançamento estornado e nada valia no razão.
 *
 * SQLite real, serviços da factory, sem mock.
 */
import prisma from '@/lib/prisma';
import { pushTestSchema, seedUnit } from '@test/helpers';
import { getFactory } from '@/lib/factory';
import { resolveAccountingScopeInternal } from '@/features/accounting/models/resolveAccountingScopeInternal';

const SOURCE = 'IMPORT_JOURNAL_ENTRIES';
const DIA = '2026-07-01';
const CENTAVOS = 150_000;

let dono: { id: string };
let scope: Scope;
let n = 0;
let base = [0, 0];

const posting = () => getFactory().getPostingService();
const importador = () => getFactory().getDataExchangeImportService();

type Scope = ReturnType<typeof resolveAccountingScopeInternal>;

type Lancamento = { chave: string; centavos: number; ref?: string };

/** A unidade é uma só; o número do teste na descrição e na referência dá a cada teste arquivo e chaves próprios. */
const arquivo = (lancamentos: Lancamento[]) => ({
  originalname: 'lancamentos.csv',
  mimetype: 'text/csv',
  buffer: Buffer.from(
    'entryKey,postingDate,description,accountCode,debitCents,creditCents,externalReference\n' +
      lancamentos
        .map(({ chave, centavos, ref }) => {
          const externa = ref ? `${ref}-${n}` : '';
          return `${chave},${DIA},Avulso ${n},1.1.1.01,${centavos},0,${externa}\n${chave},${DIA},Avulso ${n},4.1,0,${centavos},${externa}\n`;
        })
        .join(''),
  ),
});

async function importar(lancamentos: Lancamento[]) {
  const lote = await importador().uploadAndValidate(scope, 'IMPORT_JOURNAL_ENTRIES', arquivo(lancamentos));
  expect(lote).toMatchObject({ validRows: lancamentos.length * 2, invalidRows: 0 });
  return confirmar(lote.id);
}

/** Confirma o lote e devolve o estado dele e, por lançamento, o alvo gravado ou o motivo da recusa. */
async function confirmar(jobId: string) {
  const { status, committedRows } = await importador().commit(scope, jobId);
  const linhas = await prisma.accountingDataExchangeRow.findMany({ where: { jobId }, orderBy: { rowNumber: 'asc' } });
  const alvo = Object.fromEntries(linhas.map((l) => [l.groupKey, l.targetId]));
  const motivo = Object.fromEntries(linhas.map((l) => [l.groupKey, l.errorMessage]));
  return { jobId, status, committedRows, alvo, motivo };
}

const estornar = async (entryId: string | null) =>
  (await posting().reverseEntry(scope, { unitId: scope.unitId, lancamentoId: entryId as string, reversalPostingDate: DIA, reason: 'lançado errado' })).reversal.id;

/** Lançamentos importados na unidade e saldo do caixa pelo razão (estornos inclusive). */
async function razao(): Promise<[number, number]> {
  const doTeste = { userId: dono.id, unitId: scope.unitId };
  const partidas = await prisma.posting.findMany({ where: { ...doTeste, account: { code: '1.1.1.01' } } });
  return [
    await prisma.journalEntry.count({ where: { ...doTeste, sourceType: SOURCE } }),
    partidas.reduce((acc, p) => acc + Number(p.debitCents) - Number(p.creditCents), 0),
  ];
}
/** O que o teste somou: [lançamentos importados, saldo do caixa]. */
const somou = async () => (await razao()).map((v, i) => v - base[i]);

const RECUSA = /já foi importado e depois estornado.*externalReference/;

describe('Reimportar lançamento avulso', () => {
  beforeAll(async () => {
    pushTestSchema();
    dono = await prisma.user.create({
      data: { name: 'avulso', username: 'avulso', email: 'avulso@test.local', password: 'x', role: 'USER' },
    });
    await seedUnit({ userId: dono.id, id: 'unit-avulso' });
    await prisma.accountingPeriod.create({
      data: { userId: dono.id, unitId: 'unit-avulso', year: 2026, month: 7, status: 'OPEN', openedAt: new Date(), openedById: dono.id },
    });
    scope = resolveAccountingScopeInternal({ userId: dono.id }, 'unit-avulso');
    await posting().ensureChartOfAccounts(scope);
  }, 120000);

  beforeEach(async () => {
    n += 1;
    base = await razao();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it.each([['sem referência', undefined], ['com referência', 'NF-1']])('CONTROLE %s: valendo, repetir não lança de novo', async (_caso, ref) => {
    const primeiro = await importar([{ chave: 'A', centavos: CENTAVOS, ref }]);
    const segundo = await importar([{ chave: 'A', centavos: CENTAVOS, ref }]);

    expect(segundo).toMatchObject({ status: 'COMMITTED', alvo: primeiro.alvo });
    expect(await somou()).toEqual([1, CENTAVOS]);
  });

  it.each([['sem referência', undefined], ['com referência', 'NF-1']])('%s: já estornado, a linha é recusada com o motivo e nada é lançado', async (_caso, ref) => {
    await estornar((await importar([{ chave: 'A', centavos: CENTAVOS, ref }])).alvo.A);

    const segundo = await importar([{ chave: 'A', centavos: CENTAVOS, ref }]);

    expect(segundo).toMatchObject({ status: 'FAILED', committedRows: 0, alvo: { A: null } });
    expect(segundo.motivo.A).toMatch(RECUSA);
    expect(await somou()).toEqual([1, 0]);
  });

  it('no mesmo arquivo, só o estornado é recusado; o que vale e o novo passam', async () => {
    const antes = await importar([{ chave: 'A', centavos: 100, ref: 'NF-1' }, { chave: 'B', centavos: 200, ref: 'NF-2' }]);
    await estornar(antes.alvo.A);

    const depois = await importar([
      { chave: 'A', centavos: 100, ref: 'NF-1' }, { chave: 'B', centavos: 200, ref: 'NF-2' }, { chave: 'C', centavos: 400, ref: 'NF-3' },
    ]);

    expect(depois).toMatchObject({ status: 'PARTIAL', committedRows: 4, alvo: { A: null, B: antes.alvo.B }, motivo: { B: null, C: null } });
    expect(depois.motivo.A).toMatch(RECUSA);
    expect(await somou()).toEqual([3, 600]);
  });

  it.each([['sem referência', undefined], ['com referência', 'NF-1']])('a saída que a mensagem indica funciona (%s): outra externalReference lança', async (_caso, ref) => {
    await estornar((await importar([{ chave: 'A', centavos: CENTAVOS, ref }])).alvo.A);

    const refeito = await importar([{ chave: 'A', centavos: CENTAVOS, ref: 'NF-1-refeito' }]);

    expect(refeito.status).toBe('COMMITTED');
    expect(await somou()).toEqual([2, CENTAVOS]);
  });

  it('estorno desfeito: o lançamento voltou a valer, e confirmar de novo o lote recusado o reconhece sem dobrar', async () => {
    const primeiro = await importar([{ chave: 'A', centavos: CENTAVOS }]);
    const estorno = await estornar(primeiro.alvo.A);
    const recusado = await importar([{ chave: 'A', centavos: CENTAVOS }]);
    expect(recusado.status).toBe('FAILED');
    await estornar(estorno);

    expect(await confirmar(recusado.jobId)).toMatchObject({ status: 'COMMITTED', alvo: primeiro.alvo, motivo: { A: null } });
    expect(await somou()).toEqual([1, CENTAVOS]);
  });
});
