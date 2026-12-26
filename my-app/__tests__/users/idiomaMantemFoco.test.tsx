import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';

(globalThis as unknown as { React: typeof React }).React = React;

/** L-20261224-170510-092b: o item escolhido do menu sumia e o foco ficava no body. */
const push = vi.hoisted(() => vi.fn());
vi.mock('next/router', () => ({ useRouter: () => ({ push, pathname: '/users/login', asPath: '/users/login', locale: 'pt' }) }));
vi.mock('next-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('next/image', () => ({ default: () => null }));
vi.mock('@/lib/hooks/useTheme', () => ({ useTheme: () => ({ theme: 'light', toggleTheme: vi.fn() }) }));

import { AuthSplitLayout } from '@/components/layout/AuthSplitLayout';

afterEach(cleanup);

describe('trocar o idioma sem sessão', () => {
  it('devolve o foco ao botão do idioma', () => {
    render(<AuthSplitLayout title="t" subtitle="s"><p>formulário</p></AuthSplitLayout>);
    const botao = screen.getByRole('button', { name: 'Change language' });
    fireEvent.click(botao);
    const opcao = screen.getByRole('button', { name: /English/ });
    opcao.focus();
    fireEvent.click(opcao);
    expect(push).toHaveBeenCalled();
    expect(document.activeElement).toBe(botao);
  });
});
