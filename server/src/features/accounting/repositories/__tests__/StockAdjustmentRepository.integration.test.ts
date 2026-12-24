/**
 * BE-INCR-ESTOQUE-COM-VALOR EV-4: documento de ajuste no SQLite real.
 *   - a migração `20261227120000_stock_adjustment` cria as duas tabelas e os índices, e reaplicada não falha;
 *   - o repositório grava na transação de quem chama, uma chave por unidade, e a posse é uma escrita condicional.
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { PrismaClient } from 'generated/prisma';
import prisma from '@/lib/prisma';
import { pushTestSchema, seedUser } from '@test/helpers';
import { applyMigrations, MIGRATIONS_DIR } from '@test/helpers/migrations';
import { resolveAccountingScopeInternal } from '@/features/accounting/models/resolveAccountingScopeInternal';
import { StockAdjustmentRepository } from '../StockAdjustmentRepository';
import type { CreateStockAdjustmentData } from '../IStockAdjustmentRepository';

const TARGET = '20261227120000_stock_adjustment';
const repo = new StockAdjustmentRepository();
let donoId: string;
let outroId: string;
const scope = (userId = donoId, unitId = 'u1') => resolveAccountingScopeInternal({ userId }, unitId);
const em = (ms: number) => new Date(Date.UTC(2026, 5, 15, 12) + ms);

const dados = (clientKey: string, over: Partial<CreateStockAdjustmentData> = {}): CreateStockAdjustmentData => ({
  clientKey,
  bodyHash: 'h',
  kind: 'OPENING',
  status: 'APPLYING',
  occurredOn: '2026-06-15',
  note: null,
  valueCents: 12_000,
  postCents: 12_000,
  leaseOwner: null,
  leaseUntil: null,
  lines: [{ productRef: 'p1', qtyDelta: 10, valueCents: 12_000, unitCostCents: 1_200 }],
  ...over,
});
const criar = (key: string, over?: Partial<CreateStockAdjustmentData>, s = scope()) => prisma.$transaction((tx) => repo.create(s, dados(key, over), tx));

beforeAll(async () => {
  pushTestSchema();
  donoId = (await seedUser({ username: 'aj-repo' })).id;
  outroId = (await seedUser({ username: 'aj-repo-2' })).id;
}, 60_000);

afterAll(() => prisma.$disconnect());

describe('StockAdjustmentRepository', () => {
  it('grava cabeçalho e linhas em centavos inteiros e relê pela chave', async () => {
    const criado = await criar('k1');
    const lido = await repo.findByClientKey(scope(), 'k1');
    expect(lido?.id).toBe(criado.id);
    expect(lido).toMatchObject({ status: 'APPLYING', valueCents: 12_000n, coveredCents: 0n, postCents: 12_000n, entryId: null, blockedReason: null, createdById: donoId });
    expect(lido?.lines).toHaveLength(1);
    expect(lido?.lines[0]).toMatchObject({ productRef: 'p1', qtyDelta: 10, valueCents: 12_000n, unitCostCents: 1_200n });
  });

  it('vive na transação de quem chama: ela desfaz, não sobra cabeçalho nem linha', async () => {
    await expect(
      prisma.$transaction(async (tx) => {
        await repo.create(scope(), dados('k-desfeito'), tx);
        throw new Error('desfaz');
      }),
    ).rejects.toThrow('desfaz');
    expect(await repo.findByClientKey(scope(), 'k-desfeito')).toBeNull();
    expect(await prisma.stockAdjustmentLine.count({ where: { adjustment: { clientKey: 'k-desfeito' } } })).toBe(0);
  });

  it('a mesma chave na mesma unidade não grava duas vezes; em outra unidade ou outro dono, grava', async () => {
    await criar('k-dup');
    await expect(criar('k-dup')).rejects.toMatchObject({ code: 'P2002' });
    await expect(criar('k-dup', {}, scope(donoId, 'u2'))).resolves.toBeDefined();
    await expect(criar('k-dup', {}, scope(outroId))).resolves.toBeDefined();
  });

  it('não lê o ajuste de outro dono nem de outra unidade', async () => {
    const { id } = await criar('k-escopo');
    expect(await repo.findById(scope(), id)).not.toBeNull();
    expect(await repo.findById(scope(outroId), id)).toBeNull();
    expect(await repo.findById(scope(donoId, 'u2'), id)).toBeNull();
    expect((await repo.findByClientKey(scope(), 'k-escopo'))?.id).toBe(id);
    expect(await repo.findByClientKey(scope(outroId), 'k-escopo')).toBeNull();
    expect(await repo.findByClientKey(scope(donoId, 'u2'), 'k-escopo')).toBeNull();
  });
});

describe(`migração ${TARGET}`, () => {
  const db = path.join(os.tmpdir(), `stock-adjustment-${process.pid}-${Date.now()}.db`);
  let client: PrismaClient | undefined;
  const abrir = () => (client = new PrismaClient({ datasourceUrl: `file:${db}` }));
  const objetos = async (c: PrismaClient) =>
    (await c.$queryRawUnsafe<Array<{ name: string }>>("SELECT name FROM sqlite_master WHERE name LIKE 'stock\\_adjustment%' ESCAPE '\\' ORDER BY name")).map((r) => r.name);

  afterAll(async () => {
    await client?.$disconnect();
    for (const f of [db, `${db}-journal`]) fs.rmSync(f, { force: true, maxRetries: 10, retryDelay: 200 });
  });

  it('cria as duas tabelas com os índices, e reaplicada não falha nem perde dado', async () => {
    const todas = fs.readdirSync(MIGRATIONS_DIR).filter((d) => fs.existsSync(path.join(MIGRATIONS_DIR, d, 'migration.sql'))).sort();
    expect(todas).toContain(TARGET);
    applyMigrations(db, todas.slice(0, todas.indexOf(TARGET)));
    expect(await objetos(abrir())).toEqual([]);
    await client!.$disconnect();

    applyMigrations(db, [TARGET]);
    expect(await objetos(abrir())).toEqual([
      'stock_adjustment_lines',
      'stock_adjustment_lines_adjustmentId_productRef_key',
      'stock_adjustments',
      'stock_adjustments_userId_unitId_clientKey_key',
      'stock_adjustments_userId_unitId_status_idx',
    ]);
    // As colunas que vieram depois (`reversalReason`): o client gerado grava a tabela como ela é hoje.
    await client!.$disconnect();
    applyMigrations(db, todas.slice(todas.indexOf(TARGET) + 1));
    const c = abrir();
    const u = await c.user.create({ data: { name: 'm', username: 'm', email: 'm@test.local', password: 'x' } });
    await c.stockAdjustment.create({
      data: { userId: u.id, unitId: 'u', clientKey: 'k', bodyHash: 'h', kind: 'OPENING', occurredOn: '2026-06-15', valueCents: 1n, postCents: 1n, createdById: u.id, lines: { create: [{ productRef: 'p', qtyDelta: 1, valueCents: 1n }] } },
    });
    await c.$disconnect();

    expect(() => applyMigrations(db, [TARGET])).not.toThrow();
    const depois = await abrir().stockAdjustment.findMany({ include: { lines: true } });
    expect(depois).toHaveLength(1);
    expect(depois[0]).toMatchObject({ status: 'DRAFT', coveredCents: 0n });
    expect(depois[0]!.lines).toHaveLength(1);
  }, 180_000);
});
