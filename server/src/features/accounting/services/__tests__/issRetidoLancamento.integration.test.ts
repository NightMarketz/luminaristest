/**
 * RETENCOES-FONTE item 25 (PR 2) — o ISS retido pelo tomador no razão: autorização, cancelamento, substituição, recebimento
 * da venda pelo líquido, reconciliação e avisos da nota. Pontes, ciclo da nota, razão e job reais (SQLite); a prefeitura é
 * dublê: o resultado do envio entra por `aplicarResultadoDoEnvio`.
 */
import request from 'supertest';
import prisma from '@/lib/prisma';
import { makeApp, pushTestSchema, authHeader } from '@test/helpers';
import { ApplicationFactory } from '@/lib/factory';
import type { AccountingScope } from '@/features/platform/public/accountingScope.types';
import { resolveAccountingScopeInternal } from '@/features/platform/public/resolveAccountingScopeInternal';
import { maybeSyncSaleFinalized } from '@/features/accounting/services/bridges/SaleSalesAccountingBridge';
import { maybeSyncSaleSettled } from '@/features/accounting/services/bridges/SaleSettlementBridge';
import { A_RECEBER_CODE } from '@/features/accounting/fixtures/ChartOfAccountsFixture';
import { reconcileIssRetido, retryOneReconcilePendingItem, runAccountingSyncReconcile } from '@/jobs/accountingSyncReconcile.job';

const app = makeApp();
const f = () => ApplicationFactory.getInstance();
const ISS = 'dfe.iss_retido';
const SP = '3550308';
const PAYLOAD = JSON.stringify({ infDPS: { cLocEmi: SP, serv: { locPrest: { cLocPrestacao: SP } } } });
const ANTES_DA_NOTA = '2026-10-05T15:00:00.000Z';
const ENV = { DFE_PARTNER_NFSE: process.env.DFE_PARTNER_NFSE, DFE_PARTNER_ENV_NFSE: process.env.DFE_PARTNER_ENV_NFSE };
let user: { id: string; username: string };
let tables: Record<'sales' | 'saleItems' | 'units', string>;
let UNIT: string;
let deducao: string;
let tomador: string;
let numero = 0;
const scope = (): AccountingScope => resolveAccountingScopeInternal({ userId: user.id }, UNIT);

const row = (table: keyof typeof tables, data: Record<string, unknown>) =>
  prisma.dynamicTableData.create({ data: { dynamicTableId: tables[table], data: data as never } });

/** Venda de serviço de R$ 100,00 finalizada pela ponte real (D A Receber × C Receita). */
async function venda() {
  const sale = await row('sales', {
    status: 'Finalized', unitId: UNIT, totalAmount: 100, currency: 'BRL', date: '2026-10-05T00:00:00.000Z', paymentStatus: 'Pending', customerId: 'cli-1',
  });
  await row('saleItems', { saleId: sale.id, type: 'Service', serviceId: 'srv-corte', description: 'item', quantity: 1, unitPrice: 100 });
  await maybeSyncSaleFinalized({ userId: user.id }, tables.sales, { id: sale.id, data: sale.data });
  return sale.id;
}

/** Marca a venda como paga sem passar pela ponte: o lançamento do recebimento fica para o job. */
async function marcarPaga(saleId: string, paidAt: string, meio = 'Pix') {
  const sale = await prisma.dynamicTableData.findUniqueOrThrow({ where: { id: saleId } });
  const data = { ...(sale.data as Record<string, unknown>), paymentStatus: 'Paid', paymentMethod: meio, paidAt };
  await prisma.dynamicTableData.update({ where: { id: saleId }, data: { data: data as never } });
  return data;
}
async function pagar(saleId: string, paidAt: string = new Date().toISOString(), meio = 'Pix') {
  const data = await marcarPaga(saleId, paidAt, meio);
  await maybeSyncSaleSettled({ userId: user.id }, tables.sales, { id: saleId, data });
}

interface NotaOpts { iss?: number | null; tpRet?: 1 | 2; ambiente?: 'producao' | 'homologacao'; cTribNac?: string; dCompet?: string; substitui?: string }

async function enviada(saleId: string, o: NotaOpts = {}) {
  numero += 1;
  return f().getFiscalDocumentRepository().createSent(scope(), {
    kind: 'NFSE', saleId, cTribNac: o.cTribNac ?? '060101', anchorEntryId: 'entry-x', ambiente: o.ambiente ?? 'producao', partner: 'null', serie: 1,
    numero: BigInt(numero), dCompet: o.dCompet ?? '2026-10-05', vServCents: 10_000n, tpRetISSQN: o.tpRet ?? 2, payloadJson: PAYLOAD,
    ...(o.substitui ? { substitutesDocumentId: o.substitui, substMotivo: '99', saleKey: `subst:${o.substitui}` } : {}),
  });
}

async function autorizar(doc: Awaited<ReturnType<typeof enviada>>, iss: number | null = 500) {
  await f().getFiscalDocumentLifecycleService().aplicarResultadoDoEnvio(scope(), doc, {
    status: 'AUTHORIZED', partnerRef: `ref-${doc.id}`, numero: String(doc.numero), nNFSe: String(doc.numero), chaveOuCodigo: `CH${doc.id}`,
    valores: { baseIssCents: '10000', aliqIssBp: 500, ...(iss === null ? {} : { vIssCents: String(iss) }) }, errors: [],
  } as never);
}

async function nota(saleId: string, o: NotaOpts = {}) {
  const doc = await enviada(saleId, o);
  await autorizar(doc, o.iss === undefined ? 500 : o.iss);
  return doc.id;
}

const cancelar = (id: string) => f().getFiscalDocumentLifecycleService().cancelar(scope(), id, { cMotivo: 1, xMotivo: 'Erro na emissão da nota' });
const avisos = async (id: string) => (await f().getFiscalDocumentEmissionService().getById(scope(), id)).pendencias.filter((p) => p.startsWith('iss_retido'));
const lancamentos = (documentId: string) => prisma.journalEntry.findMany({ where: { userId: user.id, unitId: UNIT, sourceType: ISS, sourceId: documentId } });

/** Saldo (D − C) das duas contas e do A Receber só com os lançamentos deste caso, estornos incluídos. */
async function saldos(saleId: string) {
  const docs = await f().getFiscalDocumentRepository().listBySale(scope(), saleId);
  const origem = await prisma.journalEntry.findMany({ where: { userId: user.id, unitId: UNIT, sourceId: { in: [saleId, ...docs.map((d) => d.id)] } } });
  const ids = [...origem.map((e) => e.id), ...origem.flatMap((e) => (e.reversedById ? [e.reversedById] : []))];
  const aReceber = (await prisma.account.findFirstOrThrow({ where: { userId: user.id, unitId: UNIT, code: A_RECEBER_CODE } })).id;
  const linhas = await prisma.posting.findMany({ where: { entryId: { in: ids } } });
  const de = (ok: (p: (typeof linhas)[number]) => boolean) => linhas.filter(ok).reduce((t, p) => t + Number(p.debitCents - p.creditCents), 0);
  return { deducao: de((p) => p.accountId === deducao), tomador: de((p) => p.accountId === tomador), aReceber: de((p) => p.accountId === aReceber) };
}

/** O passe do ISS retido com o repositório e o serviço reais; o job inteiro roda no caso do mês fechado, que prova a ligação. */
const reconciliar = () =>
  reconcileIssRetido({
    listNotas: () => f().getFiscalDocumentRepository().listIssRetidoForaDoRazao(ISS),
    sync: (s, id) => f().getIssRetidoContabilService().sync(s, id),
  });
const periodo = (month: number, status: 'OPEN' | 'SOFT_CLOSED') =>
  prisma.accountingPeriod.updateMany({ where: { userId: user.id, unitId: UNIT, year: 2026, month }, data: { status } });
const contasDoPerfil = (d: string | null, t: string | null) =>
  prisma.fiscalProfile.updateMany({ where: { userId: user.id, unitId: UNIT }, data: { issDeducaoAccountId: d, issRetidoTomadorAccountId: t } });

beforeAll(() => pushTestSchema());
beforeAll(async () => {
  process.env.DFE_PARTNER_NFSE = 'null';
  process.env.DFE_PARTNER_ENV_NFSE = 'producao';
  const u = await prisma.user.create({ data: { name: 'issret', username: 'issret', email: 'issret@test.local', password: 'x', role: 'USER' } });
  user = { id: u.id, username: u.username };
  const created = await request(app).post('/api/dashboard/create').set(authHeader(user)).send({ suiteKey: 'beautySalon', unit: { name: 'Matriz' } });
  expect(created.status).toBe(201);
  const byName = async (n: string) => (await prisma.dynamicTable.findFirstOrThrow({ where: { userId: user.id, internalName: n } })).id;
  tables = { sales: await byName('sales'), saleItems: await byName('saleItems'), units: await byName('units') };
  UNIT = (await row('units', { name: 'Matriz', cnpj: '11222333000181' })).id;
  await f().getPostingService().ensureChartOfAccounts(scope());
  const hoje = new Date();
  const meses = new Set([...[8, 9, 10, 11, 12].map((m) => `2026-${m}`), `${hoje.getUTCFullYear()}-${hoje.getUTCMonth() + 1}`]);
  for (const ym of meses) {
    const [year, month] = ym.split('-').map(Number);
    await prisma.accountingPeriod.create({ data: { userId: user.id, unitId: UNIT, year, month, status: 'OPEN', openedAt: new Date() } });
  }
  const conta = async (code: string, nature: string) =>
    (await prisma.account.create({ data: { userId: user.id, unitId: UNIT, code, name: code, nature, acceptsEntries: true } })).id;
  deducao = await conta('3.9.25', 'Revenue');
  tomador = await conta('1.1.25', 'Asset');
  await prisma.fiscalProfile.create({ data: { userId: user.id, unitId: UNIT, regimeTributario: 'SIMPLES', pisCofinsRegime: 'SIMPLES', issDeducaoAccountId: deducao, issRetidoTomadorAccountId: tomador } });
});
afterAll(async () => {
  for (const [k, v] of Object.entries(ENV)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  await prisma.$disconnect();
});

describe('tabela da seção 4 do desenho — saldo final das contas', () => {
  it('nota e depois pagamento: entra o líquido, saldo zero, sem aviso', async () => {
    const s = await venda();
    const n = await nota(s);
    expect(await saldos(s)).toEqual({ deducao: 500, tomador: -500, aReceber: 10_000 });
    expect((await lancamentos(n))[0].date.toISOString().slice(0, 10)).toBe('2026-10-05');
    await pagar(s);
    expect(await saldos(s)).toEqual({ deducao: 500, tomador: 0, aReceber: 0 });
    expect(await avisos(n)).toEqual([]);
  });

  it('pagamento e depois nota: o bruto fica como está, saldo credor com aviso', async () => {
    const s = await venda();
    await pagar(s, ANTES_DA_NOTA);
    const n = await nota(s);
    expect(await saldos(s)).toEqual({ deducao: 500, tomador: -500, aReceber: 0 });
    expect(await avisos(n)).toEqual(['iss_retido_recebido_a_mais']);
  });

  it('pago pelo líquido e nota cancelada: estorna, falta receber o ISS', async () => {
    const s = await venda();
    const n = await nota(s);
    await pagar(s);
    await cancelar(n);
    expect(await saldos(s)).toEqual({ deducao: 0, tomador: 500, aReceber: 0 });
    expect(await avisos(n)).toEqual(['iss_retido_falta_receber']);
  });

  it('pago pelo líquido e substituta com outro ISS: sobra só a diferença', async () => {
    const s = await venda();
    const original = await nota(s);
    await pagar(s);
    const nova = await nota(s, { iss: 300, substitui: original });
    expect(await saldos(s)).toEqual({ deducao: 300, tomador: 200, aReceber: 0 });
    expect(await avisos(nova)).toEqual(['iss_retido_falta_receber']);
    expect((await lancamentos(original))[0].reversedById).not.toBeNull();
  });

  it('pagamento com saldo de pacote: baixa pelo bruto, saldo credor com aviso', async () => {
    const s = await venda();
    const n = await nota(s);
    await pagar(s, undefined, 'Package Balance');
    expect(await saldos(s)).toMatchObject({ deducao: 500, tomador: -500 });
    expect(await avisos(n)).toEqual(['iss_retido_recebido_a_mais']);
  });

  it('duas notas na mesma venda: o recebimento desconta a soma', async () => {
    const s = await venda();
    const a = await nota(s, { iss: 200 });
    const b = await nota(s, { iss: 150, cTribNac: '060201' });
    await pagar(s);
    expect(await saldos(s)).toEqual({ deducao: 350, tomador: 0, aReceber: 0 });
    expect([await avisos(a), await avisos(b)]).toEqual([[], []]);
  });
});

describe('cancelamento e substituição sem pagamento', () => {
  it('cancelar zera as duas contas, e a venda paga depois entra pelo bruto', async () => {
    const s = await venda();
    const n = await nota(s);
    await cancelar(n);
    expect(await saldos(s)).toMatchObject({ deducao: 0, tomador: 0 });
    await pagar(s);
    expect(await saldos(s)).toEqual({ deducao: 0, tomador: 0, aReceber: 0 });
    expect(await avisos(n)).toEqual([]);
  });

  it('substituir estorna a original e lança a nova uma vez', async () => {
    const s = await venda();
    const original = await nota(s);
    const nova = await nota(s, { iss: 400, substitui: original });
    expect(await saldos(s)).toMatchObject({ deducao: 400, tomador: -400 });
    expect(await lancamentos(nova)).toHaveLength(1);
  });

  it('nota em análise de cancelamento continua lançada', async () => {
    const s = await venda();
    const n = await nota(s);
    await f().getFiscalDocumentLifecycleService().cancelar(scope(), n, { cMotivo: 1, xMotivo: 'Erro na emissão da nota', analiseFiscal: true });
    expect((await f().getFiscalDocumentRepository().findById(scope(), n))?.status).toBe('CANCEL_ANALYSIS');
    expect(await f().getIssRetidoContabilService().sync(scope(), n)).toBe('nada');
    expect(await saldos(s)).toMatchObject({ deducao: 500, tomador: -500 });
  });
});

describe('recebimento refeito pelo job: vale a nota que existia na hora do pagamento', () => {
  const PAGO = '2026-10-10T12:00:00.000Z';
  const hora = (id: string, h: { authorizedAt?: string; cancelledAt?: string }) => prisma.fiscalDocument.update({ where: { id }, data: h });

  it('nota autorizada depois do pagamento: o recebimento entra pelo bruto', async () => {
    const s = await venda();
    await marcarPaga(s, PAGO);
    const n = await nota(s);
    await hora(n, { authorizedAt: '2026-10-10T12:00:01.000Z' });
    await runAccountingSyncReconcile();
    expect(await saldos(s)).toEqual({ deducao: 500, tomador: -500, aReceber: 0 });
    expect(await avisos(n)).toEqual(['iss_retido_recebido_a_mais']);
  });

  it('nota cancelada depois do pagamento: o recebimento entra pelo líquido', async () => {
    const s = await venda();
    const n = await nota(s);
    await marcarPaga(s, PAGO);
    await cancelar(n);
    await hora(n, { authorizedAt: '2026-10-05T12:00:00.000Z', cancelledAt: '2026-10-10T12:00:01.000Z' });
    await runAccountingSyncReconcile();
    expect(await saldos(s)).toEqual({ deducao: 0, tomador: 500, aReceber: 0 });
    expect(await avisos(n)).toEqual(['iss_retido_falta_receber']);
  });

  it('nota cancelada antes do pagamento: o recebimento entra pelo bruto', async () => {
    const s = await venda();
    const n = await nota(s);
    await marcarPaga(s, PAGO);
    await cancelar(n);
    await hora(n, { authorizedAt: '2026-10-05T12:00:00.000Z', cancelledAt: '2026-10-10T11:59:59.000Z' });
    await runAccountingSyncReconcile();
    expect(await saldos(s)).toEqual({ deducao: 0, tomador: 0, aReceber: 0 });
    expect(await avisos(n)).toEqual([]);
  });
});

describe('repetição, queda e pendência', () => {
  it('autorizar e reconciliar duas vezes dá um lançamento só', async () => {
    const s = await venda();
    const n = await nota(s);
    await pagar(s);
    const svc = f().getIssRetidoContabilService();
    expect([await svc.sync(scope(), n), await svc.sync(scope(), n)]).toEqual(['nada', 'nada']);
    await reconciliar();
    await reconciliar();
    expect(await lancamentos(n)).toHaveLength(1);
    expect(await saldos(s)).toEqual({ deducao: 500, tomador: 0, aReceber: 0 });
  });

  it('queda entre autorizar e lançar: a reconciliação lança uma vez só', async () => {
    const s = await venda();
    const queda = jest.spyOn(f().getPostingService(), 'postEntry').mockRejectedValueOnce(new Error('processo caiu'));
    const n = await nota(s);
    queda.mockRestore();
    expect((await f().getFiscalDocumentRepository().findById(scope(), n))?.status).toBe('AUTHORIZED');
    expect(await lancamentos(n)).toHaveLength(0);
    expect(await avisos(n)).toEqual(['iss_retido_sem_lancamento']);
    await reconciliar();
    await reconciliar();
    expect(await lancamentos(n)).toHaveLength(1);
    expect(await avisos(n)).toEqual([]);
  });

  it('queda entre cancelar e estornar: a reconciliação estorna', async () => {
    const s = await venda();
    const n = await nota(s);
    const queda = jest.spyOn(f().getPostingService(), 'reverseEntry').mockRejectedValueOnce(new Error('processo caiu'));
    await cancelar(n);
    queda.mockRestore();
    expect(await avisos(n)).toEqual(['iss_retido_sem_estorno']);
    await reconciliar();
    expect(await saldos(s)).toMatchObject({ deducao: 0, tomador: 0 });
    expect(await avisos(n)).toEqual([]);
  });

  it('mês fechado: fica pendente e não troca a data', async () => {
    const s = await venda();
    await periodo(9, 'SOFT_CLOSED');
    const n = await nota(s, { dCompet: '2026-09-30' });
    await runAccountingSyncReconcile();
    expect(await lancamentos(n)).toHaveLength(0);
    const pendente = { where: { userId: user.id, unitId: UNIT, sourceType: ISS, sourceId: n } };
    expect(await prisma.reconcilePendingItem.findFirst(pendente)).toMatchObject({ reasonCode: 'ACCOUNTING_PERIOD_NOT_OPEN', resolvedAt: null });
    await periodo(9, 'OPEN');
    expect(await retryOneReconcilePendingItem(scope(), { sourceType: ISS, sourceId: n })).toEqual({ outcome: 'resolved' });
    expect(await lancamentos(n)).toMatchObject([{ date: new Date('2026-09-30T00:00:00.000Z') }]);
  });

  it('pendência que deixou de valer some na passada seguinte do job', async () => {
    const s = await venda();
    const n = await nota(s);
    const chave = { userId: user.id, unitId: UNIT, sourceType: ISS, sourceId: n };
    await prisma.reconcilePendingItem.create({ data: { ...chave, reasonCode: 'FAILED', reasonDetail: 'x' } as never });
    await runAccountingSyncReconcile();
    expect((await prisma.reconcilePendingItem.findFirst({ where: chave }))?.resolvedAt).not.toBeNull();
  });

  it('nota autorizada sem o valor do ISS: pendência, o sistema não calcula', async () => {
    const s = await venda();
    const n = await nota(s, { iss: null });
    expect(await lancamentos(n)).toHaveLength(0);
    expect(await avisos(n)).toEqual(['iss_retido_sem_lancamento']);
    await expect(f().getIssRetidoContabilService().sync(scope(), n)).rejects.toThrow('iss_retido_sem_valor');
  });

  it('conta apagada do perfil depois da emissão: pendência; com a conta de volta, lança', async () => {
    const s = await venda();
    await contasDoPerfil(deducao, null);
    const n = await nota(s);
    await expect(f().getIssRetidoContabilService().sync(scope(), n)).rejects.toThrow('iss_retido_sem_conta');
    await contasDoPerfil(deducao, tomador);
    expect(await f().getIssRetidoContabilService().sync(scope(), n)).toBe('lancado');
  });
});

describe('item 30: a nota comparada com a dedução lançada para ela', () => {
  const issDaNota = (id: string, vIssCents: bigint) => prisma.fiscalDocument.update({ where: { id }, data: { vIssCents } });

  it('valor da nota diferente do lançado: avisa nos dois sentidos, não corrige, e some quando volta a bater', async () => {
    const n = await nota(await venda());
    expect(await avisos(n)).toEqual([]);
    for (const outro of [501n, 499n]) {
      await issDaNota(n, outro);
      expect(await avisos(n)).toEqual(['iss_retido_lancamento_diverge']);
    }
    await reconciliar();
    const [lancado, ...resto] = await lancamentos(n);
    expect(resto).toEqual([]);
    const linhas = await prisma.posting.findMany({ where: { entryId: lancado.id } });
    expect(linhas.map((p) => [p.debitCents, p.creditCents]).sort()).toEqual([[0n, 500n], [500n, 0n]]);
    await issDaNota(n, 500n);
    expect(await avisos(n)).toEqual([]);
  });

  it('relatório de ISS por competência: o lançado ao lado, com aviso, e a soma da nota intacta', async () => {
    const o = { dCompet: '2026-08-10' };
    await nota(await venda(), o); // bate: 500 e 500
    await issDaNota(await nota(await venda(), o), 700n); // nota 700, lançado 500
    const semLancamento = await venda();
    const queda = jest.spyOn(f().getPostingService(), 'postEntry').mockRejectedValueOnce(new Error('processo caiu'));
    await nota(semLancamento, { ...o, iss: 300 }); // nota 300, sem lançamento
    queda.mockRestore();
    const paga = await venda();
    await pagar(paga, ANTES_DA_NOTA);
    await nota(paga, o); // lançada certo, mas a venda já tinha entrado pelo bruto
    await nota(await venda(), { ...o, tpRet: 1 }); // ISS do prestador: linha própria, sem comparação

    const res = await request(app).post('/api/accounting/data-exchange/exports').set(authHeader(user))
      .send({ kind: 'EXPORT_ISS_BY_COMPETENCE', format: 'csv', unitId: UNIT, periodStart: '2026-08-01', periodEnd: '2026-08-31' });
    expect(res.status).toBe(201);
    const arquivo = await request(app).get(`/api/accounting/data-exchange/jobs/${res.body.data.id}/download`).query({ unitId: UNIT }).set(authHeader(user));
    const [meta, colunas, ...linhas] = String(arquivo.text).split(/\r?\n/).filter((l) => l.length > 0);
    expect(meta).toContain('avisoIssRetido=3 nota(s)');
    expect(colunas).toMatch(/vIssCents,issRetidoLancadoCents,issRetidoComDiferenca$/);
    expect(linhas).toEqual([
      `2026-08,${SP},false,1,0,0,10000,10000,500,0,0`,
      `2026-08,${SP},true,4,0,0,40000,40000,2000,1500,3`,
    ]);
  });
});

describe('o que não muda e o que não se enxerga', () => {
  it.each([
    ['sem retenção (CPF ou opção desligada)', { tpRet: 1 as const }],
    ['homologação', { ambiente: 'homologacao' as const }],
  ])('%s: nada lançado, recebimento pelo bruto', async (_nome, o) => {
    const s = await venda();
    const n = await nota(s, o);
    await pagar(s);
    expect(await lancamentos(n)).toHaveLength(0);
    expect(await saldos(s)).toEqual({ deducao: 0, tomador: 0, aReceber: 0 });
    expect(await avisos(n)).toEqual([]);
  });

  it('outra unidade e outro dono não lançam a nota', async () => {
    const s = await venda();
    const n = await nota(s);
    const svc = f().getIssRetidoContabilService();
    for (const alheio of [resolveAccountingScopeInternal({ userId: user.id }, 'outra-unidade'), resolveAccountingScopeInternal({ userId: 'outro-dono' }, UNIT)]) {
      await expect(svc.sync(alheio, n)).rejects.toThrow('não encontrado');
      const evento = { sourceType: 'sale.settled', sourceId: s, unitId: alheio.unitId, paidAt: new Date().toISOString() } as never;
      expect(await svc.paraLiquidacao(alheio, evento)).toBeNull();
    }
    expect(await prisma.journalEntry.count({ where: { sourceType: ISS, sourceId: n } })).toBe(1);
  });
});

/** Conta nomeada pelo perfil fiscal: não se apaga; e perfil antigo apontando para conta apagada trava a nota retida. */
describe('conta do ISS retido em uso ou apagada', () => {
  let cliente: string;
  const rotaDfe = (caminho: string, corpo: object = {}) => request(app).post(`/api/nfe/dfe/${caminho}`).set(authHeader(user)).send({ unitId: UNIT, ...corpo });
  const apagar = (id: string) => request(app).delete(`/api/accounting/accounts/${id}`).set(authHeader(user)).query({ unitId: UNIT }).send({ unitId: UNIT });
  const vendaDoCliente = async () => {
    const saleId = await venda();
    const sale = await prisma.dynamicTableData.findUniqueOrThrow({ where: { id: saleId } });
    await prisma.dynamicTableData.update({ where: { id: saleId }, data: { data: { ...(sale.data as object), customerId: cliente } as never } });
    return saleId;
  };
  const rejeitada = async () => {
    const doc = await enviada(await vendaDoCliente());
    await f().getFiscalDocumentRepository().transition(scope(), doc.id, { status: 'REJECTED' });
    return doc.id;
  };
  const tentativas = (id: string) => prisma.fiscalDocumentAttempt.count({ where: { documentId: id } });

  beforeAll(async () => {
    const customers = await prisma.dynamicTable.findFirstOrThrow({ where: { userId: user.id, internalName: 'customers' } });
    cliente = (await prisma.dynamicTableData.create({
      data: {
        dynamicTableId: customers.id,
        data: { name: 'Empresa Teste', taxId: '11222333000181', street: 'Rua das Flores', addressNumber: '100', neighborhood: 'Centro', zipCode: '01001-000', city: 'São Paulo', state: 'SP' },
      },
    })).id;
    await prisma.fiscalProfile.updateMany({ where: { userId: user.id, unitId: UNIT }, data: { codMun: SP, pTotTribSNCent: 400, inscricaoMunicipal: '123', issRetidoTomadorPj: true, ibsCbsInformar: false } });
    await contasDoPerfil(deducao, tomador);
    await prisma.serviceFiscalProfile.create({ data: { userId: user.id, unitId: UNIT, serviceRef: 'srv-corte', cTribNac: '060101' } });
  });

  it('apagar conta nomeada no perfil fiscal ou nas configurações responde 409 dizendo onde; sem uso, apaga', async () => {
    const nova = async (code: string) => (await prisma.account.create({ data: { userId: user.id, unitId: UNIT, code, name: code, nature: 'Expense', acceptsEntries: true } })).id;
    const [noPerfil, nasConfigs, semUso] = [await nova('4.9.31'), await nova('4.9.32'), await nova('4.9.33')];
    await contasDoPerfil(noPerfil, tomador);
    await prisma.accountingScopeSettings.upsert({
      where: { userId_unitId: { userId: user.id, unitId: UNIT } },
      create: { userId: user.id, unitId: UNIT, bankChargeExpenseAccountId: nasConfigs, updatedById: user.id },
      update: { bankChargeExpenseAccountId: nasConfigs },
    });

    const perfil = await apagar(noPerfil);
    expect(perfil.status).toBe(409);
    expect(perfil.body.message).toContain('perfil fiscal da unidade');
    expect(perfil.body.message).not.toMatch(/AccountId/);
    const configs = await apagar(nasConfigs);
    expect(configs.status).toBe(409);
    expect(configs.body.message).toContain('configurações contábeis da unidade');
    expect((await apagar(semUso)).status).toBeLessThan(300);
    expect(await prisma.account.count({ where: { id: { in: [noPerfil, nasConfigs] }, deletedAt: null } })).toBe(2);
    await contasDoPerfil(deducao, tomador);
  });

  it('documento em aberto que ainda vai lançar na conta segura a exclusão; cancelado, libera', async () => {
    const conta = (await prisma.account.create({ data: { userId: user.id, unitId: UNIT, code: '4.9.34', name: 'a lançar', nature: 'Expense', acceptsEntries: true } })).id;
    const parte = await prisma.counterparty.create({ data: { userId: user.id, unitId: UNIT, type: 'CUSTOMER', name: 'Devedor', nameNormalized: 'devedor' } });
    const titulo = await prisma.receivable.create({
      data: { userId: user.id, unitId: UNIT, customerName: 'Devedor', counterpartyId: parte.id, description: 'título', documentNumber: 'T-1', issueDate: new Date('2026-10-05'), dueDate: new Date('2026-11-05'), amountCents: 100n, revenueAccountId: conta, status: 'OPEN', createdById: user.id },
    });

    const recusa = await apagar(conta);
    expect(recusa.status).toBe(409);
    expect(recusa.body.message).toContain('conta a receber em aberto');
    await prisma.receivable.update({ where: { id: titulo.id }, data: { status: 'CANCELLED' } });
    expect((await apagar(conta)).status).toBeLessThan(300);
  });

  it('perfil apontando para conta já apagada: prévia e reenvio recusam como conta não configurada, sem tentativa nova', async () => {
    expect((await rotaDfe(`documents/${await rejeitada()}/reenviar`)).status).toBe(200);
    const [id, saleId] = [await rejeitada(), await vendaDoCliente()];
    await prisma.account.update({ where: { id: tomador }, data: { deletedAt: new Date() } });

    const reenvio = await rotaDfe(`documents/${id}/reenviar`);
    expect(reenvio.status).toBe(400);
    expect(JSON.stringify(reenvio.body)).toContain('ISS retido a receber do tomador');
    expect(await tentativas(id)).toBe(1);
    expect(JSON.stringify((await rotaDfe('preview', { saleId, kind: 'NFSE' })).body)).toContain('ISS retido a receber do tomador');
    await prisma.account.update({ where: { id: tomador }, data: { deletedAt: null } });
  });
});
