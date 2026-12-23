/**
 * Guarda da L-20261223-043137-bf8b: as análises por item de venda não contam item de venda cancelada, devolvida ou em
 * rascunho, mesmo paga. Roda a configuração REAL do preset e percorre tudo o que ele entrega para `saleItems`, sem lista
 * no teste: análise nova sem o filtro derruba o teste.
 */
import { analyticsService } from '../AnalyticsService';
import { getProcessor, type ChartDataPoint, type ChartPreset, type TableDataRow } from '../../domain/core';
import '../../domain/kpis';
import '../../domain/dynamic';
import { tablePresetSuites, composeSuiteDefaultTables } from '@/features/dynamicTables/public/presets';
import type { ITableSchema } from '@/features/dynamicTables/public/dynamicTable.types';

const NOW = '2026-06-15T12:00:00Z';

const suite = tablePresetSuites.services.beautySalon;
const tables = composeSuiteDefaultTables(suite);
const tableMap = new Map(Object.keys(tables).map((k) => [k, k]));
const schemas = new Map<string, ITableSchema>(Object.entries(tables).map(([k, t]) => [k, t.schema as ITableSchema]));

const charts: ChartPreset[] = analyticsService
  .getDynamicPresetGroups(tableMap, schemas, suite.key)
  .flatMap((g) => g.charts);
const itemCharts = charts.filter((c) => c.key.startsWith('saleItems.'));

function saleRows(id: string, status: string | undefined, paymentStatus = 'Paid') {
  const header: TableDataRow = {
    id,
    data: { ...(status ? { status } : {}), paymentStatus, date: '2026-06-10T12:00:00Z', totalAmount: 100 },
  };
  const items: TableDataRow[] = [
    { id: `${id}-p`, data: { saleId: id, itemType: 'Product', productId: 'prod', quantity: 2, unitPrice: 30 } },
    {
      id: `${id}-s`,
      data: {
        saleId: id,
        itemType: 'Service',
        serviceId: 'serv',
        responsibleEmployeeId: 'emp',
        quantity: 1,
        unitPrice: 40,
      },
    },
  ];
  return { header, items };
}

type Massa = Array<ReturnType<typeof saleRows>>;

const fixtures: Record<string, TableDataRow[]> = {
  stockMovements: [
    { id: 'm1', data: { type: 'In', reason: 'Purchase', productId: 'prod', quantity: 10, cost: 50, date: '2026-06-01T12:00:00Z' } },
  ],
  services: [{ id: 'serv', data: { name: 'Corte', duration: 60 } }],
  employees: [{ id: 'emp', data: { name: 'Ana', monthlyCost: 1600 } }],
};

beforeAll(() => jest.useFakeTimers({ now: new Date(NOW) }));
afterAll(() => jest.useRealTimers());

async function run(c: ChartPreset, massa: Massa, params: Record<string, unknown> = c.params ?? {}) {
  const processor = getProcessor(c.processor);
  if (!processor) throw new Error(`processador ${c.processor} ausente`);
  const byTable: Record<string, TableDataRow[]> = {
    ...fixtures,
    sales: massa.map((s) => s.header),
    saleItems: massa.flatMap((s) => s.items),
  };
  const table = { id: 'saleItems', presetKey: 'saleItems', schema: schemas.get('saleItems')! } as never;
  const points = await processor({
    table,
    schema: schemas.get('saleItems')!,
    rows: byTable.saleItems,
    params: { ...params, referenceDate: NOW, timeZone: 'UTC' },
    fetchByPresetTableKey: async (k: string) => ({
      table,
      schema: { fields: [] },
      rows: byTable[k.replace('@@PRESET_TABLE_KEY::', '')] ?? [],
    }),
  });
  return points.map((p: ChartDataPoint) => ({ name: p.name, value: p.value, recordIds: p.recordIds }));
}

const chart = (key: string): ChartPreset => {
  const found = itemCharts.find((c) => c.key === `saleItems.${key}`);
  if (!found) throw new Error(`análise saleItems.${key} não veio do preset`);
  return found;
};
const total = (points: Array<{ value: number }>) => points.reduce((s, p) => s + p.value, 0);

/** A config de antes desta correção: sem o filtro por `header.status` e sem `excludeStatuses`. */
function semFiltroDeSituacao(params: Record<string, unknown>): Record<string, unknown> {
  const { excludeStatuses: _fora, pipeline, ...rest } = params;
  const spec = pipeline as { filters?: Array<{ field: string }> } | undefined;
  return spec
    ? { ...rest, pipeline: { ...spec, filters: spec.filters?.filter((f) => f.field !== 'header.status') } }
    : rest;
}

const finalized = saleRows('f', 'Finalized');
const excluidas = [saleRows('r', 'Returned'), saleRows('x', 'Cancelled'), saleRows('d', 'Draft')];

it('o preset entrega análises por item', () => {
  expect(itemCharts.length).toBeGreaterThan(0);
});

describe.each(itemCharts.map((c) => [c.key, c] as const))('%s', (_key, c) => {
  it('devolvida, cancelada e rascunho (pagas) não entram', async () => {
    const soFinalizada = await run(c, [finalized]);
    expect(total(soFinalizada)).toBeGreaterThan(0);
    expect(await run(c, [finalized, ...excluidas])).toEqual(soFinalizada);
  });

  it('controle: sem situação excluída, igual à configuração sem o filtro', async () => {
    const massa = [finalized, saleRows('f2', 'Finalized', 'Pending'), saleRows('s', undefined)];
    expect(await run(c, massa)).toEqual(await run(c, massa, semFiltroDeSituacao(c.params ?? {})));
  });
});

it('lucro por produto, receita por item e custo batem na mesma massa', async () => {
  const soProduto = [finalized, ...excluidas].map((s) => ({ header: s.header, items: [s.items[0]] }));
  const recebido = total(await run(chart('productsMonthlyReceived'), soProduto));
  const lucro = total(await run(chart('productsProfitMonthly'), soProduto));
  expect({ recebido, lucro }).toEqual({ recebido: 60, lucro: 50 }); // 2 × 30, custo médio 5
  expect(total(await run(chart('typeComparison'), [finalized, ...excluidas]))).toBe(finalized.header.data.totalAmount);
});
