import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';

(globalThis as unknown as { React: typeof React }).React = React;

vi.mock('next-i18next', () => ({ useTranslation: () => ({ t: (k: string, d?: string) => d ?? k }) }));

import FloatingAddWidgetButton from '../FloatingAddWidgetButton';

afterEach(cleanup);

// L-20261224-164825-ec10: o menu fechado é invisível mas ocupa lugar, e o contêiner fixo em volta dele engolia o clique
// no "Sair" do menu do usuário. O jsdom não calcula o ponto de clique: o teste confere quem aceita o ponteiro.
describe('botão flutuante de adicionar widget', () => {
  it('fechado, só o próprio botão recebe clique; aberto, o menu também', () => {
    render(<FloatingAddWidgetButton onAddWidget={() => {}} onClearLayout={() => {}} />);
    const botao = screen.getByRole('button', { name: 'Toggle Widget Menu' });
    const conteiner = botao.parentElement as HTMLElement;
    const menu = conteiner.firstElementChild as HTMLElement;

    expect(conteiner.classList).toContain('pointer-events-none');
    expect(botao.classList).toContain('pointer-events-auto');
    expect(menu.classList).toContain('pointer-events-none');
    expect(menu.classList).toContain('invisible'); // fora também do Tab e do leitor de tela

    fireEvent.click(botao);
    expect(menu.classList).toContain('pointer-events-auto');
    expect(menu.classList).not.toContain('pointer-events-none');
    expect(menu.classList).not.toContain('invisible');
  });
});
