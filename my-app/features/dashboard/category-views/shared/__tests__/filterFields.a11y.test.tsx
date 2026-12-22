import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';

(globalThis as unknown as { React: typeof React }).React = React;
import { render, cleanup, screen, fireEvent } from '@testing-library/react';
import { GenericFilterBar } from '../components/GenericFilterBar';
import { SortSelect } from '../SortSelect';
import { RelationCell } from '../components/RelationCell';

/** Teste-guarda (J15): campos de busca, filtro e ordenação têm nome para leitor de tela. */
vi.mock('next-i18next', () => ({
  useTranslation: () => ({ t: (key: string, def?: unknown) => (typeof def === 'string' ? def : key) }),
}));

afterEach(() => cleanup());

describe('campos do shared têm nome acessível', () => {
  it('barra de filtros: busca, enum e booleano', () => {
    render(
      <GenericFilterBar
        query=""
        setQuery={() => {}}
        recordCount={0}
        fieldFilters={{}}
        setFieldFilters={() => {}}
        schema={{ fields: [
          { name: 'priority', label: 'Priority', type: 'enum', options: ['high'] },
          { name: 'done', label: 'Done', type: 'boolean' },
        ] } as never}
      />,
    );
    expect(screen.getByRole('textbox', { name: 'Search' })).toBeTruthy();
    expect(screen.getByRole('combobox', { name: 'Priority' })).toBeTruthy();
    expect(screen.getByRole('combobox', { name: 'Done' })).toBeTruthy();
  });

  it('ordenação: seletor de campo', () => {
    render(<SortSelect value={null} onChange={() => {}} records={[{ id: 't1', data: { name: 'Tarefa' } }]} />);
    expect(screen.getByRole('combobox', { name: 'Sort by' })).toBeTruthy();
  });

  it('relação: busca dentro da lista', () => {
    const { container } = render(<RelationCell value={Array.from({ length: 11 }, (_, i) => `item ${i}`)} />);
    fireEvent.click(container.firstElementChild as Element);
    expect(screen.getByRole('textbox', { name: 'Search...' })).toBeTruthy();
  });
});
