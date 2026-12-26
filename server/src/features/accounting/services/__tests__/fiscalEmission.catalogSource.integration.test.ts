/**
 * CP-19 (BE-INCR-CADASTRO-PRODUTO, CP-PR-4; critérios 23 a 25) — a NFC-e lê código de barras e unidade do cadastro do
 * produto quando o perfil fiscal os deixa vazios, SEM MOCK: venda, lançamento da ponte real, perfil e cadastro no SQLite.
 *
 * `nfcePerfilPreenchido.json` foi gravado com o código anterior a esta mudança: perfil preenchido emite igual, campo a
 * campo. O adaptador nulo grava `JSON.stringify(payload)`, então payload igual é documento igual.
 */
import fs from 'fs';
import path from 'path';
import prisma from '@/lib/prisma';
import request from 'supertest';
import { makeApp, pushTestSchema, authHeader } from '@test/helpers';
import { ApplicationFactory } from '@/lib/factory';
import type { AccountingScope } from '@/features/platform/public/accountingScope.types';
import { resolveAccountingScopeInternal } from '@/features/platform/public/resolveAccountingScopeInternal';
import { maybeSyncSaleFinalized } from '@/features/accounting/services/bridges/SaleSalesAccountingBridge';
import type { NfePayloadSemNumeracao } from '@/features/accounting/dtos/NfePayloadDto';

const FIXTURE = path.join(__dirname, 'fixtures', 'nfcePerfilPreenchido.json');
const DIA = '2026-12-10';
const app = makeApp();
const OLD_ENV = process.env;
let user: { id: string; username: string };
let UNIT: string;
let tables: Record<'sales' | 'saleItems' | 'units' | 'products', string>;
const scope = (): AccountingScope => resolveAccountingScopeInternal({ userId: user.id }, UNIT);
const emission = () => ApplicationFactory.getInstance().getFiscalDocumentEmissionService();

async function row(table: keyof typeof tables, data: Record<string, unknown>, id?: string) {
  return prisma.dynamicTableData.create({ data: { ...(id ? { id } : {}), dynamicTableId: tables[table], data: data as never } });
}
const produto = (id: string, extra: Record<string, unknown> = {}) => row('products', { name: `Produto ${id}`, price: 30, ...extra }, id);
const perfil = (productRef: string, over: Record<string, unknown> = {}) =>
  prisma.productFiscalProfile.create({
    data: {
      userId: user.id, productRef, ncm: '33051000', origem: 0, cfopPadrao: '5102', csosn: '102', uCom: 'UN', cEan: '7891000315507', cstPis: '49', cstCofins: '49', ...over,
    } as never,
  });

/** Venda finalizada pela ponte real, um item por produto. */
async function venda(...productIds: string[]): Promise<string> {
  const total = productIds.length * 60;
  const data = { status: 'Finalized', unitId: UNIT, totalAmount: total, currency: 'BRL', date: `${DIA}T00:00:00.000Z`, paymentStatus: 'Pending', paymentMethod: 'Pix' };
  const sale = await row('sales', data);
  for (const [i, productId] of productIds.entries()) {
    await row('saleItems', { saleId: sale.id, type: 'Product', productId, description: `item ${i}`, quantity: 2, unitPrice: 30 }, `${sale.id}-${i}`);
  }
  await maybeSyncSaleFinalized({ userId: user.id }, tables.sales, { id: sale.id, data });
  return sale.id;
}
async function itensDaNota(saleId: string) {
  const r = await emission().preview(scope(), saleId, 'NFCE');
  expect(r.faltantes).toEqual([]);
  return (r.payloads as NfePayloadSemNumeracao[])[0].infNFe.det.map((d) => d.prod);
}

beforeAll(() => pushTestSchema());
beforeAll(async () => {
  process.env = { ...OLD_ENV, DFE_PARTNER: 'null', DFE_PARTNER_ENV: 'homologacao' };
  // Só o relógio: a regra do Simples muda em 01/03/2027 e o teste não pode vencer com ela.
  jest.useFakeTimers({
    now: new Date(`${DIA}T15:00:00Z`),
    doNotFake: ['hrtime', 'nextTick', 'performance', 'queueMicrotask', 'setImmediate', 'clearImmediate', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'],
  });
  const u = await prisma.user.create({ data: { name: 'cp19', username: 'cp19', email: 'cp19@test.local', password: 'x', role: 'USER' } });
  user = { id: u.id, username: u.username };
  const created = await request(app).post('/api/dashboard/create').set(authHeader(user)).send({ suiteKey: 'beautySalon', unit: { name: 'Matriz' } });
  expect(created.status).toBe(201);
  const byName = async (n: string) => (await prisma.dynamicTable.findFirstOrThrow({ where: { userId: user.id, internalName: n } })).id;
  tables = { sales: await byName('sales'), saleItems: await byName('saleItems'), units: await byName('units'), products: await byName('products') };
  UNIT = (await row('units', { name: 'Matriz', cnpj: '11222333000181' })).id;
  await ApplicationFactory.getInstance().getPostingService().ensureChartOfAccounts(scope());
  await prisma.accountingPeriod.create({ data: { userId: user.id, unitId: UNIT, year: 2026, month: 12, status: 'OPEN', openedAt: new Date() } });
  await prisma.fiscalProfile.create({
    data: {
      userId: user.id, unitId: UNIT, regimeTributario: 'SIMPLES', pisCofinsRegime: 'SIMPLES', codMun: '3550308', inscricaoEstadual: '111222333444', razaoSocial: 'Salao Exemplo Ltda',
      enderLogradouro: 'Rua Exemplo', enderNumero: '100', enderBairro: 'Centro', enderMunicipio: 'Sao Paulo', enderCep: '01001000', nfceSerie: 3,
    },
  });
}, 180000);
afterAll(async () => {
  jest.useRealTimers();
  process.env = OLD_ENV;
  await prisma.$disconnect();
});

describe('NFC-e com código de barras e unidade do cadastro (CP-19)', () => {
  it('critério 23 — perfil preenchido: a nota é idêntica à de antes da mudança, e o cadastro diferente não entra', async () => {
    await produto('prod-cheio', { barcode: '4006381333931', unitOfMeasure: 'CX' });
    await perfil('prod-cheio', { uCom: 'FR' });
    await produto('prod-sem-gtin', { barcode: '96385074', unitOfMeasure: 'KG' });
    await perfil('prod-sem-gtin', { cEan: 'SEM GTIN' });

    const r = await emission().preview(scope(), await venda('prod-cheio', 'prod-sem-gtin'), 'NFCE');
    expect(r.faltantes).toEqual([]);
    if (process.env.GRAVAR_FIXTURE_NFCE) {
      fs.mkdirSync(path.dirname(FIXTURE), { recursive: true });
      fs.writeFileSync(FIXTURE, `${JSON.stringify(r.payloads[0], null, 2)}\n`);
    }
    expect(JSON.parse(JSON.stringify(r.payloads[0]))).toEqual(JSON.parse(fs.readFileSync(FIXTURE, 'utf8')));
  });

  it('critério 24 — perfil vazio: código e unidade saem do cadastro, nos campos comercial e tributável', async () => {
    await produto('prod-cadastro', { barcode: '7891000315507', unitOfMeasure: 'CX' });
    await perfil('prod-cadastro', { uCom: null, cEan: null });
    const [prod] = await itensDaNota(await venda('prod-cadastro'));
    expect(prod).toMatchObject({ cEAN: '7891000315507', cEANTrib: '7891000315507', uCom: 'CX', uTrib: 'CX' });
  });

  it.each([
    ['sem código de barras', undefined],
    ['com código de uso interno da loja (prefixo 2), que não é numeração global', '2000000000008'],
  ])('critério 24 — perfil vazio e cadastro %s: a nota diz SEM GTIN', async (caso, barcode) => {
    const id = `prod-sem-${barcode ?? 'codigo'}`;
    await produto(id, { unitOfMeasure: 'UN', ...(barcode ? { barcode } : {}) });
    await perfil(id, { uCom: null, cEan: null });
    const [prod] = await itensDaNota(await venda(id));
    expect(prod).toMatchObject({ cEAN: 'SEM GTIN', cEANTrib: 'SEM GTIN', uCom: 'UN' });
  });

  it('critério 25 — sem unidade no perfil nem no cadastro: bloqueia nomeando o produto e nenhum documento nasce', async () => {
    await produto('prod-sem-unidade', { barcode: '7891000315507' });
    await perfil('prod-sem-unidade', { uCom: null, cEan: null });
    const saleId = await venda('prod-sem-unidade');
    const falta = "produto 'Produto prod-sem-unidade': unidade de medida ausente ou com mais de 6 caracteres (cadastro do produto ou perfil fiscal)";
    expect((await emission().preview(scope(), saleId, 'NFCE')).faltantes).toEqual([falta]);
    await expect(emission().emit(scope(), saleId, 'NFCE')).rejects.toMatchObject({ details: { faltantes: [falta] } });
    expect(await prisma.fiscalDocument.count({ where: { saleId } })).toBe(0);
  });
});
