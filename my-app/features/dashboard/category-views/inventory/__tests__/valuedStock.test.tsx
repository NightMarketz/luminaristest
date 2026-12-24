import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor, within, act, renderHook } from '@testing-library/react';
import pt from '../../../../../public/locales/pt/inventory_view.json';
import en from '../../../../../public/locales/en/inventory_view.json';
import InternalInventoryView from '../InternalInventoryView';
import { useValuedStock } from '../hooks/useValuedStock';
import { marginRatio, newClientKey, parseReaisToCents, todayLocal } from '../lib/valuedStock';

(globalThis as unknown as { React: typeof React }).React = React;

const h = vi.hoisted(() => ({
  api: { listAdjustments: vi.fn(async () => ({ items: [], total: 0 })), listAll: vi.fn(), listUnvalued: vi.fn(), createAdjustment: vi.fn(), capabilities: vi.fn() },
  notify: vi.fn(),
  refetchInventory: vi.fn(),
  data: { units: [] as unknown[], products: [] as unknown[], lookup: {} as Record<string, unknown>, empty: [] as unknown[], none: {} },
  t: ((key: string) => key) as (key: string, o?: unknown) => string,
}));

vi.mock('next-i18next', () => ({ useTranslation: () => ({ t: h.t, i18n: { language: 'pt' } }) }));
vi.mock('../../../../../lib/services/inventoryValued.service', () => ({ inventoryValuedService: h.api }));
vi.mock('../../../../../lib/notifications/notify', () => ({ notify: h.notify }));
vi.mock('@/lib/context/CurrencyContext', () => ({
  useCurrency: () => ({ currency: 'BRL' }),
  SUPPORTED_CURRENCIES: [{ code: 'BRL', locale: 'pt-BR', symbol: 'R$' }],
}));
vi.mock('../../../shared/hooks/useRenderTypedValue', () => {
  const render = () => null;
  return { useRenderTypedValue: () => render };
});
vi.mock('../../../components/shared/GenericDataSidebar', () => ({ default: () => null }));
// O botão é o de verdade; o assistente tem os testes dele, e aqui só importa com o que a tela o abre.
vi.mock('../../../components/import/ImportAssistant', () => ({
  ImportAssistant: (p: { kind: string; unitId?: string; onDataChanged: () => void; onGoToAdjustments?: (unitId: string) => void }) => (
    <div role="dialog" aria-label={`assistente ${p.kind} ${p.unitId}`}>
      <button onClick={p.onDataChanged}>gravou</button>
      <button onClick={() => p.onGoToAdjustments?.(p.unitId ?? '')}>aos-ajustes</button>
    </div>
  ),
}));
vi.mock('../components/InventoryFilterBar', () => ({
  InventoryFilterBar: (p: { setUnitFilter: (v: string) => void }) => (
    <><button onClick={() => p.setUnitFilter('u1')}>filtrar-u1</button><button onClick={() => p.setUnitFilter('u2')}>filtrar-u2</button></>
  ),
}));
vi.mock('../hooks/useInventoryData', () => ({
  useInventoryData: () => ({
    products: h.data.products, units: h.data.units, movements: h.data.empty, inventoryLookup: h.data.lookup,
    productNameMap: h.data.none, unitNameMap: h.data.none, productsTable: undefined, movementsTable: undefined, inventoryTable: undefined,
    suppliersTableId: null, refetchInventory: h.refetchInventory, isLoading: false,
    stockLoad: { isFirstLoad: false, problem: null, blocked: false, retry: vi.fn() },
    movementsRelationLookups: h.data.none, inventoryRelationLookups: h.data.none, saveInlinePrice: vi.fn(), createMovement: vi.fn(),
  }),
}));

h.t = (key, o) => {
  const path = key.replace(/^[a-z_]+:/, '').split('.');
  let node: unknown = pt;
  for (const part of path) node = (node as Record<string, unknown> | undefined)?.[part];
  const fallback = typeof o === 'string' ? o : (o as { defaultValue?: string } | undefined)?.defaultValue;
  const text = typeof node === 'string' ? node : fallback ?? key;
  return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String((o as Record<string, unknown>)?.[name]));
};

const product = (id: string, name: string, extra = {}) => ({ id, data: { name, ...extra } });
const row = (id: string, salePrice: number) => ({ id, data: { stock: 5, reserved: 0, salePrice } });
const item = (productRef: string, averageCostCents: number | null, totalValueCents = 0) =>
  ({ id: `i-${productRef}`, productRef, description: null, qtyOnHand: 5, totalValueCents, averageCostCents });
const unvalued = (productRef: string, unvaluedQty = 3) =>
  ({ productRef, physicalQty: unvaluedQty, soldWithoutCostQty: 0, valuedQty: 0, unvaluedQty });
const view = (items: unknown[] = [], openingToClassifyCents: number | null = null) =>
  ({ items, total: items.length, ledgerDifferenceCents: 0, openingToClassifyCents });
const saved = (status = 'APPLIED', blockedReason: string | null = null) => ({ id: 'a1', status, blockedReason });

beforeEach(() => {
  cleanup();
  vi.resetAllMocks();
  h.data.units = [{ id: 'u1', data: { name: 'Matriz' } }];
  h.data.products = [product('p1', 'Shampoo'), product('p2', 'Condicionador'), product('p3', 'Papel', { usageType: 'Internal Use' })];
  h.data.lookup = { p1: { u1: row('r1', 20), u2: row('r1b', 20) }, p2: { u1: row('r2', 0) } };
  h.api.listAll.mockResolvedValue(view([item('p1', 1200, 6000)], 6000));
  h.api.listUnvalued.mockResolvedValue([unvalued('p2')]);
  h.api.capabilities.mockResolvedValue(['accounting.read', 'accounting.post']);
  h.api.createAdjustment.mockResolvedValue(saved());
});

const show = () => render(<InternalInventoryView tables={[]} isWidgetMode />);
const ready = async () => { await screen.findAllByText(/Produtos sem valor|Nenhum produto com valor|Falta o contador/); };
const dialogNow = () => within(screen.getByRole('dialog'));
const openOpening = async () => {
  await ready();
  fireEvent.click(screen.getByRole('button', { name: 'Estoque inicial' }));
  await screen.findByRole('dialog');
  return dialogNow();
};
const fill = (dialog: ReturnType<typeof dialogNow>, qty: string, cost: string, productId = 'p1') => {
  fireEvent.change(dialog.getByLabelText('Produto'), { target: { value: productId } });
  fireEvent.change(dialog.getByLabelText('Quantidade'), { target: { value: qty } });
  fireEvent.change(dialog.getByLabelText('Custo unitário (R$)'), { target: { value: cost } });
};
const sentBody = (call: number) => h.api.createAdjustment.mock.calls[call][0];
const submit = async (dialog: ReturnType<typeof dialogNow>, calls: number) => {
  fireEvent.click(dialog.getByRole('button', { name: /^(Gravar|Tentar de novo)$/ }));
  await waitFor(() => expect(h.api.createAdjustment).toHaveBeenCalledTimes(calls));
  await act(async () => {});
};

describe('conversões (EV-17, EV-19)', () => {
  it('reais viram centavos sem float; mais de 2 casas e formato ambíguo são recusados', () => {
    const cases: [string, number | null][] = [
      ['1,005', null], ['0,285', null], ['0,29', 29], ['1,15', 115], ['12', 1200], ['12,5', 1250], ['12.50', 1250],
      ['1.234,56', 123456], ['1.000', 100000], ['1,234.56', null], ['1.00.00', null], ['-1', null], ['R$ 1', null], ['', null],
      ['99999999999999', null],
    ];
    for (const [text, cents] of cases) expect([text, parseReaisToCents(text)]).toEqual([text, cents]);
  });
  it('margem só existe com preço e custo: nunca NaN nem Infinity', () => {
    expect(marginRatio(20, 1200)).toBeCloseTo(0.4);
    expect(marginRatio(0, 1200)).toBeNull();
    expect(marginRatio(Number.NaN, 1200)).toBeNull();
    expect(marginRatio(20, null)).toBeNull();
  });
  it('a chave é UUID v4 e a data é a do calendário local', () => {
    expect(newClientKey()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(todayLocal(new Date(2026, 11, 3, 23, 30))).toBe('2026-12-03');
  });
  it('pt e en têm as mesmas chaves', () => {
    const keys = (node: object, prefix = ''): string[] => Object.entries(node).flatMap(([k, v]) =>
      typeof v === 'string' ? [prefix + k] : keys(v as object, `${prefix}${k}.`));
    expect(keys(en).sort()).toEqual(keys(pt).sort());
  });
});

describe('aba de estoque (EV-17, EV-18, EV-21)', () => {
  it('mostra custo médio, valor total, margem, "a classificar" e o total de sem valor do servidor', async () => {
    h.api.listUnvalued.mockResolvedValue(Array.from({ length: 201 }, (_, i) => unvalued(i === 0 ? 'p2' : `x${i}`)));
    show();
    expect(await screen.findByText('Produtos sem valor: 201')).toBeTruthy();
    expect(screen.getByText(/Falta o contador classificar: R\$\s60,00/)).toBeTruthy();
    expect(screen.getByText(/^R\$\s12,00$/)).toBeTruthy();
    expect(screen.getByText(/^R\$\s60,00$/)).toBeTruthy();
    expect(screen.getByText('40%')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'sem custo' })).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/NaN|Infinity/);
  });
  it('a faixa da conta provisória aponta o que foi compensado contra o balanço e o que parou', async () => {
    h.api.listAll.mockResolvedValue({
      ...view([], 2000),
      openingGuard: {
        compensatedCents: 10000, uncoveredCents: 0,
        entries: [{ entryId: 'e1', kind: 'compensation', date: '2026-12-01', cents: 10000 }],
        stopped: [{ adjustmentId: 'a1', reason: 'LEDGER_BLOCKED' }],
      },
    });
    show();
    expect(await screen.findByText(/Compensado contra o balanço de abertura: R\$\s100,00/)).toBeTruthy();
    expect(screen.getByText(/Lançamento de 01\/12\/2026: R\$\s100,00/)).toBeTruthy();
    expect(screen.getByText(/Parado, veja a aba Ajustes\./).textContent).toContain('plano de contas');
    expect(document.body.textContent).not.toContain('LEDGER_BLOCKED');
  });
  it('"sem custo" abre o modal só com aquele produto', async () => {
    h.api.listUnvalued.mockResolvedValue([unvalued('p1'), unvalued('p2', 7)]);
    show();
    await ready();
    fireEvent.click(within(screen.getByText('Condicionador').closest('tr')!).getByRole('button', { name: 'sem custo' }));
    const dialog = dialogNow();
    expect((dialog.getByLabelText('Quantidade') as HTMLInputElement).value).toBe('7');
    fireEvent.change(dialog.getByLabelText('Custo unitário (R$)'), { target: { value: '2,50' } });
    await submit(dialog, 1);
    expect(sentBody(0)).toMatchObject({ unitId: 'u1', kind: 'VALUATION', lines: [{ productRef: 'p2', qty: 7, unitCostCents: 250 }] });
  });
  it('quem não grava não vê botão nenhum', async () => {
    h.api.capabilities.mockResolvedValue(['accounting.read']);
    show();
    await ready();
    expect(screen.queryByRole('button', { name: /Estoque inicial|Informar o custo|sem custo/ })).toBeNull();
    expect(screen.getByText('sem custo')).toBeTruthy();
  });
  it('carregando, erro com "tentar de novo", sem permissão e vazio', async () => {
    h.api.listAll.mockRejectedValueOnce({ status: 500 });
    show();
    expect(screen.getByRole('status').textContent).toBe('Carregando o valor do estoque...');
    expect(await screen.findByText('Não deu para carregar o valor do estoque.')).toBeTruthy();
    h.api.listAll.mockResolvedValue(view());
    h.api.listUnvalued.mockResolvedValue([]);
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByText('Nenhum produto com valor no estoque ainda.')).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole('region', { name: 'Estoque' }));
    cleanup();
    h.api.listAll.mockRejectedValue({ status: 403 });
    show();
    expect(await screen.findByText('Sem permissão para ver o valor do estoque.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Estoque inicial' })).toBeNull();
  });
  it('com duas unidades e sem filtro, pede a unidade antes de ler', async () => {
    h.data.units = [{ id: 'u1', data: { name: 'Matriz' } }, { id: 'u2', data: { name: 'Filial' } }];
    show();
    expect(h.api.listAll).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Escolha uma unidade para ver custo e valor do estoque.'), { target: { value: 'u2' } });
    await waitFor(() => expect(h.api.listAll).toHaveBeenCalledWith('u2'));
  });
  it('nem o primeiro render depois da troca carrega dado da unidade anterior', async () => {
    const seen: [string, number][] = [];
    const hook = renderHook(({ unit }) => {
      const state = useValuedStock(unit);
      seen.push([unit, state.items.size]);
      return state;
    }, { initialProps: { unit: 'u1' } });
    await waitFor(() => expect(hook.result.current.status).toBe('ready'));
    h.api.listAll.mockImplementation(() => new Promise(() => {}));
    hook.rerender({ unit: 'u2' });
    expect(seen.filter(([unit, size]) => unit === 'u2' && size > 0)).toEqual([]);
  });
  it('troca de unidade com pedido no ar: a anterior não aparece e o modal dela fecha', async () => {
    h.data.units = [{ id: 'u1', data: { name: 'Matriz' } }, { id: 'u2', data: { name: 'Filial' } }];
    let release: (v: unknown) => void = () => {};
    h.api.listAll.mockImplementation((unit: string) => unit === 'u1'
      ? new Promise((resolve) => { release = resolve; })
      : Promise.resolve(view([], 111)));
    show();
    fireEvent.click(screen.getByText('filtrar-u1'));
    fireEvent.click(screen.getByText('filtrar-u2'));
    await screen.findByText(/classificar: R\$\s1,11/);
    await act(async () => release(view([item('p1', 9999, 9999)], 999999)));
    expect(document.body.textContent).not.toMatch(/99,99|9\.999,99/);

    fireEvent.click(screen.getByRole('button', { name: 'Estoque inicial' }));
    await screen.findByRole('dialog');
    h.api.listAll.mockImplementation(() => new Promise(() => {}));
    fireEvent.click(screen.getByText('filtrar-u1'));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByText(/classificar/)).toBeNull();
  });
});

describe('gravar o ajuste (EV-18, EV-19)', () => {
  it('tirar uma linha não deixa o foco no body', async () => {
    show();
    const dialog = await openOpening();
    fireEvent.click(dialog.getByRole('button', { name: 'Adicionar produto' }));
    const remove = dialog.getByRole('button', { name: 'Remover linha 2' });
    remove.focus();
    fireEvent.click(remove);
    expect(document.activeElement).toBe(dialog.getByRole('button', { name: 'Adicionar produto' }));
  });
  it('o título da tela é o da aba de ajustes', async () => {
    Element.prototype.scrollTo = () => {}; // o jsdom não tem
    render(<InternalInventoryView tables={[]} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Ajustes' }));
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Ajustes');
  });
  it('dois envios gravam uma vez; a carga inicial manda centavos inteiros e relê as listas', async () => {
    let release: (v: unknown) => void = () => {};
    h.api.createAdjustment.mockImplementation(() => new Promise((resolve) => { release = resolve; }));
    show();
    const dialog = await openOpening();
    expect(dialog.queryByRole('option', { name: 'Papel' })).toBeNull();
    fill(dialog, '10', '0,29');
    const form = dialog.getByRole('button', { name: 'Gravar' }).closest('form')!;
    act(() => { fireEvent.submit(form); fireEvent.submit(form); });
    expect(h.api.createAdjustment).toHaveBeenCalledTimes(1);
    expect(sentBody(0)).toMatchObject({ unitId: 'u1', kind: 'OPENING', lines: [{ productRef: 'p1', qty: 10, unitCostCents: 29 }] });
    await act(async () => release(saved()));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(h.notify).toHaveBeenCalledWith('Estoque lançado.', 'success');
    expect(h.refetchInventory).toHaveBeenCalled();
    expect(h.api.listAll).toHaveBeenCalledTimes(2);
  });
  it('mesmo conteúdo repete a chave; mudou, outra; voltou, a primeira', async () => {
    h.api.createAdjustment.mockRejectedValue(new Error('rede'));
    show();
    const dialog = await openOpening();
    fill(dialog, '10', '12');
    await submit(dialog, 1);
    expect(dialog.getByRole('alert').textContent).toContain('não sai em dobro');
    await submit(dialog, 2);
    fill(dialog, '10', '13');
    await submit(dialog, 3);
    fill(dialog, '10', '12');
    await submit(dialog, 4);
    expect(sentBody(1).clientKey).toBe(sentBody(0).clientKey);
    expect(sentBody(2).clientKey).not.toBe(sentBody(0).clientKey);
    expect(sentBody(3).clientKey).toBe(sentBody(0).clientKey);
  });
  it('parado no meio não é sucesso: diz o motivo sem código cru e tentar de novo repete a chave', async () => {
    h.api.createAdjustment.mockResolvedValue(saved('APPLYING', 'ACCOUNTING_PERIOD_NOT_OPEN'));
    show();
    const dialog = await openOpening();
    fill(dialog, '1', '1');
    await submit(dialog, 1);
    expect(dialog.getByRole('alert').textContent).toContain('O mês do lançamento está fechado');
    expect(document.body.textContent).not.toContain('ACCOUNTING_PERIOD_NOT_OPEN');
    expect(h.notify).not.toHaveBeenCalled();
    await submit(dialog, 2);
    expect(sentBody(1).clientKey).toBe(sentBody(0).clientKey);
  });
  it('recusa por físico existente mostra o produto e leva a informar o custo', async () => {
    h.api.createAdjustment.mockRejectedValue({
      status: 400, code: 'OPENING_NOT_ALLOWED', message: 'Carga inicial recusada',
      details: { products: [{ productRef: 'p2', name: 'Condicionador', reason: 'HAS_PHYSICAL_STOCK' }] },
    });
    show();
    const dialog = await openOpening();
    fill(dialog, '1', '1', 'p2');
    await submit(dialog, 1);
    expect(dialog.getByRole('alert').textContent).toContain('já têm estoque');
    expect(within(dialog.getByRole('list')).getByText('Condicionador')).toBeTruthy();
    // o botão desabilitado no envio soltou o foco: ele volta para "Gravar"
    expect(document.activeElement).toBe(dialog.getByRole('button', { name: 'Gravar' }));
    fireEvent.click(dialog.getByRole('button', { name: 'Informar o custo do que já existe' }));
    const next = dialogNow();
    expect(next.getByText('Informar o custo')).toBeTruthy();
    expect(next.getByText('Condicionador')).toBeTruthy();
  });
  it('403 ao gravar mostra "sem permissão"; custo com 3 casas nem sai da tela', async () => {
    h.api.createAdjustment.mockRejectedValue({ status: 403, code: 'FORBIDDEN', message: 'x' });
    show();
    const dialog = await openOpening();
    fill(dialog, '1', '1,005');
    fireEvent.click(dialog.getByRole('button', { name: 'Gravar' }));
    expect(dialog.getByRole('alert').textContent).toContain('até 2 casas');
    expect(h.api.createAdjustment).not.toHaveBeenCalled();
    fill(dialog, '1', '1');
    await submit(dialog, 1);
    expect(dialog.getByRole('alert').textContent).toBe('Sem permissão para ajustar o estoque.');
  });
});

describe('importar estoque inicial (EV-25)', () => {
  const name = 'button_stock';

  it('só aparece onde o Estoque inicial aparece (com permissão de gravar)', async () => {
    h.api.capabilities.mockResolvedValue(['accounting.read']);
    show();
    await ready();
    expect(screen.queryByRole('button', { name })).toBeNull();
  });

  it('abre na unidade da tela, relê estoque e valor ao gravar, e leva à aba de ajustes', async () => {
    h.data.units = [{ id: 'u1', data: { name: 'Matriz' } }, { id: 'u2', data: { name: 'Praia' } }];
    Element.prototype.scrollTo = () => {};
    show();
    fireEvent.click(screen.getByRole('button', { name: 'filtrar-u2' }));
    fireEvent.click(await screen.findByRole('button', { name }));
    expect(screen.getByRole('dialog', { name: 'assistente IMPORT_STOCK u2' })).toBeTruthy();
    const reads = h.api.listAll.mock.calls.length;
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'gravou' })); });
    expect(h.api.listAll.mock.calls.length).toBe(reads + 1);
    expect(h.refetchInventory).toHaveBeenCalledOnce();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'aos-ajustes' })); });
    await waitFor(() => expect(h.api.listAdjustments).toHaveBeenCalledWith('u2', 1, 20));
    // o botão que levou até lá saiu da tela: o foco vai para o conteúdo da aba, não para o body
    expect(document.activeElement).not.toBe(document.body);
  });
});
