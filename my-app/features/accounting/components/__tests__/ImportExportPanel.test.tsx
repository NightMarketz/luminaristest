import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react';

import { ImportExportPanel, statusBadge } from '../ImportExportPanel';
import { dataExchangeService, type DataExchangeRow } from '../../../../lib/services/dataExchange.service';

vi.mock('../../../../lib/services/dataExchange.service', () => ({
  dataExchangeService: {
    importFile: vi.fn(),
    commit: vi.fn(),
    getRows: vi.fn(),
    downloadTemplate: vi.fn(),
    exportAndDownload: vi.fn(),
  },
}));

const job = (overrides: Partial<Record<string, unknown>> = {}) => ({
  id: 'job-1',
  direction: 'IMPORT',
  kind: 'IMPORT_JOURNAL_ENTRIES',
  status: 'VALIDATED',
  fileName: 'x.csv',
  mimeType: 'text/csv',
  sizeBytes: 10,
  sha256: 'abc',
  totalRows: 2,
  validRows: 2,
  invalidRows: 0,
  committedRows: 0,
  createdAt: new Date().toISOString(),
  ...overrides,
});

// ── J2 — badge âmbar quando invalidRows > 0 mesmo em COMMITTED ──────────────
describe('statusBadge (FE-INCR6 J2)', () => {
  it('COMMITTED limpo → verde', () => {
    expect(statusBadge('COMMITTED', 0)).toContain('emerald');
  });

  it('COMMITTED com linhas inválidas → âmbar (não verde)', () => {
    const cls = statusBadge('COMMITTED', 2);
    expect(cls).toContain('amber');
    expect(cls).not.toContain('emerald');
  });

  it('VALIDATED com linhas inválidas → âmbar', () => {
    expect(statusBadge('VALIDATED', 1)).toContain('amber');
  });

  it('PARTIAL continua âmbar e FAILED continua vermelho (inalterados)', () => {
    expect(statusBadge('PARTIAL')).toContain('amber');
    expect(statusBadge('FAILED')).toContain('red');
  });

  it('invalidRows não altera PARTIAL/FAILED nem o fallback neutro', () => {
    expect(statusBadge('FAILED', 3)).toContain('red');
    expect(statusBadge('UNKNOWN', 3)).toContain('neutral');
  });
});

// ── W1 — onCommitSuccess dispara quando o commit grava linhas ───────────────
describe('ImportExportPanel — onCommitSuccess (FE-INCR6 W1)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    cleanup();
    vi.mocked(dataExchangeService.getRows).mockResolvedValue([]);
  });

  async function uploadAndCommit(commitResult: ReturnType<typeof job>, onCommitSuccess: () => void) {
    vi.mocked(dataExchangeService.importFile).mockResolvedValue(job());
    vi.mocked(dataExchangeService.commit).mockResolvedValue(commitResult);

    const { container } = render(<ImportExportPanel unitId="u1" onCommitSuccess={onCommitSuccess} />);

    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [new File(['a,b'], 'x.csv', { type: 'text/csv' })] } });

    const confirmBtn = await screen.findByRole('button', { name: /Confirmar importação/ });
    fireEvent.click(confirmBtn);
  }

  it('chama onCommitSuccess quando o commit grava linhas (committedRows > 0)', async () => {
    const spy = vi.fn();
    await uploadAndCommit(job({ status: 'COMMITTED', committedRows: 2 }), spy);
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(1));
  });

  // TESTE-GUARDA — ITG 2000 item 36, C4 item 4 (decisão do dono, 04/11): a importação com data num período fechado e
  // reaberto exige a razão do registro extemporâneo; o job a recebe no upload, para a prévia já julgar a linha.
  it('a razão do registro extemporâneo digitada vai no upload do job', async () => {
    vi.mocked(dataExchangeService.importFile).mockResolvedValue(job());
    const { container } = render(<ImportExportPanel unitId="u1" />);

    fireEvent.change(screen.getByLabelText('Razão do registro extemporâneo'), { target: { value: ' notas recebidas depois do fechamento ' } });
    const file = new File(['a,b'], 'x.csv', { type: 'text/csv' });
    fireEvent.change(container.querySelector('input[type="file"]') as HTMLInputElement, { target: { files: [file] } });

    await waitFor(() =>
      expect(dataExchangeService.importFile).toHaveBeenCalledWith('IMPORT_JOURNAL_ENTRIES', 'u1', file, 'notas recebidas depois do fechamento'),
    );
  });

  it('no plano de contas o campo da razão do extemporâneo não aparece (nada é lançado)', () => {
    const { container } = render(<ImportExportPanel unitId="u1" />);
    const tipo = container.querySelector('select') as HTMLSelectElement;
    fireEvent.change(tipo, { target: { value: 'IMPORT_CHART_OF_ACCOUNTS' } });

    expect(screen.queryByLabelText('Razão do registro extemporâneo')).toBeNull();
  });

  // EV-16 (L-20261223-183927-56f2): quem importa o balanço depois da carga inicial precisa ver o que o sistema fez.
  it('mostra o que a guarda compensou, o lançamento e o que parou, sem código cru', async () => {
    const openingGuard = {
      compensatedCents: 10000,
      uncoveredCents: 0,
      entries: [{ entryId: 'e1', kind: 'compensation', date: '2026-12-01', cents: 10000 }],
      stopped: [{ adjustmentId: 'a2', reason: 'ACCOUNTING_PERIOD_NOT_OPEN' }],
    };
    await uploadAndCommit(job({ status: 'COMMITTED', committedRows: 2, openingGuard }), vi.fn());
    const notice = await screen.findByRole('status');
    expect(notice.textContent).toMatch(/Compensado pelo sistema: R\$\s100,00/);
    expect(notice.textContent).toMatch(/Lançamento de 01\/12\/2026: R\$\s100,00 \(compensação/);
    expect(notice.textContent).toContain('Ficou parado');
    expect(notice.textContent).not.toContain('ACCOUNTING_PERIOD_NOT_OPEN');
  });

  it('sem nada da guarda, a importação não ganha aviso', async () => {
    const spy = vi.fn();
    await uploadAndCommit(job({ status: 'COMMITTED', committedRows: 2 }), spy);
    await waitFor(() => expect(spy).toHaveBeenCalled());
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('NÃO chama onCommitSuccess quando nada foi gravado (job FAILED, committedRows = 0)', async () => {
    const spy = vi.fn();
    await uploadAndCommit(job({ status: 'FAILED', committedRows: 0 }), spy);
    await waitFor(() => expect(dataExchangeService.commit).toHaveBeenCalled());
    expect(spy).not.toHaveBeenCalled();
  });
});

// ── O motivo da recusa sempre aparece ───────────────────────────────────────
// Ao confirmar, o servidor grava o motivo na linha e a deixa VALID para nova tentativa. A tabela mostrava só as
// INVALID quando havia alguma e parava na linha 200: o motivo existia e ninguém o via.
describe('ImportExportPanel — motivo da linha não gravada', () => {
  const MOTIVO = 'Este lançamento já foi importado e depois estornado.';
  const linha = (rowNumber: number, overrides: Partial<DataExchangeRow> = {}): DataExchangeRow => ({
    rowNumber, groupKey: null, status: 'COMMITTED', field: null, errorCode: null, errorMessage: null,
    targetType: null, targetId: null, raw: null, ...overrides,
  });
  const recusada = (rowNumber: number, errorMessage = MOTIVO) =>
    linha(rowNumber, { status: 'VALID', errorCode: 'POST_FAILED', errorMessage });
  const invalida = (rowNumber: number) =>
    linha(rowNumber, { status: 'INVALID', field: 'debit', errorCode: 'BAD', errorMessage: 'Valor inválido.' });
  const primeiraLinha = () => within(screen.getAllByRole('row')[1]);

  beforeEach(() => {
    vi.clearAllMocks();
    cleanup();
  });

  async function confirmar(depois: DataExchangeRow[] | Error, resultado = job({ status: 'PARTIAL', committedRows: 1 })) {
    vi.mocked(dataExchangeService.importFile).mockResolvedValue(job());
    vi.mocked(dataExchangeService.commit).mockResolvedValue(resultado);
    vi.mocked(dataExchangeService.getRows).mockResolvedValueOnce([linha(2, { status: 'VALID' })]);
    if (depois instanceof Error) vi.mocked(dataExchangeService.getRows).mockRejectedValueOnce(depois);
    else vi.mocked(dataExchangeService.getRows).mockResolvedValueOnce(depois);

    const { container } = render(<ImportExportPanel unitId="u1" />);
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [new File(['a,b'], 'x.csv', { type: 'text/csv' })] } });
    fireEvent.click(await screen.findByRole('button', { name: /Confirmar importação/ }));
    await waitFor(() => expect(dataExchangeService.getRows).toHaveBeenCalledTimes(2));
  }

  it('aparece mesmo quando o arquivo também tem linha inválida, e vem antes dela', async () => {
    await confirmar([invalida(2), recusada(3), linha(4)]);
    expect(await screen.findByText(MOTIVO)).toBeTruthy();
    expect(primeiraLinha().getByText('3')).toBeTruthy();
    expect(screen.getByText('Valor inválido.')).toBeTruthy();
  });

  it('aparece quando a linha recusada passa da 200ª', async () => {
    await confirmar([...Array.from({ length: 250 }, (_, i) => linha(i + 2)), recusada(252)]);
    expect(await screen.findByText(MOTIVO)).toBeTruthy();
  });

  it('com mais de 200 recusadas, o resto se abre no botão', async () => {
    await confirmar(Array.from({ length: 201 }, (_, i) => recusada(i + 2, `Motivo ${i + 2}`)));
    expect(await screen.findByText('Motivo 2')).toBeTruthy();
    expect(screen.queryByText('Motivo 202')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar mais linhas' }));
    expect(screen.getByText('Motivo 202')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Mostrar mais linhas' })).toBeNull();
  });

  it('a linha recusada não aparece como válida, e o resumo diz quantas foram', async () => {
    await confirmar([recusada(2), recusada(3), linha(4)]);
    await screen.findAllByText(MOTIVO);
    expect(primeiraLinha().queryByText('VALID')).toBeNull();
    expect(primeiraLinha().getByText('Não gravada')).toBeTruthy();
    expect(screen.getByText('Não gravadas:').textContent).toBe('Não gravadas: 2');
  });

  it('a conta que já existia mostra o aviso mesmo com linha inválida no arquivo', async () => {
    const aviso = 'Conta já existe — não atualizada nesta versão.';
    await confirmar([invalida(2), linha(3, { status: 'SKIPPED', errorCode: 'ACCOUNT_EXISTS', errorMessage: aviso })]);
    expect(await screen.findByText(aviso)).toBeTruthy();
  });

  it('se a lista não recarrega depois de confirmar, a tela avisa e deixa tentar de novo', async () => {
    await confirmar(new Error('rede'));
    expect(await screen.findByText(/Não foi possível carregar o resultado de cada linha/)).toBeTruthy();
    expect(screen.queryByRole('table'), 'a lista de antes de confirmar não pode passar pelo resultado').toBeNull();
    vi.mocked(dataExchangeService.getRows).mockResolvedValueOnce([recusada(2)]);
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByText(MOTIVO)).toBeTruthy();
    expect(screen.queryByText(/Não foi possível carregar o resultado de cada linha/)).toBeNull();
    expect(dataExchangeService.commit).toHaveBeenCalledTimes(1);
  });

  it('sem nenhum aviso, continua mostrando todas as linhas', async () => {
    await confirmar([linha(2), linha(3)], job({ status: 'COMMITTED', committedRows: 2 }));
    await waitFor(() => expect(screen.getAllByRole('row')).toHaveLength(3));
    expect(screen.queryByText(/Não gravadas/)).toBeNull();
  });
});

// ── H2 achado 19-1 — o balancete sai com período (asOf) ─────────────────────
// O servidor grava `periodStart/periodEnd` do balancete a partir do `asOf`; sem ele o artefato nunca entra
// nos extras do pacote do contador e o perfil "Balancete" não pré-marca nada. A tela só pedia a Data de BP/DRE.
describe('ImportExportPanel — balancete com período (H2 19-1)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    cleanup();
    vi.mocked(dataExchangeService.exportAndDownload).mockResolvedValue(undefined as never);
  });

  it('Balancete (relatório padrão) mostra a Data e manda asOf ao exportar', async () => {
    render(<ImportExportPanel unitId="u1" />);

    const date = screen.queryByLabelText('Data');
    expect(date, 'o Balancete precisa do campo Data para exportar com período').not.toBeNull();
    fireEvent.change(date as HTMLElement, { target: { value: '2025-12-31' } });
    fireEvent.click(screen.getByRole('button', { name: 'Exportar' }));

    await waitFor(() => expect(dataExchangeService.exportAndDownload).toHaveBeenCalled());
    expect(vi.mocked(dataExchangeService.exportAndDownload).mock.calls[0][0]).toMatchObject({
      kind: 'EXPORT_TRIAL_BALANCE',
      asOf: '2025-12-31',
    });
  });
});
