import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';

import { ImportExportPanel, statusBadge } from '../ImportExportPanel';
import { dataExchangeService } from '../../../../lib/services/dataExchange.service';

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
