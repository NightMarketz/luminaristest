import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, renderHook } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { hydrateRoot } from 'react-dom/client';
import { act } from 'react';
import { useIsClient } from '../useIsClient';

(globalThis as unknown as { React: typeof React }).React = React;

function Probe() {
  return <span>{useIsClient() ? 'cliente' : 'servidor'}</span>;
}

describe('useIsClient', () => {
  it('é true no navegador', () => {
    const { result } = renderHook(() => useIsClient());
    expect(result.current).toBe(true);
  });

  it('é false no HTML do servidor', () => {
    expect(renderToString(<Probe />)).toContain('servidor');
  });

  it('hidrata sem aviso de divergência e termina em true', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const container = document.createElement('div');
    container.innerHTML = renderToString(<Probe />);
    document.body.appendChild(container);
    await act(async () => { hydrateRoot(container, <Probe />); });
    expect(container.textContent).toBe('cliente');
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
    container.remove();
  });

  it('render comum monta o portal já no primeiro commit', () => {
    const { container } = render(<Probe />);
    expect(container.textContent).toBe('cliente');
  });
});
