import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

// O componente não faz `import React` explícito para o runtime clássico do esbuild.
(globalThis as unknown as { React: typeof React }).React = React;
import { render, screen, cleanup, waitFor, fireEvent } from '@testing-library/react';
import RelationSelector from '../RelationSelector';

// O `useRelatedTableData` roda de verdade; o dublê é o serviço que ele chama (F2-23 do view-via-hook).
const { getTableData } = vi.hoisted(() => ({ getTableData: vi.fn() }));
vi.mock('../../../../../lib/services/dynamic-table.service', () => ({
  DynamicTableService: { getTableData: (...a: unknown[]) => getTableData(...a) },
}));
vi.mock('../../shared/relation-utils.client', () => ({
  formatRelatedDisplayValue: (r: { data?: { name?: string } }) => String(r?.data?.name ?? ''),
}));

describe('RelationSelector', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    cleanup();
  });

  it('carrega a tabela alvo UMA vez (guarda da classe `t` instável)', async () => {
    getTableData.mockResolvedValue({ data: [
      { id: 'r1', data: { name: 'Matriz' } },
      { id: 'r2', data: { name: 'Filial' } },
    ] });

    render(
      <RelationSelector name="unitId" value="" onChange={() => {}} targetTable="tbl-units" />,
    );

    await waitFor(() => expect(getTableData).toHaveBeenCalled());
    // Com `t` no dep array do useCallback, o efeito `[loadRelatedData]` re-dispara a
    // cada render e esta contagem explode. Ver lib/hooks/useStableT.
    // O `fetchRelated` do hook também está no dep array e tem de ser a mesma função em todo
    // render; quem reprova se ele mudar é o caso de erro, abaixo (este `waitFor` passa já na 1ª chamada).
    await waitFor(() => expect(getTableData).toHaveBeenCalledTimes(1));
    expect(getTableData).toHaveBeenCalledWith('tbl-units');
  });

  it('mostra o erro traduzido quando a carga falha, sem quebrar o render', async () => {
    getTableData.mockRejectedValue(new Error('falhou'));

    render(
      <RelationSelector name="unitId" value="" onChange={() => {}} targetTable="tbl-units" />,
    );

    // O fallback inline é o que aparece sem instância i18next — provar que a troca
    // para `tRef.current` não perdeu a mensagem.
    expect(await screen.findByText('Failed to load data.')).toBeInTheDocument();
    expect(getTableData).toHaveBeenCalledTimes(1);
  });
  it('filterRecord esconde registros da lista (pacote inativo, FE-INCR-VENDA-PACOTE item 3)', async () => {
    getTableData.mockResolvedValue({ data: [
      { id: 'p1', data: { name: 'Ativo', active: true } },
      { id: 'p2', data: { name: 'Inativo', active: false } },
    ] });
    const onlyActive = (r: { data?: Record<string, unknown> }) => r.data?.active !== false;

    render(
      <RelationSelector name="packageId" value="" onChange={() => {}} targetTable="tbl-pkg" filterRecord={onlyActive} />,
    );

    await waitFor(() => expect(getTableData).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole('button'));
    expect(await screen.findByText('Ativo')).toBeInTheDocument();
    expect(screen.queryByText('Inativo')).toBeNull();
  });
});
