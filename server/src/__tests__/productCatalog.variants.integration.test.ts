/**
 * Variações de produto (cor e tamanho), pela API real (BE-INCR-CADASTRO-PRODUTO, CP-22 a CP-24; critérios 28 a 33).
 */
import request from 'supertest';
import prisma from '@/lib/prisma';
import { getFactory } from '@/lib/factory';
import { DynamicTableRepository } from '@/features/dynamicTables/repositories/DynamicTableRepository';
import { makeApp, pushTestSchema, authHeader } from '@test/helpers';
import { systemStockEntry } from '@test/helpers/stockEntry';

const app = makeApp();

type Data = Record<string, unknown>;
interface Account {
  user: { id: string; username: string };
  unitId: string;
  otherUnitId: string;
  tables: Record<string, string>;
}
let dona: Account;
let vizinha: Account;

async function account(username: string): Promise<Account> {
  const u = await prisma.user.create({ data: { name: username, username, email: `${username}@test.local`, password: 'x', role: 'USER' } });
  const user = { id: u.id, username: u.username };
  const res = await request(app).post('/api/dashboard/create').set(authHeader(user)).send({ suiteKey: 'beautySalon', unit: { name: 'Matriz' } });
  expect(res.status).toBe(201);
  const tables: Record<string, string> = {};
  for (const n of ['units', 'products', 'productUnits', 'stockMovements']) {
    tables[n] = (await prisma.dynamicTable.findFirstOrThrow({ where: { userId: user.id, internalName: n } })).id;
  }
  const a = { user, unitId: res.body.data.unitId, otherUnitId: '', tables };
  const matriz = (await prisma.dynamicTableData.findUniqueOrThrow({ where: { id: a.unitId } })).data as Data;
  return { ...a, otherUnitId: await created(a, 'units', { ...matriz, name: 'Filial' }) };
}
async function created(a: Account, table: string, data: Data): Promise<string> {
  const res = await request(app).post(`/api/dynamic-tables/${a.tables[table]}/data`).set(authHeader(a.user)).send({ data });
  expect({ status: res.status, corpo: res.status === 201 ? '' : JSON.stringify(res.body) }).toEqual({ status: 201, corpo: '' });
  return res.body.data.id;
}
const rows = async (a: Account, table: string) =>
  (await prisma.dynamicTableData.findMany({ where: { dynamicTableId: a.tables[table], deletedAt: null } })).map((r) => ({ id: r.id, data: r.data as Data }));
const unitsOf = async (a: Account, productId: string) => (await rows(a, 'productUnits')).filter((r) => r.data.productId === productId);
const membersOf = async (a: Account, group: string) => (await rows(a, 'products')).filter((r) => r.data.variantGroup === group && r.id !== group);
const total = async (a: Account) => ({ products: (await rows(a, 'products')).length, productUnits: (await rows(a, 'productUnits')).length });

const variants = (a: Account, productId: string, body: Data) =>
  request(app).post(`/api/product-catalog/products/${productId}/variants`).set(authHeader(a.user)).send({ unitId: a.unitId, ...body });
const retryProfiles = (a: Account, productId: string) =>
  request(app).post(`/api/product-catalog/products/${productId}/variants/fiscal-profiles`).set(authHeader(a.user)).send({ unitId: a.unitId });

/** Produto com saldo 9 na matriz e preço 12,00 nas duas unidades. */
async function esmalte(a: Account, data: Data = {}): Promise<string> {
  const id = await created(a, 'products', { name: 'Esmalte', brand: 'Marca A', category: 'Unhas', usageType: 'Sale', unitOfMeasure: 'FR', ...data });
  await systemStockEntry(a.user.id, a.tables.stockMovements, { productId: id, unitId: a.unitId, type: 'In', quantity: 9 });
  for (const row of await unitsOf(a, id)) {
    const res = await request(app).put(`/api/dynamic-tables/${a.tables.productUnits}/data/${row.id}`).set(authHeader(a.user)).send({ data: { salePrice: 12 } });
    expect(res.status).toBe(200);
  }
  return id;
}
const perfil = { ncm: '33043000', cest: '2800100', origem: 0, cfopPadrao: '5102', csosn: '102', cEan: '7891000315507', uCom: 'UN', cstPis: '49', cstCofins: '49', xProd: 'ESMALTE PADRAO' };
async function comPerfil(a: Account, productId: string) {
  const url = `/api/accounting/product-fiscal-profiles/${productId}`;
  const centro = await request(app).put(url).set(authHeader(a.user)).send({ unitId: a.unitId, ...perfil });
  expect({ status: centro.status, corpo: centro.status === 200 ? '' : JSON.stringify(centro.body) }).toEqual({ status: 200, corpo: '' });
  await getFactory().getBrProductFiscalProfileService().upsert(
    await getFactory().getAccountingScopeResolver().resolve({ userId: a.user.id }, a.unitId, { access: 'write' }), productId, { unitId: a.unitId, cAtivSN: '02' } as never);
}
const perfis = async (ids: string[]) =>
  prisma.productFiscalProfile.findMany({ where: { productRef: { in: ids }, deletedAt: null }, include: { br: true } });

beforeAll(async () => {
  pushTestSchema();
  dona = await account('variacao-dona');
  vizinha = await account('variacao-vizinha');
}, 120000);
afterEach(() => jest.restoreAllMocks());
afterAll(async () => {
  await prisma.$disconnect();
});

describe('gerar variações (CP-23)', () => {
  it('cada cor vira um produto com saldo 0 e o preço da origem; a origem fica como estava (critério 28)', async () => {
    const id = await esmalte(dona);
    const [antes] = (await rows(dona, 'products')).filter((r) => r.id === id);
    const estoqueAntes = await unitsOf(dona, id);

    const res = await variants(dona, id, { colors: ['Vermelho', 'Nude'] });
    expect({ status: res.status, corpo: res.status === 201 ? '' : JSON.stringify(res.body) }).toEqual({ status: 201, corpo: '' });
    expect(res.body.data).toMatchObject({
      variantGroup: id,
      created: [
        { name: 'Esmalte Vermelho', color: 'Vermelho', size: null },
        { name: 'Esmalte Nude', color: 'Nude', size: null },
      ],
      skipped: [],
    });

    const novas = await membersOf(dona, id);
    expect(novas.map((r) => r.id).sort()).toEqual(res.body.data.created.map((c: { id: string }) => c.id).sort());
    for (const nova of novas) {
      expect(nova.data).toMatchObject({ brand: 'Marca A', category: 'Unhas', usageType: 'Sale', unitOfMeasure: 'FR', isActive: true, variantGroup: id });
      const linhas = await unitsOf(dona, nova.id);
      expect(linhas.map((l) => l.data.unitId).sort()).toEqual([dona.unitId, dona.otherUnitId].sort());
      for (const l of linhas) expect(l.data).toMatchObject({ salePrice: 12, stock: 0, reserved: 0 });
    }
    const [depois] = (await rows(dona, 'products')).filter((r) => r.id === id);
    expect(depois.data).toEqual({ ...antes.data, variantGroup: id });
    expect(await unitsOf(dona, id)).toEqual(estoqueAntes);
    expect(estoqueAntes.find((l) => l.data.unitId === dona.unitId)!.data.stock).toBe(9);

    const evento = await prisma.auditEvent.findFirstOrThrow({ where: { scopeUserId: dona.user.id, eventType: 'product_catalog.variants_created' } });
    expect(evento).toMatchObject({ unitId: dona.unitId, targetId: id, actorUserId: dona.user.id });
    expect(JSON.parse(evento.payload)).toEqual({ created: '2', skipped: '0' });
  });

  it('repetir não cria nada, nem com outra caixa ou espaço (critério 29)', async () => {
    const id = await esmalte(dona);
    expect((await variants(dona, id, { colors: ['Vermelho', 'Nude'] })).body.data.created).toHaveLength(2);
    const antes = await total(dona);
    const res = await variants(dona, id, { colors: [' vermelho ', 'NUDE', 'nude'] });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ created: [], skipped: [{ color: 'vermelho', size: null }, { color: 'NUDE', size: null }] });
    expect(await total(dona)).toEqual(antes);
  });

  it('a cor da própria origem conta como existente, sai do nome das novas, e vale para quem pede pela variação', async () => {
    const id = await esmalte(dona, { name: 'Esmalte Vermelho' });
    const res = await variants(dona, id, { colors: ['Vermelho', 'Nude'], origin: { color: 'Vermelho' } });
    expect(res.body.data).toMatchObject({ created: [{ name: 'Esmalte Nude' }], skipped: [{ color: 'Vermelho', size: null }] });
    expect((await rows(dona, 'products')).find((r) => r.id === id)!.data).toMatchObject({ name: 'Esmalte Vermelho', color: 'Vermelho', variantGroup: id });

    const daVariacao = await variants(dona, res.body.data.created[0].id, { colors: ['Preto', 'Nude'] });
    expect(daVariacao.body.data).toMatchObject({ variantGroup: id, created: [{ name: 'Esmalte Preto' }], skipped: [{ color: 'Nude' }] });

    const repetida = await variants(dona, id, { colors: ['Azul'], origin: { color: 'nude' } });
    expect({ status: repetida.status, code: repetida.body.code }).toEqual({ status: 400, code: 'VARIANT_ALREADY_EXISTS' });
  });

  it('campo próprio da conta também é copiado; código interno e código de barras não', async () => {
    const id = await esmalte(dona, { sku: 'ESM-1', barcode: '96385074', description: 'Seca rápido' });
    const res = await variants(dona, id, { sizes: ['8 ml'] });
    const [nova] = await membersOf(dona, id);
    expect(res.body.data.created).toEqual([{ id: nova.id, name: 'Esmalte 8 ml', color: null, size: '8 ml' }]);
    expect(nova.data).toMatchObject({ description: 'Seca rápido', size: '8 ml' });
    expect(nova.data.sku ?? null).toBeNull();
    expect(nova.data.barcode ?? null).toBeNull();
  });

  it('falhou a 4ª, nenhuma fica (critério 30)', async () => {
    const id = await esmalte(dona);
    const antes = await total(dona);
    const original = DynamicTableRepository.prototype.createData;
    let n = 0;
    jest.spyOn(DynamicTableRepository.prototype, 'createData').mockImplementation(function (this: DynamicTableRepository, tableId, data) {
      if (tableId === dona.tables.products && ++n === 4) throw new Error('disco cheio');
      return original.call(this, tableId, data);
    });
    const res = await variants(dona, id, { colors: ['A', 'B', 'C'], sizes: ['P', 'M'] });
    expect(res.status).toBe(500);
    expect(n).toBe(4);
    expect(await total(dona)).toEqual(antes);
    expect((await rows(dona, 'products')).find((r) => r.id === id)!.data.variantGroup ?? null).toBeNull();
  });

  it('dois pedidos juntos não duplicam combinação (critério 31)', async () => {
    const id = await esmalte(dona);
    const pedidos = await Promise.all([variants(dona, id, { colors: ['A', 'B'] }), variants(dona, id, { colors: ['A', 'B'] })]);
    // No SQLite do CI o perdedor pode receber o erro de banco ocupado; nunca uma segunda linha.
    expect(pedidos.filter((r) => r.status === 201).length).toBeGreaterThanOrEqual(1);
    expect((await membersOf(dona, id)).map((r) => r.data.color).sort()).toEqual(['A', 'B']);
  });

  it('recusa lista vazia, mais de 100 combinações, produto e unidade de outra conta (critério 32)', async () => {
    const id = await esmalte(dona);
    const antes = await total(dona);
    const lista = (n: number) => Array.from({ length: n }, (_, i) => `v${i}`);
    expect((await variants(dona, id, { colors: [], sizes: [] })).status).toBe(400);
    expect((await variants(dona, id, { colors: ['  '] })).status).toBe(400);
    const demais = await variants(dona, id, { colors: lista(17), sizes: lista(6) });
    expect({ status: demais.status, code: demais.body.code, details: demais.body.details }).toEqual({
      status: 400, code: 'TOO_MANY_VARIANTS', details: { code: 'TOO_MANY_VARIANTS', requested: 102, max: 100 },
    });
    expect((await variants(vizinha, id, { colors: ['A'] })).status).toBe(404);
    expect((await variants(dona, id, { colors: ['A'], unitId: vizinha.unitId })).status).toBe(404);
    expect((await retryProfiles(vizinha, id)).status).toBe(404);
    expect(await total(dona)).toEqual(antes);
  });

  it('conta sem os campos de variação é recusada, em vez de duplicar a cada pedido', async () => {
    const id = await esmalte(vizinha);
    const table = await prisma.dynamicTable.findUniqueOrThrow({ where: { id: vizinha.tables.products } });
    const schema = table.schema as { fields: Array<{ name: string }> };
    await prisma.dynamicTable.update({ where: { id: table.id }, data: { schema: { ...schema, fields: schema.fields.filter((f) => f.name !== 'variantGroup') } as never } });
    const antes = await total(vizinha);
    const res = await variants(vizinha, id, { colors: ['A'] });
    expect({ status: res.status, code: res.body.code }).toEqual({ status: 400, code: 'VARIANT_FIELDS_MISSING' });
    expect(await total(vizinha)).toEqual(antes);
    await prisma.dynamicTable.update({ where: { id: table.id }, data: { schema: schema as never } });
  });
});

describe('perfil fiscal das variações (CP-24)', () => {
  it('copia o perfil e o dado brasileiro, sem código de barras nem descrição da nota', async () => {
    const id = await esmalte(dona);
    await comPerfil(dona, id);
    const res = await variants(dona, id, { colors: ['Vermelho', 'Nude'] });
    expect(res.body.data.fiscalProfiles).toEqual({ copied: 2, missing: [], skippedReason: null });
    const copias = await perfis(res.body.data.created.map((c: { id: string }) => c.id));
    expect(copias).toHaveLength(2);
    for (const c of copias) {
      expect(c).toMatchObject({ ncm: '33043000', cest: '2800100', cfopPadrao: '5102', csosn: '102', uCom: 'UN', cEan: null, xProd: null, br: { cAtivSN: '02' } });
    }
  });

  it('sem perfil na origem, ou sem pedir a cópia, as variações nascem e a resposta diz por quê', async () => {
    const id = await esmalte(dona);
    const semPerfil = (await variants(dona, id, { colors: ['Vermelho'] })).body.data;
    expect(semPerfil.fiscalProfiles).toEqual({ copied: 0, missing: [semPerfil.created[0].id], skippedReason: 'NO_SOURCE_PROFILE' });
    const semPedir = (await variants(dona, id, { colors: ['Nude'], copyFiscalProfile: false })).body.data;
    expect(semPedir.fiscalProfiles).toEqual({ copied: 0, missing: [semPedir.created[0].id], skippedReason: 'NOT_REQUESTED' });
  });

  it('a cópia que falhou fica listada, e a retomada preenche só ela (critério 33)', async () => {
    const id = await esmalte(dona);
    await comPerfil(dona, id);
    const br = getFactory().getBrProductFiscalProfileService();
    const original = br.copyFrom.bind(br);
    let n = 0;
    // Falha no dado brasileiro, o segundo passo: o perfil do centro daquela variação tem de voltar junto.
    jest.spyOn(br, 'copyFrom').mockImplementation(async (...args) => {
      if (++n === 2) throw new Error('disco cheio');
      return original(...args);
    });
    const { created: novas, fiscalProfiles } = (await variants(dona, id, { colors: ['A', 'B', 'C'] })).body.data;
    expect(novas).toHaveLength(3);
    expect(fiscalProfiles).toEqual({ copied: 2, missing: [expect.any(String)], skippedReason: null });
    const ids = novas.map((c: { id: string }) => c.id);
    expect((await perfis(ids)).map((p) => p.productRef)).not.toContain(fiscalProfiles.missing[0]);
    expect(await perfis(ids)).toHaveLength(2);

    jest.restoreAllMocks();
    const retomada = await retryProfiles(dona, id);
    expect({ status: retomada.status, data: retomada.body.data }).toEqual({ status: 200, data: { copied: 1, missing: [] } });
    expect(await perfis(ids)).toHaveLength(3);
    expect((await retryProfiles(dona, id)).body.data).toEqual({ copied: 0, missing: [] });
  });
});

describe('tamanho máximo', () => {
  it('100 combinações numa chamada terminam dentro do prazo da transação', async () => {
    const id = await esmalte(dona);
    await comPerfil(dona, id);
    const t0 = Date.now();
    const res = await variants(dona, id, { colors: Array.from({ length: 20 }, (_, i) => `Cor ${i}`), sizes: ['PP', 'P', 'M', 'G', 'GG'] });
    const ms = Date.now() - t0;
    expect(res.body.data.created).toHaveLength(100);
    expect(res.body.data.fiscalProfiles).toEqual({ copied: 100, missing: [], skippedReason: null });
    expect(ms).toBeLessThan(30000);
    process.stdout.write(`100 variações, 2 unidades: ${ms} ms\n`);
  }, 60000);
});
