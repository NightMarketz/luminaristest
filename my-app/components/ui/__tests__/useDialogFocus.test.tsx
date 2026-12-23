import React, { useRef } from 'react';
import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { useDialogFocus } from '../useDialogFocus';

(globalThis as unknown as { React: typeof React }).React = React;

// jsdom não faz layout: sem isto `offsetParent` é sempre null e nada conta como focável.
const original = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetParent');
beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, 'offsetParent', { configurable: true, get() { return (this as HTMLElement).parentNode; } });
});
afterAll(() => { if (original) Object.defineProperty(HTMLElement.prototype, 'offsetParent', original); });
afterEach(cleanup);

function Dialog({ ready = true, selector, empty }: { ready?: boolean; selector?: string; empty?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useDialogFocus(ready, ref, selector);
  return (
    <div ref={ref} data-testid="dialogo">
      {!empty && (<><button disabled>travado</button><button>primeiro</button><input aria-label="nome" /><button>último</button></>)}
    </div>
  );
}
const el = (name: string) => screen.getByRole('button', { name });
const tab = (shiftKey = false) => fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Tab', shiftKey });

describe('useDialogFocus', () => {
  it('ao abrir foca o primeiro focável; com seletor, o pedido', () => {
    render(<Dialog />);
    expect(document.activeElement).toBe(el('primeiro'));
    cleanup();
    render(<Dialog selector="input" />);
    expect(document.activeElement).toBe(screen.getByLabelText('nome'));
  });

  it('não mexe no foco enquanto não está pronto', () => {
    render(<Dialog ready={false} />);
    expect(document.activeElement).toBe(document.body);
  });

  it('sem nada focável, o próprio diálogo recebe e segura o foco', () => {
    render(<Dialog empty />);
    const dialog = screen.getByTestId('dialogo');
    expect(document.activeElement).toBe(dialog);
    expect(tab()).toBe(false); // preventDefault
    expect(document.activeElement).toBe(dialog);
  });

  it('Tab e Shift+Tab dão a volta nas pontas', () => {
    render(<Dialog />);
    tab(true);
    expect(document.activeElement).toBe(el('último'));
    tab();
    expect(document.activeElement).toBe(el('primeiro'));
  });

  it('não puxa de volta o foco que está fora (diálogo por cima)', () => {
    render(<><button>fora</button><Dialog empty /></>);
    el('fora').focus();
    expect(tab()).toBe(true);
    expect(document.activeElement).toBe(el('fora'));
  });

  it('ao fechar, devolve o foco a quem abriu', () => {
    const view = render(<><button>abrir</button><Dialog ready={false} /></>);
    el('abrir').focus();
    view.rerender(<><button>abrir</button><Dialog /></>);
    expect(document.activeElement).toBe(el('primeiro'));
    view.rerender(<><button>abrir</button><Dialog ready={false} /></>);
    expect(document.activeElement).toBe(el('abrir'));
  });
});
