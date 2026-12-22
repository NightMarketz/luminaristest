// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

(globalThis as unknown as { React: typeof React }).React = React;

const state = vi.hoisted(() => ({ isOpen: false, position: { x: 50, y: 100 } }));
vi.mock('../FloatingChatProvider', () => ({
  useFloatingChat: () => ({ isOpen: state.isOpen, close: () => {}, position: state.position, updatePosition: () => {} }),
}));
vi.mock('../../widgets/generic-chat/components/GenericChatWidget', () => ({ default: () => <textarea aria-label="msg" /> }));

import { FloatingChatWindow } from '../FloatingChatWindow';

afterEach(() => { cleanup(); vi.restoreAllMocks(); state.isOpen = false; });

// L-20261113-223718-aa53: os listeners globais de mouse ficavam ligados com o chat fechado.
describe('Chat flutuante: mouse global', () => {
  const count = (spy: { mock: { calls: unknown[][] } }, type: string) => spy.mock.calls.filter((c) => c[0] === type).length;

  it('fechado, não escuta o mouse; aberto, escuta; ao fechar, solta', () => {
    const add = vi.spyOn(window, 'addEventListener');
    const remove = vi.spyOn(window, 'removeEventListener');
    const view = render(<FloatingChatWindow />);
    expect(count(add, 'mousemove')).toBe(0);
    expect(count(add, 'mouseup')).toBe(0);

    state.isOpen = true;
    view.rerender(<FloatingChatWindow />);
    expect(count(add, 'mousemove') - count(remove, 'mousemove')).toBe(1);

    state.isOpen = false;
    view.rerender(<FloatingChatWindow />);
    expect(count(add, 'mousemove') - count(remove, 'mousemove')).toBe(0);
    expect(count(add, 'mouseup') - count(remove, 'mouseup')).toBe(0);
  });

  it('fechar no meio de um arraste não deixa a janela presa ao mouse ao reabrir', async () => {
    state.isOpen = true;
    const view = render(<FloatingChatWindow />);
    const dialog = await screen.findByRole('dialog');
    fireEvent.mouseDown(screen.getByText('Chat Assistente'), { clientX: 60, clientY: 110 });

    state.isOpen = false;
    view.rerender(<FloatingChatWindow />);
    fireEvent.mouseUp(window);
    state.isOpen = true;
    view.rerender(<FloatingChatWindow />);
    const before = dialog.style.left;
    fireEvent.mouseMove(window, { clientX: 300, clientY: 300 });

    expect(dialog.style.left).toBe(before);
  });
});
