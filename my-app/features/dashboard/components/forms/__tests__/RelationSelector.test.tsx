import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

// O componente não faz `import React` explícito para o runtime clássico do esbuild.
(globalThis as unknown as { React: typeof React }).React = React;
import { render, screen, cleanup, waitFor, fireEvent, act } from '@testing-library/react';
import RelationSelector from '../RelationSelector';
import { isActiveProduct } from '../../../shared/utils/isActiveProduct';
import { fetchRelatedTableData } from '../../shared/relation-utils.client';

vi.mock('../../shared/relation-utils.client', () => ({
  fetchRelatedTableData: vi.fn(),
  formatRelatedDisplayValue: (r: { data?: { name?: string } }) => String(r?.data?.name ?? ''),
}));

describe('RelationSelector', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    cleanup();
  });

  it('carrega a tabela alvo UMA vez (guarda da classe `t` instável)', async () => {
    vi.mocked(fetchRelatedTableData).mockResolvedValue([
      { id: 'r1', data: { name: 'Matriz' } },
      { id: 'r2', data: { name: 'Filial' } },
    ] as never);

    const element = () => (
      <RelationSelector name="unitId" value="" onChange={() => {}} targetTable="tbl-units" />
    );
    const { rerender } = render(element());

    // Só conta depois da carga gravada no estado e de mais um render: é aí que um efeito que re-dispara
    // (ex.: `t` no dep array, ver lib/hooks/useStableT) aparece. Antes disso a contagem é sempre 1.
    await screen.findByRole('button');
    rerender(element());
    await act(() => new Promise<void>((resolve) => setTimeout(resolve, 20)));

    expect(fetchRelatedTableData).toHaveBeenCalledTimes(1);
    expect(fetchRelatedTableData).toHaveBeenCalledWith('tbl-units');
  });

  it('mostra o erro traduzido quando a carga falha, sem quebrar o render', async () => {
    vi.mocked(fetchRelatedTableData).mockResolvedValue(null as never);

    render(
      <RelationSelector name="unitId" value="" onChange={() => {}} targetTable="tbl-units" />,
    );

    // O fallback inline é o que aparece sem instância i18next — provar que a troca
    // para `tRef.current` não perdeu a mensagem.
    expect(await screen.findByText('Failed to load data.')).toBeInTheDocument();
    expect(fetchRelatedTableData).toHaveBeenCalledTimes(1);
  });
  it('filterRecord esconde registros da lista (pacote inativo, FE-INCR-VENDA-PACOTE item 3)', async () => {
    vi.mocked(fetchRelatedTableData).mockResolvedValue([
      { id: 'p1', data: { name: 'Ativo', active: true } },
      { id: 'p2', data: { name: 'Inativo', active: false } },
    ] as never);
    const onlyActive = (r: { data?: Record<string, unknown> }) => r.data?.active !== false;

    render(
      <RelationSelector name="packageId" value="" onChange={() => {}} targetTable="tbl-pkg" filterRecord={onlyActive} />,
    );

    await waitFor(() => expect(fetchRelatedTableData).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole('button'));
    expect(await screen.findByText('Ativo')).toBeInTheDocument();
    expect(screen.queryByText('Inativo')).toBeNull();
  });

  it('o registro inativo que já estava escolhido continua no campo e na lista', async () => {
    vi.mocked(fetchRelatedTableData).mockResolvedValue([
      { id: 'p1', data: { name: 'Ativo' } },
      { id: 'p2', data: { name: 'Escolhido', isActive: false } },
      { id: 'p3', data: { name: 'Outro inativo', isActive: false } },
    ] as never);
    render(
      <RelationSelector name="associatedProducts" value={['p2']} onChange={() => {}} targetTable="tbl-p" multiple filterRecord={isActiveProduct} />,
    );
    fireEvent.click(await screen.findByRole('button'));
    expect(await screen.findByText('Ativo')).toBeInTheDocument();
    expect(screen.getByText('Escolhido')).toBeInTheDocument();
    expect(screen.queryByText('Outro inativo')).toBeNull();
  });

  describe('resposta atrasada depois de trocar a tabela alvo (L-20261203-070246-988f)', () => {
    type Rows = Awaited<ReturnType<typeof fetchRelatedTableData>>;
    const rows = (name: string) => [{ id: name, data: { name } }] as never as Rows;

    function pendingByTable() {
      const pending: Record<string, { resolve: (r: Rows) => void; reject: (e: Error) => void }> = {};
      vi.mocked(fetchRelatedTableData).mockImplementation(
        (table) => new Promise<Rows>((resolve, reject) => { pending[table] = { resolve, reject }; }),
      );
      return pending;
    }

    function switchFromAToB() {
      const element = (table: string) => (
        <RelationSelector name="unitId" value="" onChange={() => {}} targetTable={table} />
      );
      const { rerender } = render(element('tbl-a'));
      rerender(element('tbl-b'));
    }

    it('A resolvendo depois de B mostra só as opções de B', async () => {
      const pending = pendingByTable();
      switchFromAToB();

      await act(async () => pending['tbl-b'].resolve(rows('Opção B')));
      await act(async () => pending['tbl-a'].resolve(rows('Opção A')));

      fireEvent.click(screen.getByRole('button'));
      expect(screen.getByText('Opção B')).toBeInTheDocument();
      expect(screen.queryByText('Opção A')).toBeNull();
    });

    it('A terminando antes de B não encerra o "carregando" de B', async () => {
      const pending = pendingByTable();
      switchFromAToB();

      await act(async () => pending['tbl-a'].resolve(rows('Opção A')));

      expect(screen.getByText('Loading...')).toBeInTheDocument();
      expect(screen.queryByRole('button')).toBeNull();
    });

    it('A falhando depois de B não põe erro no seletor de B', async () => {
      const pending = pendingByTable();
      switchFromAToB();

      await act(async () => pending['tbl-b'].resolve(rows('Opção B')));
      await act(async () => pending['tbl-a'].reject(new Error('rede')));

      expect(screen.queryByText('Failed to load data.')).toBeNull();
      expect(screen.getByRole('button')).toBeInTheDocument();
    });
  });

  it('com rótulo por perto, o botão se chama pelo rótulo e pelo que está escolhido', async () => {
    vi.mocked(fetchRelatedTableData).mockResolvedValue([{ id: 'r1', data: { name: 'Distribuidora Sol' } }] as never);
    render(<><span id="rotulo">Fornecedor</span><RelationSelector name="supplier" value="r1" onChange={() => {}} targetTable="tbl-sup" labelledBy="rotulo" /></>);
    expect(await screen.findByRole('button', { name: 'Fornecedor Distribuidora Sol' })).toBeTruthy();
  });
});
