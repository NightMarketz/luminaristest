import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';

vi.mock('next-i18next', () => ({
  useTranslation: () => ({ t: (_k: string, d?: string) => d ?? _k }),
}));

import { Modal } from '../Modal';

// Lacuna (teste vivo 2026-09-25): Lead360 abre Criar Oportunidade / Converter Lead /
// Proposta / Não compareceu como Modal DENTRO de Modal. Cada Modal faz portal pro
// body, então o listener de mousedown do pai vê o clique no filho como "fora" e
// fecha o pai — o filho desmonta junto e o formulário fica impreenchível.
describe('Modal aninhado', () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('mousedown num campo do modal filho NÃO fecha o modal pai', () => {
    const closeParent = vi.fn();
    const closeChild = vi.fn();
    render(
      <Modal isOpen onClose={closeParent} title="Pai">
        <p>conteúdo do pai</p>
        <Modal isOpen onClose={closeChild} title="Filho">
          <input aria-label="valor-filho" />
        </Modal>
      </Modal>,
    );

    fireEvent.mouseDown(screen.getByLabelText('valor-filho'));

    expect(closeParent).not.toHaveBeenCalled();
    expect(closeChild).not.toHaveBeenCalled();
  });
});

// Lacuna L-20261216-210326-7f58: pai e filho abrindo no mesmo commit, o portal do filho entra no body
// ANTES do do pai; com o mesmo z-index, o pai cobre o filho.
describe('Modal aninhado aberto no mesmo commit', () => {
  beforeEach(() => cleanup());

  const layer = (title: string) => {
    const overlay = screen.getByRole('dialog', { name: title }).parentElement as HTMLElement;
    return {
      overlay,
      z: Number(overlay.style.zIndex || /(?:^| )z-\[(\d+)\]/.exec(overlay.className)?.[1]),
    };
  };

  /** Quem pinta por cima: maior z-index; no empate, o que vem depois no body. */
  const isAbove = (a: string, b: string) => {
    const top = layer(a);
    const bottom = layer(b);
    if (top.z !== bottom.z) return top.z > bottom.z;
    return Boolean(bottom.overlay.compareDocumentPosition(top.overlay) & Node.DOCUMENT_POSITION_FOLLOWING);
  };

  it('o filho fica por cima do pai', () => {
    render(
      <Modal isOpen onClose={vi.fn()} title="Pai">
        <Modal isOpen onClose={vi.fn()} title="Filho">
          <Modal isOpen onClose={vi.fn()} title="Neto">
            <p>fim</p>
          </Modal>
        </Modal>
      </Modal>,
    );

    expect(isAbove('Filho', 'Pai')).toBe(true);
    expect(isAbove('Neto', 'Filho')).toBe(true);
    expect(layer('Pai').z).toBe(100);
  });
});
