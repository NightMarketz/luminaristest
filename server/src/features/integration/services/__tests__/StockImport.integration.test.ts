/**
 * BE-INCR-ESTOQUE-COM-VALOR EV-25: a planilha de estoque inicial contra a API e o razão de verdade. O que se prova aqui: o ajuste e o
 * job nunca contam histórias diferentes, seja qual for o ponto da queda, e nada entra pela metade.
 */
import prisma from '@/lib/prisma';
import { getFactory } from '@/lib/factory';
import { serializeTable } from '@/lib/spreadsheet';
import { authHeader, pushTestSchema, seedUnit, seedUser } from '@test/helpers';
import { entreOPreChequeEATransacao } from '@test/helpers/stockAdjustment';
import request from 'supertest';
import { DataExchangeRepository } from '@/features/accounting/repositories/DataExchangeRepository';
import { StockAdjustmentRepository } from '@/features/accounting/repositories/StockAdjustmentRepository';
import { DynamicTablePhysicalStockSync } from '@/features/accounting/services/PhysicalStockSync';
import { StockAdjustmentService } from '@/features/accounting/services/StockAdjustmentService';
import { abrirLoja, app, DIA_ESTORNO, type Loja } from './stockImportFixtures';

let s: Loja;
let n = 0;
const servico = () => getFactory().getStockAdjustmentService();
/** Dois produtos novos e a planilha deles: 10 a R$ 12,00 e 5 a R$ 8,00. */
const planilha = async () => {
  n += 1;
  const [a, b] = [`A-${n}`, `B-${n}`];
  const [pa, pb] = [await s.comSku(a), await s.comSku(b)];
  return { pa, pb, linhas: [`${a};10;12,00`, `${b};5;8,00`] };
};
const confirmada = async () => {
  const p = await planilha();
  const { id } = await s.previa(p.linhas);
  const res = await s.confirmar(id);
  expect([res.status, res.body.data]).toMatchObject([200, { status: 'COMMITTED', stock: { adjustmentStatus: 'APPLIED' } }]);
  return { ...p, id, ajusteId: res.body.data.stock.adjustmentId as string };
};
/** A marcação do job cai uma vez: o que aconteceria se o servidor morresse entre o ajuste e ela. */
const cairAoMarcar = () => jest.spyOn(DataExchangeRepository.prototype, 'updateCadastroRows').mockRejectedValueOnce(new Error('queda'));
const enviarCadastro = (kind: string, csv: string) =>
  request(app).post(`/api/cadastro-imports/${s.unitId}`).set(s.auth).field('kind', kind).attach('file', Buffer.from(csv, 'utf8'), 'cadastro.csv');
const estoque = async (...produtos: string[]) => Promise.all(produtos.map(async (p) => [await s.fisico(p), (await s.valorado(p))?.qty ?? 0, (await s.valorado(p))?.cents ?? 0]));
const auditoria = (jobId: string) => prisma.auditEvent.findMany({ where: { targetId: jobId }, orderBy: { createdAt: 'asc' } }).then((es) => es.map((e) => e.eventType));

beforeAll(async () => {
  pushTestSchema();
  s = await abrirLoja('estoque-planilha-bordas');
  await prisma.accountingPeriod.create({ data: { userId: s.user.id, unitId: s.unitId, year: 2026, month: 11, status: 'OPEN' } });
}, 120_000);
afterEach(async () => {
  jest.restoreAllMocks();
  await s.periodo('OPEN');
});
afterAll(() => prisma.$disconnect());

describe('confirmar cria um ajuste só', () => {
  it('duas confirmações ao mesmo tempo: um ajuste, um lançamento, uma marca na trilha', async () => {
    const { pa, pb, linhas } = await planilha();
    const { id } = await s.previa(linhas);
    const respostas = await Promise.all([s.confirmar(id), s.confirmar(id)]);
    expect(respostas.map((r) => (r.status === 409 ? r.body.code : r.status)).filter((r) => r !== 'JOB_BUSY' && r !== 200)).toEqual([]);
    const [ajuste, ...outros] = await s.ajustesDoJob(id);
    expect([ajuste.status, outros.length, (await s.lancamentos('inventory.adjustment', ajuste.id)).length]).toEqual(['APPLIED', 0, 1]);
    expect(await estoque(pa, pb)).toEqual([[10, 10, 12_000], [5, 5, 4_000]]);
    expect(await s.ler(id)).toMatchObject({ status: 'COMMITTED', committedRows: 2, remaining: 0 });
    expect(await auditoria(id)).toEqual(['cadastro_import.uploaded', 'cadastro_import.committed']);
  });

  it('queda entre criar o ajuste e marcar o job: a leitura já diz que entrou; repetir acha o ajuste e fecha o job', async () => {
    const { pa, linhas } = await planilha();
    const { id } = await s.previa(linhas);
    cairAoMarcar();
    expect((await s.confirmar(id)).status).toBe(500);
    expect((await s.jobNoBanco(id)).status).toBe('COMMITTING');
    expect(await s.ler(id)).toMatchObject({ status: 'COMMITTED', committedRows: 2, remaining: 0, stock: { totalCents: 16_000, adjustmentStatus: 'APPLIED' } });
    expect((await s.lista()).find((j) => j.id === id)).toMatchObject({ status: 'COMMITTED' });

    // Nem o prazo da prévia nem a vez da chamada que caiu seguram: o estoque já entrou.
    await prisma.accountingDataExchangeJob.update({ where: { id }, data: { createdAt: new Date(Date.now() - 40 * 86_400_000) } });
    expect((await s.confirmar(id)).body.data).toMatchObject({ status: 'COMMITTED' });
    expect(await s.jobNoBanco(id)).toMatchObject({ status: 'COMMITTED', committedRows: 2, committedAt: expect.any(Date), storageKey: null });
    expect((await s.linhasDoJob(id)).map((l) => l.status)).toEqual(['COMMITTED', 'COMMITTED']);
    expect((await s.ajustesDoJob(id)).length).toBe(1);
    expect(await estoque(pa)).toEqual([[10, 10, 12_000]]);
  });

  it('queda antes de o ajuste existir: nada entrou, o job volta à prévia e confirmar de novo funciona', async () => {
    const { pa, linhas } = await planilha();
    const { id } = await s.previa(linhas);
    jest.spyOn(StockAdjustmentRepository.prototype, 'runTransaction').mockRejectedValueOnce(new Error('banco caiu'));
    expect((await s.confirmar(id)).status).toBe(500);
    expect(await s.ler(id)).toMatchObject({ status: 'VALIDATED', committedRows: 0, remaining: 2, stock: { totalCents: 16_000, adjustmentId: null } });
    expect(await estoque(pa)).toEqual([[0, 0, 0]]);
    expect((await s.confirmar(id)).body.data).toMatchObject({ status: 'COMMITTED' });
    expect(await estoque(pa)).toEqual([[10, 10, 12_000]]);
  });

  it('queda no meio do próprio ajuste: o job mostra o ajuste parado, sem repetir nada; a retomada da tela de estoque termina', async () => {
    const { pa, linhas } = await planilha();
    const { id } = await s.previa(linhas);
    jest.spyOn(DynamicTablePhysicalStockSync.prototype, 'recordAdjustmentInbounds').mockRejectedValueOnce(new Error('queda'));
    const res = await s.confirmar(id);
    expect([res.status, res.body.data]).toMatchObject([200, { status: 'COMMITTED', stock: { adjustmentStatus: 'APPLYING', blockedReason: null } }]);
    await servico().resume(s.scope(), res.body.data.stock.adjustmentId);
    expect(await s.ler(id)).toMatchObject({ status: 'COMMITTED', stock: { adjustmentStatus: 'APPLIED' } });
    expect(await estoque(pa)).toEqual([[10, 10, 12_000]]);
  });

  it('quem ficou parado e só cria o ajuste depois de a prévia ser descartada: a leitura segue o ajuste, e desfazer o estorna', async () => {
    const { pa, linhas } = await planilha();
    const { id } = await s.previa(linhas);
    const real = StockAdjustmentService.prototype.create;
    jest.spyOn(StockAdjustmentService.prototype, 'create').mockImplementationOnce(async function (this: StockAdjustmentService, ...args) {
      await s.parado(id);
      expect((await s.desfazer(id)).body.data).toMatchObject({ status: 'UNDONE', undoneRows: 0 });
      return real.apply(this, args);
    });
    expect((await s.confirmar(id)).body.data).toMatchObject({ status: 'COMMITTED', stock: { adjustmentStatus: 'APPLIED' } });
    expect((await s.desfazer(id)).body.data).toMatchObject({ status: 'UNDONE', stock: { adjustmentStatus: 'REVERSED' } });
    expect(await estoque(pa)).toEqual([[0, 0, 0]]);
  });
});

describe('período fechado', () => {
  it('no envio: recusa com o motivo e não cria job', async () => {
    const { linhas } = await planilha();
    await s.periodo('SOFT_CLOSED');
    const antes = await prisma.accountingDataExchangeJob.count();
    const res = await s.enviar(linhas);
    expect([res.status, res.body.code]).toEqual([res.status < 500 ? res.status : 'erro do cliente', 'ACCOUNTING_PERIOD_NOT_OPEN']);
    expect(await prisma.accountingDataExchangeJob.count()).toBe(antes);
  });

  it('na confirmação: job FAILED com o motivo em cada linha, nada entra; reaberto, o mesmo arquivo passa sem forçar', async () => {
    const { pa, linhas } = await planilha();
    const { id } = await s.previa(linhas);
    await s.periodo('SOFT_CLOSED');
    const res = await s.confirmar(id);
    expect([res.status, res.body.data]).toMatchObject([200, { status: 'FAILED', committedRows: 0, failedRows: 2, stock: { adjustmentId: null } }]);
    expect((await s.linhasDoJob(id)).map((l) => [l.status, l.errors[0].code])).toEqual(Array(2).fill(['FAILED', 'ACCOUNTING_PERIOD_NOT_OPEN']));
    expect([await s.ajustesDoJob(id), await estoque(pa)]).toEqual([[], [[0, 0, 0]]]);
    expect((await s.confirmar(id)).body.code).toBe('INVALID_STATE');
    await s.periodo('OPEN');
    expect((await s.confirmar((await s.previa(linhas)).id)).body.data).toMatchObject({ status: 'COMMITTED' });
  });

  it('entre a intenção e o lançamento: o job diz que o ajuste parou; desfazer aponta a saída; desistir na tela de estoque desfaz o job', async () => {
    const { pa, linhas } = await planilha();
    const { id } = await s.previa(linhas);
    const real = DynamicTablePhysicalStockSync.prototype.recordAdjustmentInbounds;
    jest.spyOn(DynamicTablePhysicalStockSync.prototype, 'recordAdjustmentInbounds').mockImplementationOnce(async function (this: DynamicTablePhysicalStockSync, ...args) {
      await real.apply(this, args);
      await s.periodo('SOFT_CLOSED');
    });
    const res = await s.confirmar(id);
    expect([res.status, res.body.data]).toMatchObject([
      200, { status: 'COMMITTED', stock: { adjustmentStatus: 'APPLYING', blockedReason: 'ACCOUNTING_PERIOD_NOT_OPEN' } },
    ]);
    const recusa = await s.desfazer(id, '2026-11-03');
    expect([recusa.status, recusa.body.code, recusa.body.error ?? recusa.body.message]).toEqual([409, 'INVALID_STATE', expect.stringMatching(/desista/)]);
    await servico().abort(s.scope(), res.body.data.stock.adjustmentId, { unitId: s.unitId, reversalDate: '2026-11-03' });
    expect(await s.ler(id)).toMatchObject({ status: 'UNDONE', undoneRows: 2, stock: { adjustmentStatus: 'REVERSED' } });
    expect(await estoque(pa)).toEqual([[0, 0, 0]]);
    await s.periodo('OPEN');
    // O job no banco ainda diz COMMITTED: quem libera o mesmo arquivo é o ajuste estornado.
    expect((await s.enviar(linhas)).status).toBe(201);
  });
});

describe('recusa de produto na confirmação', () => {
  it('entrada no físico depois da prévia: FAILED, o culpado leva o motivo, o outro diz que esperou, e nada entra', async () => {
    const { pa, pb, linhas } = await planilha();
    const { id } = await s.previa(linhas);
    entreOPreChequeEATransacao(() => s.entradaManual(pb, 1));
    expect((await s.confirmar(id)).body.data).toMatchObject({ status: 'FAILED', failedRows: 2, committedRows: 0 });
    expect((await s.linhasDoJob(id)).map((l) => l.errors[0].code)).toEqual(['OTHER_ROW_REFUSED', 'HAS_PHYSICAL_STOCK']);
    expect(await estoque(pa, pb)).toEqual([[0, 0, 0], [1, 0, 0]]);
    expect(await s.ajustesDoJob(id)).toEqual([]);
  });

  it('nenhuma linha válida: confirmar é 400 e a prévia fica como estava', async () => {
    const { id } = await s.previa(['NAO-EXISTE;1;1']);
    const res = await s.confirmar(id);
    expect([res.status, (await s.ler(id)).status]).toEqual([400, 'VALIDATED']);
  });

  it('prévia vencida não lança', async () => {
    const { pa, linhas } = await planilha();
    const { id } = await s.previa(linhas);
    await prisma.accountingDataExchangeJob.update({ where: { id }, data: { createdAt: new Date(Date.now() - 31 * 86_400_000) } });
    expect((await s.confirmar(id)).body.code).toBe('PREVIEW_EXPIRED');
    expect(await estoque(pa)).toEqual([[0, 0, 0]]);
  });
});

describe('desfazer', () => {
  it('estorna o ajuste inteiro na data pedida; repetir devolve o mesmo; o arquivo pode voltar', async () => {
    const antes = await s.saldo('1.1.3.01');
    const { pa, pb, linhas, id, ajusteId } = await confirmada();
    const semData = await s.desfazer(id, null);
    expect([semData.status, (await s.ler(id)).status]).toEqual([400, 'COMMITTED']);

    const res = await s.desfazer(id);
    expect([res.status, res.body.data]).toMatchObject([200, { status: 'UNDONE', undoneRows: 2, remaining: 0, stock: { adjustmentStatus: 'REVERSED' } }]);
    expect(await prisma.stockAdjustment.findUnique({ where: { id: ajusteId } })).toMatchObject({ status: 'REVERSED', reversalDate: DIA_ESTORNO });
    expect([await estoque(pa, pb), await s.saldo('1.1.3.01')]).toEqual([[[0, 0, 0], [0, 0, 0]], antes]);
    expect((await s.linhasDoJob(id)).map((l) => l.status)).toEqual(['UNDONE', 'UNDONE']);
    expect((await s.desfazer(id)).body.data).toEqual(res.body.data);
    expect((await s.confirmar(id)).body.data).toMatchObject({ status: 'UNDONE' }); // não relança
    expect(await auditoria(id)).toEqual(['cadastro_import.uploaded', 'cadastro_import.committed', 'cadastro_import.undone']);
    expect((await s.enviar(linhas)).status).toBe(201);
  });

  it('depois de vender: 409 com o produto, e job, estoque e razão ficam como estavam; com as unidades de volta, passa', async () => {
    const { pa, pb, id } = await confirmada();
    const venda = await s.vender(pa, 3);
    const antes = [await estoque(pa, pb), await s.saldo('1.1.3.01')];
    const recusa = await s.desfazer(id);
    expect([recusa.status, recusa.body]).toMatchObject([409, { code: 'REVERSAL_NEEDS_STOCK', details: { products: [{ productRef: pa, missingQty: 3 }] } }]);
    expect([await estoque(pa, pb), await s.saldo('1.1.3.01')]).toEqual(antes);
    expect([(await s.ler(id)).status, (await s.jobNoBanco(id)).status]).toEqual(['COMMITTED', 'COMMITTED']);
    // Hoje a venda devolvida volta só ao físico; quem devolve o valorado é a E-1, por esta chamada (como em `...estorno.integration`).
    await s.devolver(venda);
    await getFactory().getInventoryService().reverseStockForSale(s.scope(), { saleId: venda, reversalEventId: `sale.cancelled:${venda}`, reversalDate: new Date(DIA_ESTORNO) });
    expect((await s.desfazer(id)).body.data).toMatchObject({ status: 'UNDONE' });
    expect(await estoque(pa, pb)).toEqual([[0, 0, 0], [0, 0, 0]]);
  });

  it('mês do estorno fechado: recusa e o job continua confirmado', async () => {
    const { pa, id } = await confirmada();
    await s.periodo('SOFT_CLOSED');
    expect((await s.desfazer(id)).body.code).toBe('ACCOUNTING_PERIOD_NOT_OPEN');
    expect([(await s.ler(id)).status, await estoque(pa)]).toEqual(['COMMITTED', [[10, 10, 12_000]]]);
  });

  it('queda entre o estorno e a marca: a leitura já diz desfeito; repetir fecha o job sem estornar de novo', async () => {
    const { pa, id } = await confirmada();
    cairAoMarcar();
    expect((await s.desfazer(id)).status).toBe(500);
    expect([(await s.ler(id)).status, (await s.jobNoBanco(id)).status]).toEqual(['UNDONE', 'COMMITTED']);
    const lancamentos = await prisma.journalEntry.count({ where: { userId: s.user.id } });
    expect((await s.desfazer(id)).body.data).toMatchObject({ status: 'UNDONE' });
    expect([(await s.jobNoBanco(id)).status, await estoque(pa)]).toEqual(['UNDONE', [[0, 0, 0]]]);
    expect(await prisma.journalEntry.count({ where: { userId: s.user.id } })).toBe(lancamentos);
  });

  it('estorno que para no meio, por queda ou por mês fechado: o job não diz desfeito, mostra o ajuste parado; repetir termina', async () => {
    const { pa, id } = await confirmada();
    const real = DynamicTablePhysicalStockSync.prototype.recordAdjustmentReversals;
    const parado = { status: 'COMMITTED', undoneRows: 0, stock: { adjustmentStatus: 'REVERSING', blockedReason: null as string | null } };
    const passo = jest.spyOn(DynamicTablePhysicalStockSync.prototype, 'recordAdjustmentReversals').mockRejectedValueOnce(new Error('queda'));
    expect((await s.desfazer(id)).status).toBe(500);
    expect(await s.ler(id)).toMatchObject(parado);

    passo.mockImplementationOnce(async function (this: DynamicTablePhysicalStockSync, ...args) {
      await real.apply(this, args);
      await s.periodo('SOFT_CLOSED');
    });
    const fechado = await s.desfazer(id);
    parado.stock.blockedReason = 'ACCOUNTING_PERIOD_NOT_OPEN';
    expect([fechado.status, fechado.body.data]).toMatchObject([200, parado]);
    expect([(await s.jobNoBanco(id)).status, (await s.linhasDoJob(id)).map((l) => l.status)]).toEqual(['COMMITTED', ['COMMITTED', 'COMMITTED']]);

    await s.periodo('OPEN');
    expect((await s.desfazer(id)).body.data).toMatchObject({ status: 'UNDONE', undoneRows: 2, stock: { adjustmentStatus: 'REVERSED' } });
    expect(await estoque(pa)).toEqual([[0, 0, 0]]);
  });

  it('prévia nunca confirmada: descarta sem data e sem ajuste; o job que falhou não se desfaz', async () => {
    const { linhas } = await planilha();
    const { id } = await s.previa(linhas);
    expect((await s.desfazer(id, null)).body.data).toMatchObject({ status: 'UNDONE', undoneRows: 0, stock: { adjustmentId: null } });
    expect((await s.linhasDoJob(id)).map((l) => l.status)).toEqual(['SKIPPED', 'SKIPPED']);
    expect((await s.confirmar(id)).body.code).toBe('INVALID_STATE');
    expect(await s.ajustesDoJob(id)).toEqual([]);
  });

  it('data de estorno nos outros tipos é 400, não é ignorada', async () => {
    const { id } = (await enviarCadastro('IMPORT_CUSTOMERS', 'nome\r\nAna')).body.data.job;
    expect((await s.desfazer(id)).status).toBe(400);
    expect((await s.jobNoBanco(id)).status).toBe('VALIDATED');
  });
});

describe('envio', () => {
  it('mesmo arquivo duas vezes: recusa depois de confirmado; duas prévias dele confirmadas lançam uma vez só', async () => {
    const { pa, linhas } = await planilha();
    const [um, dois] = [await s.previa(linhas), await s.previa(linhas)];
    expect((await s.confirmar(um.id)).body.data).toMatchObject({ status: 'COMMITTED' });
    expect((await s.confirmar(dois.id)).body.data).toMatchObject({ status: 'FAILED', committedRows: 0 });
    expect((await s.linhasDoJob(dois.id)).map((l) => l.errors[0].message)).toEqual(Array(2).fill(expect.stringMatching(/já tem estoque com valor/)));
    expect(await estoque(pa)).toEqual([[10, 10, 12_000]]);
    const repetido = await s.enviar(linhas);
    expect([repetido.status, repetido.body]).toMatchObject([409, { code: 'FILE_ALREADY_IMPORTED', details: { previousJobId: um.id, remaining: 0 } }]);
  });

  it('produto pelo código com que a planilha de produtos o criou', async () => {
    const envio = await enviarCadastro('IMPORT_PRODUCTS', 'codigo;nome\r\nLEGADO-9;Máscara');
    await s.confirmar(envio.body.data.job.id);
    const { id } = await s.previa(['LEGADO-9;3;0,07']);
    expect((await s.confirmar(id)).body.data).toMatchObject({ status: 'COMMITTED', stock: { totalCents: 21 } });
  });

  it('total em centavos exato: decimais brasileiros no CSV e números do XLSX batem com o razão', async () => {
    const skus = ['X-1', 'X-2', 'X-3', 'X-4'];
    const produtos: string[] = [];
    for (const sku of skus) produtos.push(await s.comSku(sku));
    const antes = await s.saldo('1.1.3.01');
    const csv = await s.previa(['X-1;3;0,07', 'X-2;7;1.234,56']);
    expect(csv.stock?.totalCents).toBe(21 + 864_192);
    const xlsx = await s.previa(await serializeTable({ headers: ['sku_ou_codigo', 'quantidade', 'custo_unitario'], rows: [['X-3', 3, 0.285 * 2], ['X-4', 1_000, 19.99]] }, 'xlsx'));
    expect(xlsx.stock?.totalCents).toBe(171 + 1_999_000);
    for (const { id } of [csv, xlsx]) expect((await s.confirmar(id)).body.data.status).toBe('COMMITTED');
    expect((await s.saldo('1.1.3.01')) - antes).toBe(21 + 864_192 + 171 + 1_999_000);
    expect((await Promise.all(produtos.map((p) => s.valorado(p)))).map((v) => v?.cents)).toEqual([21, 864_192, 171, 1_999_000]);
  });

  it('sem data é 400; job de estoque de outra unidade, da mesma conta ou de outra, é 404 em toda rota', async () => {
    const { linhas } = await planilha();
    expect((await s.enviar(linhas, { date: '' })).status).toBe(400);
    const { id } = await s.previa(linhas);
    const filial = await seedUnit({ id: 'cfilial0000000000000000001', userId: s.user.id, name: 'Filial' });
    const outro = await seedUser({ username: 'outra-dona' });
    const alheia = await seedUnit({ id: 'calheia0000000000000000001', userId: outro.id, name: 'Alheia' });
    for (const [unidade, auth] of [[filial.id, s.auth], [alheia.id, authHeader({ id: outro.id, username: 'outra-dona' })], [s.unitId, authHeader({ id: outro.id, username: 'outra-dona' })]] as const) {
      const url = `/api/cadastro-imports/${unidade}/jobs/${id}`;
      const respostas = [await request(app).get(url).set(auth), await request(app).post(`${url}/commit`).set(auth), await request(app).post(`${url}/undo`).set(auth).send({ reversalDate: DIA_ESTORNO })];
      expect(respostas.map((r) => r.status)).toEqual([404, 404, 404]);
    }
    expect((await s.jobNoBanco(id)).status).toBe('VALIDATED');
  });
});

describe('depois da limpeza de 30 dias', () => {
  const envelhecer = (id: string) => prisma.accountingDataExchangeJob.update({ where: { id }, data: { createdAt: new Date(Date.now() - 31 * 86_400_000) } });

  it('o motivo da recusa continua legível, sem o que foi digitado; o que entrou mostra o total e ainda se desfaz', async () => {
    const recusada = await planilha();
    const falhou = await s.previa(recusada.linhas);
    await s.entradaManual(recusada.pb, 1);
    await s.confirmar(falhou.id);
    const entrou = await confirmada();
    const mensagens = (await s.linhasDoJob(falhou.id)).map((l) => l.errors[0].message);
    for (const id of [falhou.id, entrou.id]) await envelhecer(id);

    await getFactory().getCadastroImportRetentionService().run();

    expect((await s.linhasDoJob(falhou.id)).map((l) => l.errors[0].message)).toEqual(mensagens);
    expect(await prisma.accountingDataExchangeRow.count({ where: { jobId: { in: [falhou.id, entrou.id] }, NOT: { rawJson: '' } } })).toBe(0);
    expect(await s.ler(entrou.id)).toMatchObject({ status: 'COMMITTED', personalDataPurged: true, stock: { totalCents: 16_000 } });
    expect((await s.desfazer(entrou.id)).body.data).toMatchObject({ status: 'UNDONE', undoneRows: 2 });
    expect(await estoque(entrou.pa)).toEqual([[0, 0, 0]]);
  });
});

describe('volume', () => {
  it('501 linhas é 400 com o limite na mensagem; 500 entram num ajuste só', async () => {
    const skus = Array.from({ length: 500 }, (_, i) => `V-${i}`);
    const idDe = (sku: string) => `cvol${sku.slice(2).padStart(21, '0')}`; // formato de registro: o campo de relação confere
    await prisma.dynamicTableData.createMany({ data: skus.map((sku) => ({ id: idDe(sku), dynamicTableId: s.tabelas.products, data: { name: sku, sku, usageType: 'Sale' } })) });
    await prisma.dynamicTableData.createMany({ data: skus.map((sku) => ({ dynamicTableId: s.tabelas.productUnits, data: { productId: idDe(sku), unitId: s.unitId, stock: 0 } })) });
    const linhas = skus.map((sku, i) => `${sku};${i + 1};0,01`);
    const demais = await s.enviar([...linhas, 'A;1;1']);
    expect([demais.status, demais.body]).toMatchObject([400, { code: 'IMPORT_TOO_MANY_ROWS', details: { rows: 501, max: 500 }, message: expect.stringMatching(/o limite é 500/) }]);

    const inicio = Date.now();
    const { id, stock } = await s.previa(linhas);
    const previa = Date.now() - inicio;
    const res = await s.confirmar(id);
    // eslint-disable-next-line no-console
    console.info(`500 linhas: prévia ${previa} ms, confirmação ${Date.now() - inicio - previa} ms`);
    expect([stock?.totalCents, res.body.data]).toMatchObject([125_250, { status: 'COMMITTED', committedRows: 500, stock: { totalCents: 125_250 } }]);
    // Máquina ocupada pode passar dos 5 s de um lote físico (lacuna 23ee): o ajuste fica parado, à vista, e a retomada termina.
    const { adjustmentId, adjustmentStatus } = res.body.data.stock;
    if (adjustmentStatus !== 'APPLIED') await servico().resume(s.scope(), adjustmentId);
    expect(await s.ler(id)).toMatchObject({ status: 'COMMITTED', stock: { adjustmentStatus: 'APPLIED' } });
    expect((await s.ajustesDoJob(id)).map((a) => a.lines.length)).toEqual([500]);
    expect(await estoque(idDe('V-0'), idDe('V-499'))).toEqual([[1, 1, 1], [500, 500, 500]]);
  }, 180_000);
});
