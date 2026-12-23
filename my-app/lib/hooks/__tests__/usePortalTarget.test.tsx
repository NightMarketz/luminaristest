import React from 'react';
import { describe, it, expect } from 'vitest';
import { createPortal } from 'react-dom';
import { render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { usePortalTarget } from '../usePortalTarget';

(globalThis as unknown as { React: typeof React }).React = React;

function Probe({ id }: { id: string }) {
  const target = usePortalTarget(id);
  return target ? createPortal(<span>no alvo</span>, target) : <span>sem alvo</span>;
}

describe('usePortalTarget', () => {
  it('acha o alvo montado no mesmo commit', () => {
    render(<><div id="alvo-1" data-testid="alvo" /><Probe id="alvo-1" /></>);
    expect(screen.getByTestId('alvo').textContent).toBe('no alvo');
  });

  it('é nulo quando o id não existe', () => {
    render(<Probe id="nao-existe" />);
    expect(screen.getByText('sem alvo')).toBeTruthy();
  });

  it('é nulo no HTML do servidor', () => {
    expect(renderToString(<Probe id="alvo-1" />)).toContain('sem alvo');
  });
});
