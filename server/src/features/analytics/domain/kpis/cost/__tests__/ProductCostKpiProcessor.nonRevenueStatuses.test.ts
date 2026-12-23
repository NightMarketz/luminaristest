/**
 * Guarda da L-20261223-043139-2669: o custo de produtos não conta item de venda cancelada, devolvida ou em rascunho, em
 * nenhum número do cartão (atual, anterior, histórico e ids do detalhe). Usa a configuração real do preset.
 */
import { analyticsService } from '../../../../services/AnalyticsService';
import { getProcessor, type ChartPreset, type TableDataRow } from '../../../core';
import '../..';
import '../../../dynamic';
import { tablePresetSuites, composeSuiteDefaultTables } from '@/features/dynamicTables/public/presets';
import type { ITableSchema } from '@/features/dynamicTables/public/dynamicTable.types';

const NOW = '2026-06-15T12:00:00Z';
const MES_ATUAL = '2026-06-10T12:00:00Z';
const MES_ANTERIOR = '2026-05-10T12:00:00Z';

const suite = tablePresetSuites.services.beautySalon;
const tables = composeSuiteDefaultTables(suite);
const tableMap = new Map(Object.keys(tables).map((k) => [k, k]));
const schemas = new Map<string, ITableSchema>(Object.entries(tables).map(([k, t]) => [k, t.schema as ITableSchema]));
const chart: ChartPreset = analyticsService
  .getDynamicPresetGroups(tableMap, schemas, suite.key)
  .flatMap((g) => g.charts)
  .find((c) => c.processor === 'productCostKpis')!;

interface Venda {
  headers: TableDataRow[];
  items: TableDataRow[];
}

/** Uma venda no mês atual e uma no anterior, com um item cada. */
function vendas(id: string, status: string | undefined, paymentStatus = 'Paid'): Venda {
  const rows = [MES_ATUAL, MES_ANTERIOR].map((date, i) => ({
    header: { id: `${id}${i}`, data: { ...(status ? { status } : {}), paymentStatus, date } },
    item: { id: `${id}${i}-i`, data: { saleId: `${id}${i}`, productId: 'prod', quantity: 2, unitPrice: 30 } },
  }));
  return { headers: rows.map((r) => r.header), items: rows.map((r) => r.item) };
}

const movements: TableDataRow[] = [
  { id: 'm1', data: { type: 'In', reason: 'Purchase', productId: 'prod', quantity: 10, cost: 50, date: '2026-05-01T12:00:00Z' } },
];

async function run(massa: Venda[]) {
  const table = { id: 'stockMovements', presetKey: 'stockMovements', schema: { fields: [] } } as never;
  const byTable: Record<string, TableDataRow[]> = {
    sales: massa.flatMap((v) => v.headers),
    saleItems: massa.flatMap((v) => v.items),
  };
  const points = await getProcessor(chart.processor)!({
    table,
    schema: { fields: [] },
    rows: movements,
    params: { ...chart.params, referenceDate: NOW, timeZone: 'UTC' },
    fetchByPresetTableKey: async (k: string) => ({
      table,
      schema: { fields: [] },
      rows: byTable[k.replace('@@PRESET_TABLE_KEY::', '')] ?? [],
    }),
  });
  return points.map((p) => ({
    name: p.name,
    value: p.value,
    previousValue: p.previousValue,
    recordIds: p.recordIds,
    historico: p.fullRecords?.records.map((r) => [r.id, r.data.value]).filter(([, v]) => v !== 0),
  }));
}

const finalized = vendas('f', 'Finalized');

describe('productCostKpis — só venda que sai de fato', () => {
  it('cancelada, devolvida e rascunho saem do atual, do anterior, do histórico e dos ids', async () => {
    const soFinalizada = await run([finalized]);
    expect(soFinalizada[0]).toMatchObject({
      name: 'Custo Variável Total',
      value: 10,
      previousValue: 10,
      recordIds: ['m1', 'f0-i'],
      historico: [['2026-05', 10], ['2026-06', 10]],
    });
    expect(await run([finalized, vendas('r', 'Returned'), vendas('x', 'Cancelled'), vendas('d', 'Draft', 'Pending')])).toEqual(
      soFinalizada
    );
  });

  it('controle: finalizada ainda não paga, sem situação gravada e sem venda encontrada continuam contando', async () => {
    const orfao: Venda = {
      headers: [],
      items: [{ id: 'o-i', data: { saleId: 'sumiu', productId: 'prod', quantity: 2, unitPrice: 30, date: MES_ATUAL } }],
    };
    const [custo] = await run([vendas('p', 'Finalized', 'Pending'), vendas('s', undefined), orfao]);
    expect(custo).toMatchObject({ value: 30, previousValue: 20, recordIds: ['m1', 'p0-i', 's0-i', 'o-i'] });
  });
});
