import React, { useEffect, useState } from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, within, cleanup } from '@testing-library/react';

vi.mock('next-i18next', async () => (await import('./i18nPt')).nextI18nextPt());

import { CrmReportEditor } from '../CrmReportEditor';
import { combinedFields, emptyDraft, reportFields, type ReportDraft, type ReportSource } from '../../../lib/reportBuilder';
import type { ISchemaField } from '../../../../dashboard/components/shared/dynamic-tables.client';

// L28 (lote 4): apagar a linha do meio do editor do CRM não pode embaralhar as linhas de baixo.
// Teste de regressão com 3 linhas e remoção da do meio. Os identificadores de tela não entram no rascunho.
const FIELDS: ISchemaField[] = reportFields(
  [
    { name: 'title', label: 'Título', type: 'string' },
    { name: 'amount', label: 'Valor', type: 'number', numberFormat: 'currency' },
    { name: 'title2', label: 'Código', type: 'string' },
  ],
  { id: 'ID', createdAt: 'Criado em', updatedAt: 'Atualizado em' },
  { amount: 'currency' },
);
const rightFieldsOf = (_s: ReportSource) => null;

let latest: ReportDraft;
function Harness({ initial }: { initial: Partial<ReportDraft> }) {
  const [draft, setDraft] = useState<ReportDraft>({ ...emptyDraft(), source: 'leadProposals', ...initial });
  useEffect(() => { latest = draft; });
  const apply = (d: ReportDraft) => {
    latest = d;
    setDraft(d);
  };
  return (
    <CrmReportEditor
      draft={draft}
      fields={combinedFields(FIELDS, draft.joins, rightFieldsOf)}
      sources={['leads', 'leadProposals']}
      rightFieldsOf={rightFieldsOf}
      onChange={apply}
      onSourceChange={vi.fn()}
      onJoinSourceChange={vi.fn()}
      onJoinRemove={vi.fn()}
    />
  );
}

afterEach(() => cleanup());

describe('Editor do CRM — apagar a linha do meio (L28)', () => {
  it('medidas: apagar a do meio mantém a ordem e o cálculo de cada linha', () => {
    render(
      <Harness
        initial={{
          measures: [
            { type: 'sum', field: 'amount', alias: '' },
            { type: 'count', field: '', alias: '' },
            { type: 'avg', field: 'amount', alias: '' },
          ],
        }}
      />,
    );
    fireEvent.click(within(screen.getByTestId('measure-1')).getByText('Remover'));
    expect(latest.measures.map((m) => m.type)).toEqual(['sum', 'avg']);
    expect((within(screen.getByTestId('measure-1')).getByLabelText('Cálculo') as HTMLSelectElement).value).toBe('avg');
  });

  it('filtros: apagar o do meio mantém o valor de cada linha', () => {
    render(
      <Harness
        initial={{
          filters: [
            { field: 'title2', op: 'in', value: ['a'] },
            { field: 'title2', op: 'in', value: ['b'] },
            { field: 'title2', op: 'in', value: ['c'] },
          ],
        }}
      />,
    );
    fireEvent.click(within(screen.getByTestId('filter-1')).getByText('Remover'));
    expect(latest.filters.map((f) => f.value)).toEqual([['a'], ['c']]);
    expect((within(screen.getByTestId('filter-1')).getByLabelText('Valor') as HTMLInputElement).value).toBe('c');
  });

  it('agrupamentos: apagar o do meio mantém o campo de cada linha', () => {
    render(
      <Harness
        initial={{
          dimensions: [
            { type: 'field', field: 'title' },
            { type: 'field', field: 'title2' },
            { type: 'field', field: 'title' },
          ],
        }}
      />,
    );
    fireEvent.click(within(screen.getByTestId('dimension-1')).getByText('Remover'));
    expect(latest.dimensions).toEqual([
      { type: 'field', field: 'title' },
      { type: 'field', field: 'title' },
    ]);
    const campo = within(screen.getByTestId('dimension-1')).getAllByRole('combobox')[1] as HTMLSelectElement;
    expect(campo.value).toBe('title');
  });
});
