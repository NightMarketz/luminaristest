/**
 * BE-INCR-PAIS-NA-BORDA-F5 P3 (BRIEF, critério 5): a porta do país que FALHA dentro da transação do título não deixa nada
 * gravado. O adaptador real grava primeiro e só então falha: se falhasse antes de gravar, o teste passaria sem provar nada.
 */
import request from 'supertest';
import type { Prisma } from 'generated/prisma';
import prisma from '@/lib/prisma';
import { PayableWithholdingBr } from '@/features/accounting/paises/br/adapters/PayableWithholdingBr';
import { ReceivableWithholdingBr } from '@/features/accounting/paises/br/adapters/ReceivableWithholdingBr';
import { makeApp, pushTestSchema, authHeader, seedUnit } from '@test/helpers';

const app = makeApp();
const UNIT = 'unit-porta-ret';
const PRAZO = 60_000;

let dono: { id: string; username: string };
let expenseId: string;
let revenueId: string;
const cp: Record<string, string> = {};

const conta = async (code: string, nature: string) =>
  ((await prisma.account.findFirst({ where: { userId: dono.id, unitId: UNIT, code } })) ??
    (await prisma.account.create({ data: { userId: dono.id, unitId: UNIT, code, name: `Conta ${code}`, nature, acceptsEntries: true } }))).id;
const post = (rota: string, body: Record<string, unknown>) => request(app).post(rota).set(authHeader(dono)).send({ unitId: UNIT, ...body });
const criado = async (rota: string, body: Record<string, unknown>): Promise<string> => {
  const r = await post(rota, body);
  expect([rota, r.status, r.status === 201 ? null : r.body]).toEqual([rota, 201, null]);
  return r.body.data.id;
};
const aPagar = (counterpartyId: string, documentNumber: string, extra: Record<string, unknown> = {}) => ({
  supplierName: 'Fornecedor', counterpartyId, documentNumber, description: 'serviço', issueDate: '2026-11-05', dueDate: '2026-11-05', amountCents: 100_000, expenseAccountId: expenseId, ...extra,
});

/** Tudo o que a transação do título, a retenção e o razão podem gravar. */
const foto = async () => ({
  titulosAPagar: await prisma.payable.count(),
  pagamentos: await prisma.payablePayment.count(),
  titulosAReceber: await prisma.receivable.count(),
  recibos: await prisma.receivableReceipt.count(),
  retencoes: await prisma.taxWithholding.count(),
  contrapartes: await prisma.counterparty.count(),
  lancamentos: await prisma.journalEntry.count(),
  auditoria: await prisma.auditEvent.count(),
});

/** Troca UMA chamada de `gravar`: roda a de verdade, conta o que ela gravou dentro da tx e falha. */
function falhaDepoisDeGravar(proto: { gravar: (...a: never[]) => Promise<unknown> }) {
  const real = proto.gravar as (...a: unknown[]) => Promise<unknown>;
  const visto = { retencoesNaTx: -1 };
  jest.spyOn(proto as unknown as { gravar: (...a: unknown[]) => Promise<unknown> }, 'gravar').mockImplementationOnce(async function (this: unknown, ...args: unknown[]) {
    await real.apply(this, args);
    visto.retencoesNaTx = await (args[4] as Prisma.TransactionClient).taxWithholding.count();
    throw new Error('porta do país falhou depois de gravar');
  });
  return visto;
}

describe('PAIS-NA-BORDA F5 P3 — porta que falha dentro da transação', () => {
  beforeAll(async () => {
    pushTestSchema();
    dono = await prisma.user.create({ data: { name: 'porta', username: 'porta-ret', email: 'porta-ret@test.local', password: 'x', role: 'USER' } });
    await seedUnit({ userId: dono.id, id: UNIT });
    for (const month of [11, 12]) {
      await prisma.accountingPeriod.create({ data: { userId: dono.id, unitId: UNIT, year: 2026, month, status: 'OPEN', openedAt: new Date(), openedById: dono.id } });
    }
    await request(app).get('/api/accounting/accounts').set(authHeader(dono)).query({ unitId: UNIT }); // plano padrão
    expenseId = await conta('4.1', 'Expense');
    revenueId = await conta('3.1', 'Revenue');
    await conta('1.1.1.01', 'Asset');
    const ano = await request(app).put('/api/accounting/company-fiscal-profile/2026').set(authHeader(dono)).send({ unitId: UNIT, regime: 'REAL', ecf: { indAliqCsll: '1', indRecReceita: '2' } });
    expect(ano.status).toBe(200);
    const fp = await request(app).put('/api/accounting/fiscal-profile').set(authHeader(dono)).send({
      unitId: UNIT, regimeTributario: 'REAL', icmsContribuinte: false, pisCofinsRegime: 'NAO_CUMULATIVO',
      retencaoIrrfRecolherAccountId: await conta('2.1.7.03', 'Liability'), retencaoCsrfRecolherAccountId: await conta('2.1.99.01', 'Liability'),
      retencaoConciliarAccountId: await conta('1.1.99.01', 'Asset'), pisCofinsRetencaoConciliarAccountId: await conta('1.1.99.02', 'Asset'),
    });
    expect(fp.status).toBe(200);
    const perfil = { irrf: false, csrf: false, inss: false, issRetido: false, fonte: 'RIR/2018 art. 714 § 1º', vigenteDesde: '2026-01-01' };
    cp.irrf = await criado('/api/counterparties', { type: 'SUPPLIER', name: 'Serviço Ltda', taxId: '11222333000181', regimeTributario: 'PRESUMIDO' });
    await criado('/api/accounting/withholding-profiles', { ...perfil, counterpartyId: cp.irrf, naturezaServico: 'SERVICO_PROFISSIONAL', natRend: '15022', irrf: true });
    cp.csrf = await criado('/api/counterparties', { type: 'SUPPLIER', name: 'Limpeza SA', taxId: '45997418000153', regimeTributario: 'REAL' });
    await criado('/api/accounting/withholding-profiles', { ...perfil, counterpartyId: cp.csrf, naturezaServico: 'OUTRO', natRend: '15043', csrf: true });
    cp.cliente = await criado('/api/counterparties', { type: 'CUSTOMER', name: 'Cliente SA', taxId: '19131243000197', regimeTributario: 'REAL' });
  }, 180_000);

  afterEach(() => jest.restoreAllMocks());
  afterAll(() => prisma.$disconnect());

  it('título a pagar: a retenção do reconhecimento falha ⇒ nem título, nem baixa, nem título de imposto, nem auditoria', async () => {
    const antes = await foto();
    const visto = falhaDepoisDeGravar(PayableWithholdingBr.prototype);

    expect((await post('/api/payables', aPagar(cp.irrf, 'NF-1'))).status).toBe(500);

    expect(visto.retencoesNaTx).toBe(antes.retencoes + 1); // gravou mesmo, dentro da tx
    expect(await foto()).toEqual(antes);

    // O mesmo pedido, com a porta de volta, passa: nada ficou no caminho.
    await criado('/api/payables', aPagar(cp.irrf, 'NF-1'));
    expect(await foto()).toMatchObject({ titulosAPagar: antes.titulosAPagar + 2, retencoes: antes.retencoes + 1 }); // o título e o do imposto
  }, PRAZO);

  it('pagamento: a retenção da parcela falha ⇒ o título volta a OPEN com o saldo inteiro e nada fica gravado', async () => {
    const id = await criado('/api/payables', aPagar(cp.csrf, 'NF-2'));
    const titulo = async () => { const t = await prisma.payable.findUniqueOrThrow({ where: { id } }); return [t.status, Number(t.paidCents)]; };
    const pagar = () => post(`/api/payables/${id}/settlements`, { method: 'Pix', paidAt: '2026-11-10', amountCents: 95_350 });
    const antes = await foto();
    expect(await titulo()).toEqual(['OPEN', 0]);
    const visto = falhaDepoisDeGravar(PayableWithholdingBr.prototype);

    expect((await pagar()).status).toBe(500);

    expect(visto.retencoesNaTx).toBe(antes.retencoes + 3); // CSLL, COFINS e PIS
    expect(await foto()).toEqual(antes);
    expect(await titulo()).toEqual(['OPEN', 0]);

    expect((await pagar()).status).toBe(201);
    expect(await titulo()).toEqual(['PAID', 100_000]);
  }, PRAZO);

  it('recebimento: a retenção do cliente falha ⇒ o título volta a OPEN com o saldo inteiro e nada fica gravado', async () => {
    const id = await criado('/api/receivables', {
      customerName: 'Cliente SA', counterpartyId: cp.cliente, documentNumber: 'NF-3', description: 'serviço', issueDate: '2026-11-05', dueDate: '2026-11-05', amountCents: 100_000, revenueAccountId: revenueId,
    });
    const titulo = async () => { const t = await prisma.receivable.findUniqueOrThrow({ where: { id } }); return [t.status, Number(t.receivedCents)]; };
    const receber = () =>
      post(`/api/receivables/${id}/settlements`, { method: 'Pix', receivedAt: '2026-11-10', amountCents: 98_500, withholdings: [{ tributo: 'IRRF', amountCents: 1_500, documento: 'COMP-1' }] });
    const antes = await foto();
    expect(await titulo()).toEqual(['OPEN', 0]);
    const visto = falhaDepoisDeGravar(ReceivableWithholdingBr.prototype);

    expect((await receber()).status).toBe(500);

    expect(visto.retencoesNaTx).toBe(antes.retencoes + 1);
    expect(await foto()).toEqual(antes);
    expect(await titulo()).toEqual(['OPEN', 0]);

    expect((await receber()).status).toBe(201);
    expect(await titulo()).toEqual(['RECEIVED', 100_000]);
  }, PRAZO);

  it('sobrescrita com tributo que o país não conhece ⇒ 400 RETENCAO_OVERRIDE_SEM_LINHA e nada gravado; fora do formato ⇒ 400 do DTO', async () => {
    const antes = await foto();
    const sobrescrita = (tributo: string) => post('/api/payables', aPagar(cp.irrf, 'NF-4', { withholdings: [{ tributo, amountCents: 0, motivo: 'teste' }] }));

    const desconhecido = await sobrescrita('XPTO');
    expect([desconhecido.status, JSON.stringify(desconhecido.body).includes('RETENCAO_OVERRIDE_SEM_LINHA')]).toEqual([400, true]);
    expect((await sobrescrita('irrf')).status).toBe(400);

    expect(await foto()).toEqual(antes);
  }, PRAZO);
});
