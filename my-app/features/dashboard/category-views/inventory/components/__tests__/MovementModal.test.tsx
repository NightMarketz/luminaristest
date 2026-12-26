import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

(globalThis as unknown as { React: typeof React }).React = React;
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { MovementModal } from '../MovementModal';

/**
 * LAC-D F-D1(a) — a entrada com motivo Compra é BLOQUEADA na tela de estoque: o custo digitado
 * aqui era coletado e descartado (nunca virava AP/razão/custo médio — receita-sem-CMV). O modal
 * agora troca a confirmação por um link para Contas a Pagar com produto e quantidade pré-preenchidos
 * (redirecionamento escolhido pelo dono em 2026-10-25); os demais motivos seguem normais.
 */

vi.mock('@/lib/context/CurrencyContext', () => ({
  useCurrency: () => ({ currency: 'BRL' }),
  SUPPORTED_CURRENCIES: [{ code: 'BRL', locale: 'pt-BR', symbol: 'R$' }],
}));
// O caminho do vi.mock resolve a partir DESTE arquivo (__tests__/), nao do MovementModal.tsx
// que fica um nivel acima: 4 saltos, nao 3. Com 3 o mock apontava para um modulo inexistente,
// nao se aplicava, e o RelationSelector real montava e fazia fetch -> setState apos o teardown
// do jsdom ('window is not defined' apos o teste, derrubando a run inteira de forma nao-deterministica).
vi.mock('../../../../components/forms/RelationSelector', () => ({
  default: (p: { labelledBy?: string }) => <button data-testid="relation-selector" aria-labelledby={p.labelledBy} />,
}));

const row = {
  id: 'pu-1',
  data: { productId: 'prod-1', unitId: 'unit-1', productName: 'Shampoo', unitName: 'Matriz' },
};

function renderModal() {
  const onCreateMovement = vi.fn(async () => {});
  render(
    <MovementModal
      isOpen
      row={row}
      suppliersTableId="tbl-sup"
      onClose={() => {}}
      onCreateMovement={onCreateMovement}
      onSuccess={() => {}}
    />,
  );
  return { onCreateMovement };
}

beforeEach(() => cleanup());

describe('MovementModal — bloqueio da compra (LAC-D F-D1a)', () => {
  it('Entrada + Compra (default) mostra o aviso e troca Confirmar pelo link pré-preenchido para Contas a Pagar', () => {
    renderModal();
    expect(screen.getByText('Compra entra por Contas a Pagar')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Confirmar Fluxo' })).toBeNull();
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '3' } });
    const link = screen.getByRole('link', { name: 'Abrir Contas a Pagar' }) as HTMLAnchorElement;
    expect(link.pathname).toBe('/accounting');
    const params = new URLSearchParams(link.search);
    expect(params.get('newInventoryPayable')).toBe('prod-1');
    expect(params.get('qty')).toBe('3');
  });

  it('trocar o motivo para Ajuste destrava a confirmação e esconde o aviso', () => {
    renderModal();
    const selects = screen.getAllByRole('combobox');
    fireEvent.change(selects[1], { target: { value: 'Adjustment' } });
    // Guarda do proprio mock: este e o unico caso que monta o RelationSelector (In && !bloqueado).
    // Se o caminho do vi.mock quebrar, o componente real monta, faz fetch, e o setState chega
    // depois do teardown do jsdom -> flake que derruba a run inteira. Aqui falha na hora.
    expect(screen.getByTestId('relation-selector')).toBeInTheDocument();
    expect(screen.queryByText('Compra entra por Contas a Pagar')).toBeNull();
    expect(screen.getByRole('button', { name: 'Confirmar Fluxo' })).toHaveProperty('disabled', false);
  });

  it('Saída com motivo Venda segue permitida (o bloqueio é só Entrada+Compra)', () => {
    renderModal();
    const selects = screen.getAllByRole('combobox');
    fireEvent.change(selects[0], { target: { value: 'Out' } });
    fireEvent.change(selects[1], { target: { value: 'Sale' } });
    expect(screen.queryByText('Compra entra por Contas a Pagar')).toBeNull();
    expect(screen.getByRole('button', { name: 'Confirmar Fluxo' })).toHaveProperty('disabled', false);
  });
});

describe('MovementModal — produto de venda não tem entrada manual (EV-24)', () => {
  function renderSale(onOpenOpeningStock?: () => void, onImportOpeningStock?: () => void) {
    render(
      <MovementModal
        isOpen
        row={row}
        suppliersTableId="tbl-sup"
        onClose={() => {}}
        onCreateMovement={async () => {}}
        onSuccess={() => {}}
        saleProduct
        onOpenOpeningStock={onOpenOpeningStock}
        onImportOpeningStock={onImportOpeningStock}
      />,
    );
  }

  it('só oferece saída, sem o motivo Compra, e aponta o Estoque inicial e o Contas a Pagar', () => {
    const open = vi.fn();
    renderSale(open);
    const [type, reason] = screen.getAllByRole('combobox') as HTMLSelectElement[];
    expect([...type.options].map((o) => o.value)).toEqual(['Out']);
    expect([...reason.options].map((o) => o.value)).not.toContain('Purchase');
    fireEvent.click(screen.getByRole('button', { name: 'Estoque inicial' }));
    expect(open).toHaveBeenCalledOnce();
    expect(screen.getByRole('link', { name: 'Abrir Contas a Pagar' })).toBeInTheDocument();
  });

  it('ao lado do Estoque inicial, o Importar estoque inicial', () => {
    const importStock = vi.fn();
    renderSale(vi.fn(), importStock);
    fireEvent.click(screen.getByRole('button', { name: 'Importar estoque inicial' }));
    expect(importStock).toHaveBeenCalledOnce();
  });

  it('sem permissão de gravar o estoque valorado, não mostra o botão', () => {
    renderSale();
    expect(screen.queryByRole('button', { name: 'Estoque inicial' })).toBeNull();
  });
});

describe('MovementModal: todo campo tem o nome do rótulo', () => {
  it('fluxo, motivo, quantidade, custo e fornecedor', () => {
    renderModal();
    expect(screen.getByRole('combobox', { name: 'Tipo de Fluxo' })).toBeTruthy();
    fireEvent.change(screen.getByRole('combobox', { name: 'Motivação' }), { target: { value: 'Adjustment' } });
    expect(screen.getByRole('textbox', { name: 'Quantidade' })).toBeTruthy();
    expect(screen.getByRole('textbox', { name: 'Preço de Custo Total' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Fornecedor' })).toBeTruthy();
  });
});
