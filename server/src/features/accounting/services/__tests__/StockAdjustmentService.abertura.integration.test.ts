/**
 * BE-INCR-ESTOQUE-COM-VALOR EV-9: guarda do dobro, sentido 1. O que o balanço de abertura importado já trouxe em 1.1.3.01
 * cobre o ajuste até o limite dele; só o resto vai ao razão. A conta é feita dentro da transação da intenção.
 */
import prisma from '@/lib/prisma';
import { getFactory } from '@/lib/factory';
import { makeApp, pushTestSchema } from '@test/helpers';
import { abrirSalao, DIA_AJUSTE, type Salao } from '@test/helpers/stockAdjustment';

const app = makeApp();
let n = 0;
const salao = () => abrirSalao(app, `aj-abertura-${(n += 1)}`);
/** O lançamento que a importação do balanço de abertura grava (`DataExchangeImportService`). */
const importarBalanco = (s: Salao, cents: number, sourceId = 'job-1') =>
  getFactory().getPostingService().postEntry(s.scope(), {
    unitId: s.unitId,
    date: DIA_AJUSTE,
    description: 'Balanço de abertura',
    sourceType: 'ACCOUNTING_OPENING_BALANCE_IMPORT',
    sourceId,
    lines: [
      { accountCode: '1.1.3.01', debitCents: cents, creditCents: 0 },
      { accountCode: '2.3.2.01', debitCents: 0, creditCents: cents },
    ],
  });
const carregar = async (s: Salao, qty: number, custo: number) => s.ajustar(s.corpo('OPENING', [[await s.produto(`P${qty}x${custo}-${(n += 1)}`), qty, custo]]));

beforeAll(() => pushTestSchema(), 60_000);
afterAll(() => prisma.$disconnect());

it('critério 1: sem balanço importado, nada é coberto e tudo vai ao razão', async () => {
  const s = await salao();
  expect(await carregar(s, 10, 1_200)).toMatchObject({ valueCents: 12_000, coveredCents: 0, postCents: 12_000 });
}, 60_000);

it('critério 3: balanço de 100,00 cobre 100,00 da carga de 120,00; a carga seguinte lança inteira', async () => {
  const s = await salao();
  await importarBalanco(s, 10_000);
  expect(await carregar(s, 10, 1_200)).toMatchObject({ coveredCents: 10_000, postCents: 2_000 });
  expect(await carregar(s, 5, 1_000)).toMatchObject({ coveredCents: 0, postCents: 5_000 });
}, 60_000);

it('balanço maior que a carga: cobre a carga inteira e a sobra cobre a próxima, até o limite', async () => {
  const s = await salao();
  await importarBalanco(s, 10_000);
  const p = await s.produto('Já existia');
  await s.entradaManual(p, 4);
  expect(await carregar(s, 3, 1_333)).toMatchObject({ valueCents: 3_999, coveredCents: 3_999, postCents: 0 });
  // `VALUATION` usa a mesma guarda.
  expect(await s.ajustar(s.corpo('VALUATION', [[p, 4, 2_000]]))).toMatchObject({ valueCents: 8_000, coveredCents: 6_001, postCents: 1_999 });
}, 60_000);

it('duas cargas ao mesmo tempo não cobrem o mesmo balanço duas vezes', async () => {
  const s = await salao();
  await importarBalanco(s, 10_000);
  const corpos = [];
  for (const nome of ['A', 'B', 'C']) corpos.push(s.corpo('OPENING', [[await s.produto(nome), 1, 7_000]]));
  const rs = await Promise.all(corpos.map((c) => s.ajustar(c)));
  expect(rs.map((r) => r.coveredCents).sort((a, b) => b - a)).toEqual([7_000, 3_000, 0]);
  for (const r of rs) expect(r.coveredCents + r.postCents).toBe(7_000);
}, 60_000);

it('balanço estornado não cobre nada; o de outra unidade também não', async () => {
  const s = await salao();
  const entry = await importarBalanco(s, 10_000);
  await getFactory().getPostingService().reverseEntry(s.scope(), { unitId: s.unitId, lancamentoId: entry.id, reversalPostingDate: DIA_AJUSTE, reason: 'balanço refeito' });
  await prisma.accountingPeriod.create({ data: { userId: s.user.id, unitId: 'outra', year: 2026, month: 10, status: 'OPEN' } });
  await importarBalanco({ ...s, unitId: 'outra', scope: () => ({ ...s.scope(), unitId: 'outra' }) }, 10_000);
  expect(await carregar(s, 10, 1_200)).toMatchObject({ coveredCents: 0, postCents: 12_000 });
}, 60_000);

it('ajuste estornado devolve a cobertura; ajuste em estorno ainda a segura', async () => {
  const s = await salao();
  await importarBalanco(s, 10_000);
  const primeiro = await carregar(s, 1, 10_000);
  expect(primeiro.coveredCents).toBe(10_000);
  const marcar = (status: string) => prisma.stockAdjustment.update({ where: { id: primeiro.id }, data: { status } });
  await marcar('REVERSING');
  expect((await carregar(s, 1, 100)).coveredCents).toBe(0);
  await marcar('REVERSED');
  expect((await carregar(s, 1, 4_000)).coveredCents).toBe(4_000);
}, 60_000);
