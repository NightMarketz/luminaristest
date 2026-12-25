import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

// Sem i18n iniciado o `{{count}}` não é trocado pelo número, que é o objeto desta prova: um `t` estável que interpola.
vi.mock('next-i18next', () => {
  const t = (_key: string, fallback: string, vars: Record<string, unknown> = {}) =>
    fallback.replace(/\{\{(\w+)\}\}/g, (_m, name: string) => String(vars[name]));
  return { useTranslation: () => ({ t }) };
});
vi.mock('../../../../lib/services/dataExchange.service', () => ({
  dataExchangeService: { importFile: vi.fn(), commit: vi.fn(), getRows: vi.fn(), downloadTemplate: vi.fn(), exportAndDownload: vi.fn() },
}));

import { ImportExportPanel } from '../ImportExportPanel';
import { dataExchangeService, type DataExchangeJob, type DataExchangeRow } from '../../../../lib/services/dataExchange.service';

(globalThis as unknown as { React: typeof React }).React = React;

/** L-20261224-100018-a7d7 — depois da gravação em parte, o botão diz quantas linhas faltam, não o total do arquivo. */
describe('ImportExportPanel — linhas que faltam gravar', () => {
  const job = (over: Partial<DataExchangeJob> = {}) =>
    ({ id: 'job-1', direction: 'IMPORT', kind: 'IMPORT_JOURNAL_ENTRIES', status: 'VALIDATED', fileName: 'x.csv', totalRows: 3, validRows: 3, invalidRows: 0, committedRows: 0, createdAt: '', ...over }) as DataExchangeJob;
  const row = (rowNumber: number, status: string): DataExchangeRow =>
    ({ rowNumber, status, groupKey: null, errorCode: null, errorMessage: null, field: null, targetType: null, targetId: null, raw: null });
  const confirmar = (n: number) => screen.findByRole('button', { name: `Confirmar importação (${n})` });

  async function gravarEmParte(depois: () => Promise<DataExchangeRow[]>) {
    vi.mocked(dataExchangeService.importFile).mockResolvedValue(job());
    vi.mocked(dataExchangeService.commit).mockResolvedValue(job({ status: 'PARTIAL', committedRows: 1 }));
    vi.mocked(dataExchangeService.getRows).mockReset()
      .mockResolvedValueOnce([row(1, 'VALID'), row(2, 'VALID'), row(3, 'VALID')])
      .mockImplementationOnce(depois);
    const { container } = render(<ImportExportPanel unitId="u1" />);
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [new File(['a,b'], 'x.csv', { type: 'text/csv' })] } });
    fireEvent.click(await confirmar(3));
  }

  it('uma gravada, uma pulada e uma recusada: falta 1', async () => {
    await gravarEmParte(async () => [row(1, 'COMMITTED'), row(2, 'SKIPPED'), row(3, 'VALID')]);
    expect(await confirmar(1)).toBeEnabled();
  });

  it('sem a lista de linhas (falha ao recarregar), mostra o total do arquivo e deixa tentar de novo', async () => {
    await gravarEmParte(async () => { throw new Error('rede'); });
    await screen.findByText(/Não foi possível carregar o resultado de cada linha/);
    expect(await confirmar(3)).toBeEnabled();
  });
});
