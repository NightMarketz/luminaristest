import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render } from '@testing-library/react';
import { FloatingChatProvider, useFloatingChat } from '../FloatingChatProvider';

(globalThis as unknown as { React: typeof React }).React = React;

function Pos() {
  const { position } = useFloatingChat();
  return <span data-testid="pos">{position.x},{position.y}</span>;
}

describe('FloatingChatProvider: posição inicial', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  afterEach(() => {
    Object.defineProperty(window, 'innerWidth', { value: w, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: h, configurable: true });
  });

  it('nasce no canto inferior direito da janela, já no primeiro render', () => {
    Object.defineProperty(window, 'innerWidth', { value: 1200, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: 900, configurable: true });
    const seen: string[] = [];
    function Spy() {
      const { position } = useFloatingChat();
      seen.push(`${position.x},${position.y}`);
      return null;
    }
    const { getByTestId } = render(<FloatingChatProvider><Pos /><Spy /></FloatingChatProvider>);
    expect(getByTestId('pos').textContent).toBe('800,350');
    expect(seen).toEqual(['800,350']);
  });
});
