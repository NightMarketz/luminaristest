import { DynamicTableReaderService } from '../../../dynamicTables/services/DynamicTableReaderService';
import { CrmAnalyticsService } from '../CrmAnalyticsService';

// Lacuna (teste vivo 2026-09-25): o analytics só lê `leads` — uma oportunidade Ganha (a
// portadora de receita, que gera o título a receber) não aparece em Ganhos nem no ticket.
// Decisão do dono (2026-09-25, AskUserQuestion): "Incluir oportunidades" — ganhos, win rate,
// ticket e receita vêm de crmOpportunities; leads ficam com funil/qualificação.
describe('CrmAnalyticsService — oportunidades', () => {
  it('conta a oportunidade Ganha em wonLeads e no ticket médio', async () => {
    const tables: Record<string, { id: string; internalName: string; schema: { fields: [] } }> = {
      leads: { id: 'leads-t', internalName: 'leads', schema: { fields: [] } },
      crmOpportunities: { id: 'opps-t', internalName: 'crmOpportunities', schema: { fields: [] } },
    };
    const now = new Date();
    const data: Record<string, Array<{ id: string; data: Record<string, unknown>; createdAt: Date; updatedAt: Date }>> = {
      'leads-t': [{ id: 'l1', data: { status: 'Open' }, createdAt: now, updatedAt: now }],
      'opps-t': [{ id: 'o1', data: { status: 'Won', amount: 90000, currency: 'BRL' }, createdAt: now, updatedAt: now }],
    };
    const repository = {
      findTableByInternalName: jest.fn(async (_u: string, key: string) => tables[key] ?? null),
    };
    const dynamicTableService = {
      getAllTableData: jest.fn(async (_u: unknown, tableId: string) => data[tableId] ?? []),
    };
    const svc = new CrmAnalyticsService(dynamicTableService as any, new DynamicTableReaderService(repository as any));

    const bundle = await svc.getAnalytics({ userId: 'u1', role: 'USER' } as any, {} as any);

    const card = (name: string) => bundle.cards.find((c) => c.name === name)?.value;
    expect({ wonLeads: card('wonLeads'), avgTicket: card('avgTicket') }).toEqual({ wonLeads: 1, avgTicket: 90000 });
  });
});

// L-20261209-150935-b686: fallback sem crmOpportunities, tabelas vazias e datePreset padrão.
describe('CrmAnalyticsService — sem oportunidades, vazio e período padrão', () => {
  afterEach(() => jest.useRealTimers());

  const lead = (id: string, data: Record<string, unknown>, createdAt = new Date()) => ({ id, data, createdAt, updatedAt: createdAt });

  async function run(rows: ReturnType<typeof lead>[], names: string[]) {
    const tables: Record<string, { id: string; internalName: string; schema: { fields: [] } }> = Object.fromEntries(
      names.map((n) => [n, { id: `${n}-t`, internalName: n, schema: { fields: [] } }]),
    );
    const repository = { findTableByInternalName: jest.fn(async (_u: string, key: string) => tables[key] ?? null) };
    const dynamicTableService = { getAllTableData: jest.fn(async (_u: unknown, id: string) => (id === 'leads-t' ? rows : [])) };
    const svc = new CrmAnalyticsService(dynamicTableService as any, new DynamicTableReaderService(repository as any));
    return svc.getAnalytics({ userId: 'u1', role: 'USER' } as any, {} as any);
  }
  const cards = (bundle: Awaited<ReturnType<typeof run>>) => Object.fromEntries(bundle.cards.map((c) => [c.name, c.value]));

  it('sem a tabela crmOpportunities, ganhos, win rate e ticket vêm dos leads', async () => {
    const bundle = await run(
      [lead('l1', { status: 'Won', latestProposalAmount: 90000 }), lead('l2', { status: 'Lost' })],
      ['leads'],
    );
    expect(cards(bundle)).toMatchObject({ wonLeads: 1, winRate: 50, avgTicket: 90000 });
  });

  it.each([[['leads']], [['leads', 'crmOpportunities']]])('tabelas vazias (%j): todo card é 0, nunca NaN', async (names) => {
    const bundle = await run([], names);
    expect(bundle.cards.length).toBeGreaterThan(0);
    for (const c of bundle.cards) expect([c.name, c.value]).toEqual([c.name, 0]);
  });

  it('sem datePreset, o período é o ano corrente (thisYear)', async () => {
    jest.useFakeTimers({ now: new Date('2027-06-15T12:00:00Z') });
    const bundle = await run(
      [lead('l1', {}, new Date('2027-02-01T12:00:00Z')), lead('l2', {}, new Date('2026-03-01T12:00:00Z'))],
      ['leads'],
    );
    expect(bundle.cards.find((c) => c.name === 'newLeads')).toMatchObject({ value: 1, previousValue: 1 });
  });
});
