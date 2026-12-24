/**
 * BE-INCR-ESTOQUE-COM-VALOR EV-9: a conta provisória 2.3.4.01 nasce no lançamento da carga, só quando há o que lançar, e a carga
 * nunca credita uma conta do usuário que tomou o código.
 */
import prisma from '@/lib/prisma';
import { getFactory } from '@/lib/factory';
import { makeApp, pushTestSchema } from '@test/helpers';
import { abrirSalao, DIA_AJUSTE, entreOPreChequeEATransacao, type Salao } from '@test/helpers/stockAdjustment';
import { DynamicTablePhysicalStockSync } from '@/features/accounting/services/PhysicalStockSync';
import { StockAdjustmentRepository } from '@/features/accounting/repositories/StockAdjustmentRepository';

const app = makeApp();
let n = 0;
const salao = () => abrirSalao(app, `aj-conta-${(n += 1)}`);
const contas = async (s: Salao) =>
  (await prisma.account.findMany({ where: { userId: s.user.id, code: { startsWith: '2.3.4' } }, orderBy: { code: 'asc' } })).map((a) => `${a.code} ${a.name}`);
const DO_SISTEMA = ['2.3.4 Saldos de Abertura', '2.3.4.01 Saldos de Abertura a Classificar'];
const contaDoUsuario = (s: Salao) =>
  prisma.account.create({ data: { userId: s.user.id, unitId: s.unitId, code: '2.3.4.01', name: 'Empréstimo do Sócio', nature: 'Equity', acceptsEntries: true } });
const importarBalanco = (s: Salao, cents: number) =>
  getFactory().getPostingService().postEntry(s.scope(), {
    unitId: s.unitId, date: DIA_AJUSTE, description: 'Balanço', sourceType: 'ACCOUNTING_OPENING_BALANCE_IMPORT', sourceId: 'job',
    lines: [{ accountCode: '1.1.3.01', debitCents: cents, creditCents: 0 }, { accountCode: '2.3.2.01', debitCents: 0, creditCents: cents }],
  });
const RECUSA = { statusCode: 409, errorCode: 'SYSTEM_ACCOUNT_CODE_TAKEN' };

beforeAll(() => pushTestSchema(), 60_000);
afterEach(() => jest.restoreAllMocks());
afterAll(() => prisma.$disconnect());

it('carga coberta pelo balanço não cria a conta; a primeira que lança cria a sintética e a folha', async () => {
  const s = await salao();
  await importarBalanco(s, 1_000);
  expect(await s.ajustar(s.corpo('OPENING', [[await s.produto('A'), 1, 1_000]]))).toMatchObject({ status: 'APPLIED', postCents: 0 });
  expect(await contas(s)).toEqual([]);
  expect(await s.ajustar(s.corpo('OPENING', [[await s.produto('B'), 1, 700]]))).toMatchObject({ status: 'APPLIED', postCents: 700 });
  expect(await contas(s)).toEqual(DO_SISTEMA);
}, 60_000);

it('duas primeiras cargas ao mesmo tempo: uma conta só, com os dois lançamentos', async () => {
  const s = await salao();
  const corpos = [s.corpo('OPENING', [[await s.produto('A'), 1, 300]]), s.corpo('OPENING', [[await s.produto('B'), 1, 400]])];
  const rs = await Promise.all(corpos.map((c) => s.ajustar(c)));
  expect(rs.map((r) => r.status)).toEqual(['APPLIED', 'APPLIED']);
  expect(await contas(s)).toEqual(DO_SISTEMA);
  expect(await s.saldo('2.3.4.01')).toBe(-700);
}, 60_000);

it('mês fechado antes do lançamento: a intenção fica com o motivo e a conta não nasce', async () => {
  const s = await salao();
  const p = await s.produto('A');
  const real = DynamicTablePhysicalStockSync.prototype.recordAdjustmentInbounds;
  jest.spyOn(DynamicTablePhysicalStockSync.prototype, 'recordAdjustmentInbounds').mockImplementationOnce(async function (this: DynamicTablePhysicalStockSync, ...args) {
    await real.apply(this, args);
    await s.periodo('SOFT_CLOSED');
  });
  const r = await s.ajustar(s.corpo('OPENING', [[p, 1, 300]]));
  expect(r).toMatchObject({ status: 'APPLYING', blockedReason: 'ACCOUNTING_PERIOD_NOT_OPEN' });
  expect(await contas(s)).toEqual([]);
  await s.periodo('OPEN');
  await expect(getFactory().getStockAdjustmentService().resume(s.scope(), r.id)).resolves.toMatchObject({ status: 'APPLIED' });
  expect(await contas(s)).toEqual(DO_SISTEMA);
}, 60_000);

describe('conta viva do usuário no código', () => {
  it('a carga que lançaria é recusada antes da intenção; a coberta pelo balanço passa', async () => {
    const s = await salao();
    await importarBalanco(s, 1_000);
    await contaDoUsuario(s);
    const [a, b] = [await s.produto('A'), await s.produto('B')];
    const transacao = jest.spyOn(StockAdjustmentRepository.prototype, 'runTransaction');
    await expect(s.ajustar(s.corpo('OPENING', [[a, 1, 1_001]]))).rejects.toMatchObject(RECUSA);
    expect(transacao).not.toHaveBeenCalled();
    expect(await s.ajustes()).toBe(0);
    expect(await s.ajustar(s.corpo('OPENING', [[b, 1, 1_000]]))).toMatchObject({ status: 'APPLIED', postCents: 0 });
    expect(await contas(s)).toEqual(['2.3.4.01 Empréstimo do Sócio']);
    expect(await s.saldo('2.3.4.01')).toBe(0);
  }, 60_000);

  it('surgida entre os pré-cheques e a transação: recusada do mesmo jeito, sem intenção nem valor', async () => {
    const s = await salao();
    const p = await s.produto('A');
    entreOPreChequeEATransacao(() => contaDoUsuario(s));
    await expect(s.ajustar(s.corpo('OPENING', [[p, 1, 300]]))).rejects.toMatchObject(RECUSA);
    expect(await s.ajustes()).toBe(0);
    expect(await s.valorado(p)).toBeNull();
    expect(await s.fisico(p)).toBe(0);
  }, 60_000);
});
