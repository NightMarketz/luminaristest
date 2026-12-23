import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ChatHeader } from '../ChatHeader';

(globalThis as unknown as { React: typeof React }).React = React;

const inst = { id: 'db1', widgetInstanceId: 'w_x', title: 'Vendas' } as never;

const mount = (over: Partial<React.ComponentProps<typeof ChatHeader>> = {}) => {
  const props = {
    chatTitle: 'Contrato', isDropdownOpen: true, toggleDropdown: vi.fn(), instances: [inst],
    onSelectInstance: vi.fn(), onInitiateNewChat: vi.fn(), instanceIdPendingDelete: null,
    isDeletingInstance: false, deleteInstanceError: null, requestDeleteConfirmation: vi.fn(),
    cancelDeleteConfirmation: vi.fn(), confirmDeleteInstance: vi.fn(async () => {}),
    isLoadingInstances: false, loadInstancesError: null, ...over,
  };
  const view = render(<ChatHeader {...props} />);
  return { props, view };
};

describe('ChatHeader', () => {
  it('fechada, mostra só o título; o clique no título abre', () => {
    const { props } = mount({ isDropdownOpen: false });
    expect(screen.queryByText('+ Nova Conversa')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Contrato/ }));
    expect(props.toggleDropdown).toHaveBeenCalledTimes(1);
  });

  it('seleciona pelo id do widget, cria conversa e pede confirmação para apagar', () => {
    const { props } = mount();
    fireEvent.click(screen.getByText('Vendas'));
    fireEvent.click(screen.getByText('+ Nova Conversa'));
    fireEvent.click(screen.getByRole('button', { name: 'Deletar conversa' }));
    expect(props.onSelectInstance).toHaveBeenCalledWith('w_x');
    expect(props.onInitiateNewChat).toHaveBeenCalled();
    expect(props.requestDeleteConfirmation).toHaveBeenCalledWith('db1');
    expect(props.confirmDeleteInstance).not.toHaveBeenCalled();
  });

  it('na confirmação, Excluir apaga e Cancel desiste; apagando, os botões somem', () => {
    const { props, view } = mount({ instanceIdPendingDelete: 'db1' });
    fireEvent.click(screen.getByText('Excluir'));
    fireEvent.click(screen.getByText('Cancel'));
    expect(props.confirmDeleteInstance).toHaveBeenCalledWith('db1');
    expect(props.cancelDeleteConfirmation).toHaveBeenCalled();
    view.unmount();
    mount({ instanceIdPendingDelete: 'db1', isDeletingInstance: true });
    expect(screen.queryByText('Excluir')).toBeNull();
  });

  it('estados da lista: carregando, vazia e erros', () => {
    const a = mount({ isLoadingInstances: true });
    expect(screen.getByText('Carregando...')).toBeInTheDocument();
    a.view.unmount();
    const b = mount({ instances: [], loadInstancesError: 'não carregou' });
    expect(screen.getByText('Nenhuma conversa disponível.')).toBeInTheDocument();
    expect(screen.getByText('não carregou')).toBeInTheDocument();
    b.view.unmount();
    mount({ deleteInstanceError: 'não apagou' });
    expect(screen.getByText('não apagou')).toBeInTheDocument();
  });

  it('clique fora fecha só quando aberta; clique dentro não', () => {
    const { props, view } = mount();
    fireEvent.mouseDown(screen.getByText('Vendas'));
    expect(props.toggleDropdown).not.toHaveBeenCalled();
    fireEvent.mouseDown(document.body);
    expect(props.toggleDropdown).toHaveBeenCalledTimes(1);
    view.unmount();
    const closed = mount({ isDropdownOpen: false });
    fireEvent.mouseDown(document.body);
    expect(closed.props.toggleDropdown).not.toHaveBeenCalled();
  });

  it('o botão fechar só existe com onClose', () => {
    const a = mount();
    expect(screen.queryByRole('button', { name: 'Close chat widget' })).toBeNull();
    a.view.unmount();
    const onClose = vi.fn();
    mount({ onClose });
    fireEvent.click(screen.getByRole('button', { name: 'Close chat widget' }));
    expect(onClose).toHaveBeenCalled();
  });
});
