import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

(globalThis as unknown as { React: typeof React }).React = React;
import { render, screen, cleanup, fireEvent, waitFor, within, act } from '@testing-library/react';
import { ImportAssistant } from '../ImportAssistant';
import type { CadastroImportJob, CadastroImportRow } from '../../../../../lib/services/cadastroImport.types';
import pt from '../../../../../public/locales/pt/cadastro_import.json';
import en from '../../../../../public/locales/en/cadastro_import.json';

const api = vi.hoisted(() => ({
  downloadTemplate: vi.fn(), upload: vi.fn(), listJobs: vi.fn(), getJob: vi.fn(), listAllRows: vi.fn(),
  downloadErrors: vi.fn(), commit: vi.fn(), undo: vi.fn(),
}));
const unitsSource = vi.hoisted(() => ({
  records: [{ id: 'u1', data: { name: 'Centro' } }, { id: 'u2', data: { name: 'Praia' } }],
  hasLoaded: true, forbidden: false, error: null as string | null, refetch: () => Promise.resolve(),
}));

vi.mock('next-i18next', () => {
  const t = (key: string, opts?: Record<string, unknown>) =>
    opts && typeof opts === 'object' ? `${key} ${JSON.stringify(opts)}` : key;
  return { useTranslation: () => ({ t, i18n: { language: 'pt' } }) };
});
vi.mock('../../../../../lib/services/cadastroImport.service', () => ({ cadastroImportService: api }));
vi.mock('../../shared/dynamic-tables.client', () => ({ useTableData: () => unitsSource }));
vi.mock('../../../../../lib/services/dynamic-table.service', () => ({
  DynamicTableService: { getTables: () => Promise.resolve({ data: [{ id: 'units-table', internalName: 'units', name: 'Units' }] }) },
}));

const job = (over: Partial<CadastroImportJob> = {}): CadastroImportJob => ({
  id: 'j1', kind: 'IMPORT_CUSTOMERS', status: 'VALIDATED', totalRows: 1200, validRows: 1200, invalidRows: 0,
  toCreate: 1200, toUpdate: 0, toSkip: 0, committedRows: 0, failedRows: 0, remaining: 1200,
  originalName: 'clientes.csv', createdAt: '2026-12-24T12:00:00.000Z', committedAt: null, undoneRows: 0, keptRows: 0,
  previewExpiresAt: '2026-12-31T12:00:00.000Z', personalDataPurged: false, stock: null, ...over,
});
const row = (rowNumber: number, over: Partial<CadastroImportRow> = {}): CadastroImportRow => ({
  rowNumber, status: 'VALID', action: 'CREATE', externalCode: null, warnings: [], errors: [], ...over,
});
const emptyPage = { items: [], total: 0, page: 1, limit: 20 };

function open(onDataChanged = vi.fn(), onClose = vi.fn()) {
  const view = render(
    <ImportAssistant kind="IMPORT_CUSTOMERS" onClose={onClose} onDataChanged={onDataChanged} />,
  );
  return { ...view, onDataChanged, onClose };
}

async function sendFile() {
  const input = await screen.findByLabelText('upload.file_label');
  fireEvent.change(input, { target: { files: [new File(['nome\nAna'], 'clientes.csv', { type: 'text/csv' })] } });
  fireEvent.click(screen.getByRole('button', { name: 'upload.send' }));
}

const importButton = () => screen.queryByRole('button', { name: /^preview\.import/ });

beforeEach(() => {
  Object.values(api).forEach((fn) => fn.mockReset());
  api.listJobs.mockResolvedValue(emptyPage);
  api.listAllRows.mockResolvedValue([row(2)]);
});
afterEach(cleanup);

describe('assistente de importação', () => {
  it('avisa do dado pessoal, mostra a unidade e envia para ela', async () => {
    api.upload.mockResolvedValue({ job: job(), warnings: [{ code: 'UNKNOWN_COLUMN', message: 'Coluna "x" ignorada' }] });
    open();
    expect(await screen.findByText('upload.personal_data')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('upload.unit_label'), { target: { value: 'u2' } });
    await sendFile();
    await screen.findByText('Coluna "x" ignorada');
    expect(api.upload).toHaveBeenCalledWith('u2', expect.any(File), 'IMPORT_CUSTOMERS', 'CREATE_AND_UPDATE', false);
    expect(document.activeElement?.textContent).toContain('steps.preview');
  });

  it('destaca o CPF completado e filtra só avisos e só erros', async () => {
    api.upload.mockResolvedValue({ job: job({ invalidRows: 1 }), warnings: [] });
    api.listAllRows.mockResolvedValue([
      row(2),
      row(3, { warnings: [{ code: 'TAX_ID_PADDED', message: 'confira o CPF' }] }),
      row(4, { status: 'INVALID', action: null, errors: [{ field: 'preco', code: 'INVALID', message: 'preço inválido' }] }),
    ]);
    open();
    await sendFile();
    await screen.findByText('preview.tax_id_padded {"count":1}');
    fireEvent.click(screen.getByRole('button', { name: /^preview\.filter_warnings/ }));
    expect(screen.getByText('confira o CPF')).toBeTruthy();
    expect(screen.queryByText('preco: preço inválido')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^preview\.filter_errors/ }));
    expect(screen.getByText('preco: preço inválido')).toBeTruthy();
    expect(screen.queryByText('confira o CPF')).toBeNull();
  });

  it('volume: 201 linhas ficam paginadas em 100', async () => {
    api.upload.mockResolvedValue({ job: job(), warnings: [] });
    api.listAllRows.mockResolvedValue(Array.from({ length: 201 }, (_, i) => row(i + 2)));
    open();
    await sendFile();
    await screen.findByText('rows.page {"page":1,"pages":3}');
    fireEvent.click(screen.getByRole('button', { name: 'actions.next' }));
    fireEvent.click(screen.getByRole('button', { name: 'actions.next' }));
    expect(screen.getByText('rows.line {"number":202}', { exact: false })).toBeTruthy();
  });

  it('sem linha válida o botão de importar não existe', async () => {
    api.upload.mockResolvedValue({ job: job({ remaining: 0, validRows: 0, invalidRows: 1 }), warnings: [] });
    open();
    await sendFile();
    await screen.findByText('preview.nothing');
    expect(importButton()).toBeNull();
  });

  it('grava um lote por vez, para quando a rede cai e continua do ponto', async () => {
    api.upload.mockResolvedValue({ job: job(), warnings: [] });
    api.commit
      .mockResolvedValueOnce(job({ committedRows: 500, remaining: 700 }))
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(job({ committedRows: 1000, remaining: 200 }))
      .mockResolvedValueOnce(job({ status: 'COMMITTED', committedRows: 1200, remaining: 0 }));
    const { onDataChanged } = open();
    await sendFile();
    fireEvent.click(await screen.findByRole('button', { name: /^preview\.import/ }));
    await screen.findByText('errors.network');
    expect(api.commit).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('500');
    expect(onDataChanged).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'actions.continue' }));
    await waitFor(() => expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('1200'));
    expect(api.commit).toHaveBeenCalledTimes(4);
  });

  it('dois cliques no importar mandam uma gravação só', async () => {
    api.upload.mockResolvedValue({ job: job(), warnings: [] });
    api.commit.mockReturnValue(new Promise(() => {}));
    open();
    await sendFile();
    const button = await screen.findByRole('button', { name: /^preview\.import/ });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(api.commit).toHaveBeenCalledTimes(1);
  });

  it('fechar no meio pede confirmação e não chama mais lote nenhum', async () => {
    api.upload.mockResolvedValue({ job: job(), warnings: [] });
    let answer: (j: CadastroImportJob) => void = () => {};
    api.commit.mockReturnValue(new Promise<CadastroImportJob>((resolve) => { answer = resolve; }));
    const { onClose, onDataChanged, unmount } = open();
    await sendFile();
    fireEvent.click(await screen.findByRole('button', { name: /^preview\.import/ }));
    fireEvent.keyDown(document, { key: 'Escape' });
    await screen.findByText('close.message');
    expect(onClose).not.toHaveBeenCalled();
    unmount();
    await act(async () => answer(job({ committedRows: 500, remaining: 700 })));
    expect(api.commit).toHaveBeenCalledTimes(1);
    expect(onDataChanged).toHaveBeenCalled();
  });

  it('trocar de unidade descarta a resposta atrasada', async () => {
    let answer: (v: unknown) => void = () => {};
    api.upload.mockReturnValue(new Promise((resolve) => { answer = resolve; }));
    open();
    await sendFile();
    fireEvent.change(screen.getByLabelText('upload.unit_label'), { target: { value: 'u2' } });
    await act(async () => answer({ job: job(), warnings: [] }));
    expect(screen.getByText('upload.template_intro')).toBeTruthy();
    expect(importButton()).toBeNull();
    expect(api.listJobs).toHaveBeenLastCalledWith('u2', 'IMPORT_CUSTOMERS', 1);
  });

  it('409 de arquivo repetido: oferece continuar a anterior ou importar mesmo assim', async () => {
    api.upload.mockRejectedValueOnce({
      status: 409, code: 'FILE_ALREADY_IMPORTED', error: 'já importado',
      details: { previousJobId: 'j0', importedAt: '2026-12-20T10:00:00.000Z', remaining: 700 },
    });
    api.upload.mockResolvedValue({ job: job(), warnings: [] });
    open();
    await sendFile();
    await screen.findByRole('button', { name: 'duplicate.resume {"count":700}' });
    fireEvent.click(screen.getByRole('button', { name: 'duplicate.force' }));
    await waitFor(() => expect(api.upload).toHaveBeenLastCalledWith(
      'u1', expect.any(File), 'IMPORT_CUSTOMERS', 'CREATE_AND_UPDATE', true,
    ));
  });

  it('403 não oferece repetir', async () => {
    api.upload.mockRejectedValue({ status: 403, error: 'Forbidden' });
    open();
    await sendFile();
    await screen.findByText('errors.forbidden');
    expect(screen.queryByRole('button', { name: 'actions.retry' })).toBeNull();
  });

  it('importação anterior: desfazer pede confirmação, segue até o fim e lista o que ficou', async () => {
    const previous = job({ status: 'COMMITTED', committedRows: 1200, remaining: 0 });
    api.listJobs.mockResolvedValue({ items: [previous], total: 1, page: 1, limit: 20 });
    api.undo
      .mockResolvedValueOnce(job({ status: 'COMMITTED', committedRows: 1200, remaining: 700, undoneRows: 500 }))
      .mockResolvedValueOnce(job({ status: 'UNDONE', committedRows: 1200, remaining: 0, undoneRows: 1199, keptRows: 1 }));
    api.listAllRows.mockResolvedValue([
      row(7, { status: 'KEPT', errors: [{ field: '', code: 'EDITED_AFTER', message: 'editada depois' }] }),
    ]);
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'actions.undo' }));
    await screen.findByText('undo.message');
    expect(api.undo).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'undo.confirm' }));
    await screen.findByText('editada depois');
    expect(api.undo).toHaveBeenCalledTimes(2);
    expect(api.listAllRows).toHaveBeenLastCalledWith('u1', 'j1', 'KEPT');
    expect(screen.getByText('result.undone {"count":1199,"kept":1}')).toBeTruthy();
  });

  // O clique e o Esc são do diálogo de confirmação: o assistente, que é o modal de baixo, não pode fechar junto.
  const openHistory = async (item: CadastroImportJob) => {
    api.listJobs.mockResolvedValue({ ...emptyPage, items: [item], total: 1 });
    const view = open();
    await screen.findByText('clientes.csv');
    return view;
  };

  it('prévia não confirmada: descartar pede confirmação, não manda data e a tira das pendentes', async () => {
    api.undo.mockResolvedValue(job({ status: 'UNDONE', remaining: 0 }));
    const { onDataChanged } = await openHistory(job());
    fireEvent.click(screen.getByRole('button', { name: 'actions.discard' }));
    expect(screen.getByText('discard.message')).toBeTruthy();
    expect(api.undo).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'discard.confirm' }));

    expect(await screen.findByText(/history\.status\.DISCARDED/)).toBeTruthy();
    expect(api.undo).toHaveBeenCalledTimes(1);
    expect(api.undo).toHaveBeenCalledWith('u1', 'j1');
    expect(screen.queryByText(/history\.counts/)).toBeNull();
    expect(screen.queryByRole('button', { name: /^actions\.(discard|continue|undo)$/ })).toBeNull();
    await waitFor(() => expect(document.activeElement?.textContent).toContain('steps.upload'));
    expect(onDataChanged).not.toHaveBeenCalled(); // nada foi gravado: nenhuma lista recarrega
  });

  it('descartar que falha mostra o motivo e deixa a prévia onde estava', async () => {
    api.undo.mockRejectedValue({ code: 'JOB_BUSY', status: 409 });
    await openHistory(job());
    fireEvent.click(screen.getByRole('button', { name: 'actions.discard' }));
    fireEvent.click(screen.getByRole('button', { name: 'discard.confirm' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'actions.discard' })).toBeTruthy();
  });

  it.each([
    ['já gravou parte', { committedRows: 500, remaining: 700 }],
    ['está gravando', { status: 'COMMITTING' as const }],
    ['já terminou', { status: 'COMMITTED' as const, committedRows: 1200, remaining: 0 }],
  ])('não oferece descartar o que %s', async (_caso, over) => {
    await openHistory(job(over));
    expect(screen.queryByRole('button', { name: 'actions.discard' })).toBeNull();
  });

  it('a que gravou e foi desfeita continua "desfeita"', async () => {
    await openHistory(job({ status: 'UNDONE', undoneRows: 3, remaining: 0 }));
    expect(screen.getByText(/history\.status\.UNDONE/)).toBeTruthy();
  });

  it('clicar ou apertar Esc na confirmação não fecha o assistente', async () => {
    api.listJobs.mockResolvedValue({ items: [job({ status: 'COMMITTED', committedRows: 10, remaining: 0 })], total: 1, page: 1, limit: 20 });
    const { onClose } = open();
    fireEvent.click(await screen.findByRole('button', { name: 'actions.undo' }));
    fireEvent.mouseDown(await screen.findByRole('button', { name: 'undo.confirm' }));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.keyDown(screen.getByRole('button', { name: 'confirm.notClose' }), { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByText('undo.message')).toBeNull());
    expect(api.undo).not.toHaveBeenCalled();
  });

  it('desfazer pelo resultado não deixa o foco cair no body', async () => {
    api.upload.mockResolvedValue({ job: job(), warnings: [] });
    api.commit.mockResolvedValue(job({ status: 'COMMITTED', committedRows: 1200, remaining: 0 }));
    api.undo.mockResolvedValue(job({ status: 'UNDONE', committedRows: 1200, remaining: 0, undoneRows: 1200 }));
    open();
    await sendFile();
    fireEvent.click(await screen.findByRole('button', { name: /^preview\.import/ }));
    const undo = await screen.findByRole('button', { name: 'result.undo_this' });
    undo.focus();
    fireEvent.click(undo);
    const confirm = await screen.findByRole('button', { name: 'undo.confirm' });
    confirm.focus();
    fireEvent.click(confirm);
    await screen.findByText('result.undone {"count":1200,"kept":0}');
    await waitFor(() => expect(screen.queryByText('undo.message')).toBeNull());
    expect(document.activeElement?.tagName).not.toBe('BODY');
  });

  it('desfazer que falha na primeira chamada continua desfazendo, não grava', async () => {
    const previous = job({ status: 'COMMITTED', committedRows: 10, remaining: 0 });
    api.listJobs.mockResolvedValue({ items: [previous], total: 1, page: 1, limit: 20 });
    api.undo
      .mockRejectedValueOnce({ status: 409, code: 'JOB_BUSY', error: 'busy' })
      .mockResolvedValueOnce(job({ status: 'UNDONE', remaining: 0, undoneRows: 10 }));
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'actions.undo' }));
    fireEvent.click(await screen.findByRole('button', { name: 'undo.confirm' }));
    await screen.findByText('errors.job_busy');
    fireEvent.click(screen.getByRole('button', { name: 'actions.continue' }));
    await screen.findByText('result.undone {"count":10,"kept":0}');
    expect(api.commit).not.toHaveBeenCalled();
  });

  it('histórico: vazio, erro com tentar de novo e página seguinte', async () => {
    api.listJobs.mockRejectedValueOnce({ status: 500, error: 'falhou' });
    const many = Array.from({ length: 20 }, (_, i) => job({ id: `p${i}`, originalName: `a${i}.csv` }));
    api.listJobs
      .mockResolvedValueOnce({ items: many, total: 21, page: 1, limit: 20 })
      .mockResolvedValueOnce({ items: [job({ id: 'p20', originalName: 'a20.csv' })], total: 21, page: 2, limit: 20 });
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'actions.retry' }));
    fireEvent.click(await screen.findByRole('button', { name: 'history.more' }));
    await screen.findByText('a20.csv');
    expect(api.listJobs).toHaveBeenLastCalledWith('u1', 'IMPORT_CUSTOMERS', 2);
    const history = screen.getByRole('region', { name: 'history.title' });
    expect(within(history).getAllByRole('listitem')).toHaveLength(21);
  });

  it('pt e en têm as mesmas chaves', () => {
    const keys = (o: object, prefix = ''): string[] => Object.entries(o).flatMap(([k, v]) =>
      typeof v === 'object' ? keys(v as object, `${prefix}${k}.`) : [`${prefix}${k}`]);
    expect(keys(pt).sort()).toEqual(keys(en).sort());
  });
});
