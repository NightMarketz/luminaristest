import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

(globalThis as unknown as { React: typeof React }).React = React;
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react';
import { ImportAssistant } from '../ImportAssistant';
import { todayLocal } from '../../../category-views/inventory/lib/valuedStock';
import type { CadastroImportJob, CadastroImportRow } from '../../../../../lib/services/cadastroImport.types';

const api = vi.hoisted(() => ({
  downloadTemplate: vi.fn(), upload: vi.fn(), listJobs: vi.fn(), getJob: vi.fn(), listAllRows: vi.fn(),
  downloadErrors: vi.fn(), commit: vi.fn(), undo: vi.fn(),
}));
const unitsSource = vi.hoisted(() => ({
  records: [{ id: 'u1', data: { name: 'Centro' } }, { id: 'u2', data: { name: 'Praia' } }],
  hasLoaded: true, forbidden: false, error: null as string | null, refetch: () => Promise.resolve(),
}));

vi.mock('next-i18next', () => {
  const t = (key: string, opts?: unknown) =>
    opts && typeof opts === 'object' ? `${key} ${JSON.stringify(opts)}` : key;
  return { useTranslation: () => ({ t, i18n: { language: 'pt' } }) };
});
vi.mock('../../../../../lib/services/cadastroImport.service', () => ({ cadastroImportService: api }));
vi.mock('../../shared/dynamic-tables.client', () => ({ useTableData: () => unitsSource }));
vi.mock('../../../../../lib/services/dynamic-table.service', () => ({
  DynamicTableService: { getTables: () => Promise.resolve({ data: [{ id: 'units-table', internalName: 'units', name: 'Units' }] }) },
}));

type Stock = NonNullable<CadastroImportJob['stock']>;
const stock = (over: Partial<Stock> = {}): Stock => ({
  date: '2026-12-20', totalCents: 135870, adjustmentId: null, adjustmentStatus: null, blockedReason: null, ...over,
});
const job = (over: Partial<CadastroImportJob> = {}): CadastroImportJob => ({
  id: 'j1', kind: 'IMPORT_STOCK', status: 'VALIDATED', totalRows: 4, validRows: 2, invalidRows: 2,
  toCreate: 2, toUpdate: 0, toSkip: 0, committedRows: 0, failedRows: 0, remaining: 2,
  originalName: 'estoque.csv', createdAt: '2026-12-24T12:00:00.000Z', committedAt: null, undoneRows: 0, keptRows: 0,
  previewExpiresAt: '2026-12-31T12:00:00.000Z', personalDataPurged: false, stock: stock(), ...over,
});
const done = (over: Partial<CadastroImportJob> = {}) => job({
  status: 'PARTIAL', committedRows: 2, remaining: 0,
  stock: stock({ adjustmentId: 'a1', adjustmentStatus: 'APPLIED' }), ...over,
});
const stopped = () => done({ stock: stock({ adjustmentId: 'a1', adjustmentStatus: 'APPLYING', blockedReason: 'LEDGER_BLOCKED' }) });
const row = (rowNumber: number, over: Partial<CadastroImportRow> = {}): CadastroImportRow => ({
  rowNumber, status: 'VALID', action: 'CREATE', externalCode: null, warnings: [], errors: [], ...over,
});
const page = (items: CadastroImportJob[] = []) => ({ items, total: items.length, page: 1, limit: 20 });

function open(extra: Partial<React.ComponentProps<typeof ImportAssistant>> = {}) {
  const props = { onClose: vi.fn(), onDataChanged: vi.fn(), onGoToAdjustments: vi.fn(), ...extra };
  render(<ImportAssistant kind="IMPORT_STOCK" unitId="u2" {...props} />);
  return props;
}
const fileInput = () => screen.findByLabelText('upload.file_label');
async function chooseFile() {
  fireEvent.change(await fileInput(), { target: { files: [new File(['a'], 'estoque.csv', { type: 'text/csv' })] } });
}
async function sendFile() {
  await chooseFile();
  fireEvent.click(screen.getByRole('button', { name: 'upload.send' }));
}
const confirmButton = () => screen.findByRole('button', { name: /^preview\.stock_confirm/ });

beforeEach(() => {
  Object.values(api).forEach((fn) => fn.mockReset());
  api.listJobs.mockResolvedValue(page());
  api.listAllRows.mockResolvedValue([row(2)]);
  api.upload.mockResolvedValue({ job: job(), warnings: [] });
});
afterEach(cleanup);

describe('planilha de estoque inicial (EV-25): envio', () => {
  it('abre na unidade recebida, sem escolha criar/atualizar, e manda a data de hoje por padrão', async () => {
    open();
    const date = await screen.findByLabelText('upload.date_label') as HTMLInputElement;
    expect(date.value).toBe(todayLocal());
    expect((screen.getByLabelText('upload.unit_label') as HTMLSelectElement).value).toBe('u2');
    expect(screen.queryByLabelText('upload.create_only')).toBeNull();
    fireEvent.change(date, { target: { value: '2026-12-20' } });
    await sendFile();
    await confirmButton();
    expect(api.upload).toHaveBeenCalledWith('u2', expect.any(File), 'IMPORT_STOCK', 'CREATE_AND_UPDATE', false, '2026-12-20');
  });

  it('sem data não envia e diz por quê', async () => {
    open();
    fireEvent.change(await screen.findByLabelText('upload.date_label'), { target: { value: '' } });
    await sendFile();
    expect(screen.getByRole('alert').textContent).toBe('upload.date_required');
    expect(api.upload).not.toHaveBeenCalled();
  });

  it('o modelo baixa como modelo-estoque-inicial', async () => {
    api.downloadTemplate.mockResolvedValue(undefined);
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'upload.template_xlsx' }));
    expect(api.downloadTemplate).toHaveBeenCalledWith('u2', 'IMPORT_STOCK', 'xlsx', 'modelo-estoque-inicial.xlsx');
  });
});

describe('planilha de estoque inicial: prévia', () => {
  it('mostra total em reais, dia, quantos entram e quantas linhas ficam de fora', async () => {
    open();
    await sendFile();
    await confirmButton();
    expect(screen.getByText(/R\$\s1\.358,70/)).toBeTruthy();
    expect(screen.getByText('20/12/2026')).toBeTruthy();
    expect(screen.getByText('preview.stock_products').parentElement?.textContent).toContain('2');
    expect(screen.getByText('preview.left_out {"count":2}')).toBeTruthy();
    expect(screen.queryByText('preview.update')).toBeNull();
    expect(screen.queryByText('preview.skip')).toBeNull();
    expect(screen.getByRole('button', { name: 'preview.stock_confirm {"count":2}' })).toBeTruthy();
  });
});

describe('planilha de estoque inicial: resultado', () => {
  async function commit(result: CadastroImportJob) {
    api.commit.mockResolvedValue(result);
    const props = open();
    await sendFile();
    fireEvent.click(await confirmButton());
    return props;
  }

  it('entrou em parte: total, dia e quantas ficaram de fora', async () => {
    const { onDataChanged } = await commit(done());
    expect((await screen.findByText(/^result\.stock_done/)).textContent).toContain('20/12/2026');
    expect(screen.getByText(/^result\.stock_done/).textContent).toContain('1.358,70');
    expect(screen.getByText('result.stock_left_out {"count":2}')).toBeTruthy();
    await waitFor(() => expect(onDataChanged).toHaveBeenCalledTimes(1));
  });

  it('nada entrou: motivo por linha', async () => {
    api.listAllRows.mockImplementation(async (_u: string, _j: string, status?: string) =>
      status === 'FAILED'
        ? [row(2, { status: 'FAILED', errors: [{ field: '', code: 'X', message: 'mês fechado' }] })]
        : [row(2)]);
    await commit(job({ status: 'FAILED', failedRows: 2, remaining: 0 }));
    await screen.findByText('mês fechado');
    expect(screen.getByText('result.stock_none')).toBeTruthy();
    expect(screen.queryByText(/^result\.stock_done/)).toBeNull();
  });

  it('parado no meio: não diz que terminou, mostra o motivo e leva aos ajustes', async () => {
    const { onGoToAdjustments, onClose } = await commit(stopped());
    await screen.findByText('result.stock_stopped');
    expect(screen.getByText('inventory_view:blocked.LEDGER_BLOCKED')).toBeTruthy();
    expect(screen.queryByText(/^result\.stock_done/)).toBeNull();
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(screen.queryByRole('button', { name: 'result.undo_this' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'actions.go_adjustments' }));
    expect(onClose).toHaveBeenCalled();
    expect(onGoToAdjustments).toHaveBeenCalledWith('u2');
  });

  it('na lista de anteriores, o parado avisa e não oferece desfazer', async () => {
    api.listJobs.mockResolvedValue(page([stopped()]));
    const { onGoToAdjustments } = open();
    const item = (await screen.findByText('estoque.csv')).closest('li')!;
    expect(item.textContent).toContain('history.status.STOPPED');
    expect(item.textContent).not.toContain('history.counts');
    expect(within(item).getByText('inventory_view:blocked.LEDGER_BLOCKED')).toBeTruthy();
    expect(within(item).queryByRole('button', { name: 'actions.undo' })).toBeNull();
    fireEvent.click(within(item).getByRole('button', { name: 'actions.go_adjustments' }));
    expect(onGoToAdjustments).toHaveBeenCalledWith('u2');
  });
});

describe('planilha de estoque inicial: desfazer', () => {
  async function askUndo() {
    api.listJobs.mockResolvedValue(page([done()]));
    const props = open();
    fireEvent.click(await screen.findByRole('button', { name: 'actions.undo' }));
    const date = await screen.findByLabelText('inventory_view:entry.date') as HTMLInputElement;
    return { props, date, submit: () => fireEvent.click(screen.getByRole('button', { name: 'inventory_view:adjustments.reverse' })) };
  }

  it('pede a data do estorno (hoje por padrão), sem motivo, e manda reversalDate', async () => {
    api.undo.mockResolvedValue(done({ status: 'UNDONE', undoneRows: 2, stock: stock({ adjustmentId: 'a1', adjustmentStatus: 'REVERSED' }) }));
    const { props, date, submit } = await askUndo();
    expect(date.value).toBe(todayLocal());
    expect(screen.queryByText('inventory_view:adjustments.reason')).toBeNull();
    fireEvent.change(date, { target: { value: '2026-12-23' } });
    submit();
    await screen.findByText('result.stock_undone {"count":2}');
    expect(api.undo).toHaveBeenCalledWith('u2', 'j1', '2026-12-23');
    await waitFor(() => expect(props.onDataChanged).toHaveBeenCalled());
  });

  it('409 REVERSAL_NEEDS_STOCK lista os produtos, o que falta, e diz que nada mudou', async () => {
    api.undo.mockRejectedValue({
      status: 409, code: 'REVERSAL_NEEDS_STOCK', message: 'x',
      details: { products: [{ productRef: 'p1', name: 'Shampoo', missingQty: 3 }] },
    });
    const { submit } = await askUndo();
    submit();
    await screen.findByText('undo.nothing_changed');
    expect(screen.getByText(/Shampoo/).textContent).toContain('"count":3');
    expect(screen.getByText('inventory_view:entry.errors.REVERSAL_NEEDS_STOCK')).toBeTruthy();
    expect(screen.queryByText(/^result\.stock_undone/)).toBeNull();
  });

  it('estorno parado no meio não diz que desfez', async () => {
    api.undo.mockResolvedValue(done({ stock: stock({ adjustmentId: 'a1', adjustmentStatus: 'REVERSING' }) }));
    const { submit } = await askUndo();
    submit();
    await screen.findByText('result.stock_stopped');
    expect(screen.queryByText(/^result\.stock_undone/)).toBeNull();
  });
});
