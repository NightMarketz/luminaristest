/**
 * Guarda da L-20261222-123137-b4cf e da L-20261223-042027-e6c7: venda devolvida (`Returned`, contra-receita na
 * contabilidade) e venda em rascunho (`Draft`) não são receita nos indicadores de venda. Roda a configuração REAL do preset (`getDynamicPresetGroups` → processador), sem
 * cópia: tirar uma situação do filtro de qualquer análise derruba o teste.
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

function chart(key: string): ChartPreset {
  const found = charts.find((c) => c.key === `sales.${key}`);
  if (!found) throw new Error(`análise sales.${key} não veio do preset`);
  return found;
}

function sale(id: string, status: string, paymentStatus: string, totalAmount: number): TableDataRow {
  return {
    id,
    data: {
      status,
      paymentStatus,
      totalAmount,
      discountAmount: 0,
      taxAmount: 0,
      date: '2026-06-10T12:00:00Z',
      dueDate: '2026-06-12T12:00:00Z',
      customerId: 'c1',
      campaignId: 'k1',
      channel: 'Online',
      revenueType: 'Operational',
      isNewCustomer: true,
      isLoyalCustomer: false,
    },
  };
}

const expense: TableDataRow = {
  id: 'e1',
  data: { amount: 40, category: 'Fixed Cost', paymentDate: '2026-06-05T12:00:00Z', paymentStatus: 'Paid' },
};

// temporalAggregation lê o relógio, não `referenceDate`.
beforeAll(() => jest.useFakeTimers({ now: new Date(NOW) }));
afterAll(() => jest.useRealTimers());

async function run(key: string, sales: TableDataRow[], expenses: TableDataRow[] = [expense]): Promise<ChartDataPoint[]> {
  const c = chart(key);
  const processor = getProcessor(c.processor);
  if (!processor) throw new Error(`processador ${c.processor} ausente`);
  const table = { id: 'sales', presetKey: 'sales', schema: schemas.get('sales')! } as never;
  return processor({
    table,
    schema: schemas.get('sales')!,
    rows: sales,
    params: { ...c.params, referenceDate: NOW, timeZone: 'UTC' },
    fetchByPresetTableKey: async (k: string) => {
      const name = k.replace('@@PRESET_TABLE_KEY::', '');
      const rows = name === 'sales' ? sales : name === 'expenses' ? expenses : [];
      return { table, schema: { fields: [] }, rows };
    },
  });
}

const value = (points: ChartDataPoint[], name: string) => points.find((p) => p.name === name)?.value;
const total = (points: ChartDataPoint[]) => points.reduce((s, p) => s + p.value, 0);

const finalized = sale('f', 'Finalized', 'Paid', 100);
const returnedPaid = sale('r', 'Returned', 'Paid', 300);
const returnedPending = sale('rp', 'Returned', 'Pending', 300);
const cancelled = sale('x', 'Cancelled', 'Pending', 500);

describe('indicadores de venda — devolvida não é receita', () => {
  const sales = [finalized, returnedPaid];

  it.each(['Receita Bruta', 'Receita Líquida', 'Receita Total Anual', 'Receita Operacional', 'Receita por Cliente'])(
    'revenueKpis: %s = 100',
    async (name) => {
      expect(value(await run('revenueKpis', sales), name)).toBe(100);
    }
  );

  it.each([
    'revenueGrossEvolution',
    'revenueNetEvolution',
    'revenueByType',
    'revenueNewVsRecurring',
    'revenueByCustomerTop',
    'revenueByBusinessDay',
    'revenueByChannel',
  ])('%s soma 100', async (key) => {
    expect(total(await run(key, sales))).toBe(100);
  });

  it('profitKpis: Lucro Bruto não muda com a devolvida', async () => {
    const com = value(await run('profitKpis', sales), 'Lucro Bruto');
    expect(com).toBe(value(await run('profitKpis', [finalized]), 'Lucro Bruto'));
  });

  it('lucro e custo por cliente/campanha: sem a receita devolvida, custo rateado soma o total', async () => {
    // Devolvida em outra dimensão: se entrasse, criaria um ponto e levaria parte do custo.
    const outra = sale('r2', 'Returned', 'Paid', 300);
    Object.assign(outra.data, { customerId: 'c2', campaignId: 'k2' });
    for (const key of ['profitByCustomer', 'profitByCampaign']) {
      const points = await run(key, [finalized, outra]);
      expect({ key, n: points.length, lucro: total(points) }).toEqual({ key, n: 1, lucro: 60 });
    }
    const custo = await run('costByCustomer', [finalized, outra]);
    expect({ n: custo.length, custo: total(custo) }).toEqual({ n: 1, custo: 40 });
  });

  // F-VR-9 e F-VR-18 (D-2026-12-22-VENDA-RECEBIVEL-FORKS): o valor recebido fica até o reembolso, que é a saída.
  it('caixa: devolvida e paga, ainda sem reembolso, continua como dinheiro recebido', async () => {
    const points = await run('cashflowKpis', [finalized, returnedPaid]);
    expect(value(points, 'Fluxo de Caixa Operacional')).toBe(360);
    expect(value(points, 'Saldo de Caixa')).toBe(360);
  });

  it('caixa: o reembolso lançado como despesa desconta uma vez só', async () => {
    const refund: TableDataRow = {
      id: 'e2',
      data: { amount: 300, category: 'Refund', paymentDate: '2026-06-11T12:00:00Z', paymentStatus: 'Paid' },
    };
    const points = await run('cashflowKpis', [finalized, returnedPaid], [expense, refund]);
    expect(value(points, 'Fluxo de Caixa Operacional')).toBe(60);
    expect(value(points, 'Saldo de Caixa')).toBe(60);
  });

  it('caixa: devolvida e não paga não é conta a receber nem vencida', async () => {
    const points = await run('cashflowKpis', [finalized, returnedPending]);
    expect(value(points, 'Contas a Receber Total')).toBe(0);
    expect(value(points, 'Contas a Receber Vencidas')).toBe(0);
    expect(value(points, 'Saldo de Caixa')).toBe(60);
  });
});

describe('indicadores de venda — rascunho não é receita', () => {
  const draft = sale('d', 'Draft', 'Pending', 300);
  const sales = [finalized, draft];

  it.each(['Receita Bruta', 'Receita Líquida', 'Receita Total Anual', 'Receita Operacional', 'Receita por Cliente'])(
    'revenueKpis: %s = 100',
    async (name) => {
      expect(value(await run('revenueKpis', sales), name)).toBe(100);
    }
  );

  it.each([
    'revenueGrossEvolution',
    'revenueNetEvolution',
    'revenueByType',
    'revenueNewVsRecurring',
    'revenueByCustomerTop',
    'revenueByBusinessDay',
    'revenueByChannel',
  ])('%s soma 100', async (key) => {
    expect(total(await run(key, sales))).toBe(100);
  });

  it('lucro e custo por cliente/campanha: sem a receita do rascunho, custo rateado soma o total', async () => {
    const outro = sale('d2', 'Draft', 'Pending', 300);
    Object.assign(outro.data, { customerId: 'c2', campaignId: 'k2' });
    for (const key of ['profitByCustomer', 'profitByCampaign']) {
      const points = await run(key, [finalized, outro]);
      expect({ key, n: points.length, lucro: total(points) }).toEqual({ key, n: 1, lucro: 60 });
    }
    const custo = await run('costByCustomer', [finalized, outro]);
    expect({ n: custo.length, custo: total(custo) }).toEqual({ n: 1, custo: 40 });
  });

  it('fluxo de caixa: rascunho não é conta a receber', async () => {
    const points = await run('cashflowKpis', sales);
    expect(value(points, 'Saldo de Caixa')).toBe(60);
    expect(value(points, 'Contas a Receber Total')).toBe(0);
  });
});

describe('controle: só Finalized e Cancelled', () => {
  it('a cancelada continua fora e a finalizada continua dentro', async () => {
    const sales = [finalized, cancelled];
    expect(value(await run('revenueKpis', sales), 'Receita Bruta')).toBe(100);
    for (const key of ['revenueGrossEvolution', 'revenueNetEvolution', 'revenueByType', 'revenueByChannel',
      'revenueNewVsRecurring', 'revenueByCustomerTop', 'revenueByBusinessDay']) {
      expect({ key, total: total(await run(key, sales)) }).toEqual({ key, total: 100 });
    }
    expect(total(await run('profitByCustomer', sales))).toBe(60);
    const caixa = await run('cashflowKpis', sales);
    expect(value(caixa, 'Saldo de Caixa')).toBe(60);
    expect(value(caixa, 'Contas a Receber Total')).toBe(0);
  });

  // A situação é obrigatória no schema; linha antiga sem ela continua como antes: conta como receita e a receber.
  it('venda sem situação gravada continua contando', async () => {
    const semSituacao = sale('s', 'Finalized', 'Pending', 100);
    delete semSituacao.data.status;
    for (const key of ['revenueGrossEvolution', 'revenueNetEvolution', 'revenueByType']) {
      expect({ key, total: total(await run(key, [semSituacao])) }).toEqual({ key, total: 100 });
    }
    expect(value(await run('revenueKpis', [semSituacao]), 'Receita Bruta')).toBe(100);
    expect(value(await run('cashflowKpis', [semSituacao]), 'Contas a Receber Total')).toBe(100);
  });
});
