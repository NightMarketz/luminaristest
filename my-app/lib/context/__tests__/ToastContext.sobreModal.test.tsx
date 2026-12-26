import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, act, fireEvent } from '@testing-library/react';

(globalThis as unknown as { React: typeof React }).React = React;

vi.mock('next-i18next', () => ({ useTranslation: () => ({ t: (_k: string, d?: string) => d ?? _k }) }));

import { ToastProvider } from '../ToastContext';
import { Modal } from '../../../components/ui/Modal';

afterEach(cleanup);

// L-20261216-221402-627e: o aviso de erro fica até ser fechado e, no canto de baixo, cobria o rodapé da janela.
// O jsdom não calcula layout: o teste confere que a regra de posição do contêiner casa só com janela aberta.
describe('aviso geral com janela aberta', () => {
  const rule = (prefix: string) => {
    const container = document.getElementById('global-toast-container') as HTMLElement;
    const found = [...container.classList].find((c) => c.startsWith('[') && c.endsWith(`:${prefix}`));
    if (!found) return false;
    const selector = found.slice(1, found.lastIndexOf(']:')).replace(/_/g, ' ').replace('&', '#global-toast-container');
    return container.matches(selector);
  };

  const app = (open: boolean) => (
    <ToastProvider>
      <Modal isOpen={open} onClose={() => {}} title="Cadastro" footer={<button>Salvar</button>}>
        <p>formulário</p>
      </Modal>
    </ToastProvider>
  );

  it('sobe para o topo enquanto a janela está aberta e volta para baixo depois', () => {
    const view = render(app(true));
    act(() => {
      window.dispatchEvent(new CustomEvent('app:notify', { detail: { message: 'Falhou ao salvar', type: 'error' } }));
    });

    expect(screen.getByRole('alert')).toHaveTextContent('Falhou ao salvar');
    expect(rule('top-6')).toBe(true);
    expect(rule('bottom-auto')).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    view.rerender(app(false));
    expect(rule('top-6')).toBe(false);
    expect(rule('bottom-auto')).toBe(false);
    expect(document.getElementById('global-toast-container')).toHaveClass('sm:bottom-6');
  });
});

// L-20261224-143656-635e: sem janela, o aviso de erro embaixo cobria o botão de enviar a 375 px.
describe('aviso geral em tela estreita', () => {
  it('fica no topo, abaixo da barra, e só volta para baixo a partir de sm', () => {
    render(<ToastProvider><p>página</p></ToastProvider>);
    const classes = (document.getElementById('global-toast-container') as HTMLElement).classList;
    expect(classes).toContain('top-20');
    expect(classes).toContain('sm:top-auto');
    expect(classes).toContain('sm:bottom-6');
    expect(classes).not.toContain('bottom-6');
  });
});

// L-20261224-153630-0854: fechar o aviso com a janela suja aberta contava como clique fora.
describe('clique no aviso com janela aberta', () => {
  it('não pede para descartar as alterações da janela', () => {
    const onClose = vi.fn();
    render(
      <ToastProvider>
        <Modal isOpen onClose={onClose} title="Cadastro" isDirty>
          <p>formulário</p>
        </Modal>
      </ToastProvider>,
    );
    act(() => {
      window.dispatchEvent(new CustomEvent('app:notify', { detail: { message: 'Registro atualizado', type: 'success' } }));
    });

    const fechar = screen.getByRole('status').querySelector('button') as HTMLButtonElement;
    fireEvent.mouseDown(fechar);

    expect(screen.queryByText('There are unsaved changes. Are you sure you want to close?')).toBeNull();
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
  });
});
