import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';

(globalThis as unknown as { React: typeof React }).React = React;

// Fatia 4 do #1627: a carga da lista de usuários saiu de efeito com setState (cadeia de promise + ajuste no render).
const userSvc = vi.hoisted(() => ({ getUsers: vi.fn(), deleteUser: vi.fn() }));

vi.mock('next/router', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), query: {}, pathname: '/', locale: 'pt', asPath: '/' }),
}));
const i18n = vi.hoisted(() => ({
  value: {
    t: (k: string, d?: unknown) => (typeof d === 'string' ? d : (d as { defaultValue?: string })?.defaultValue ?? k),
    i18n: { language: 'pt' },
  },
}));
vi.mock('next-i18next', () => ({
  useTranslation: () => i18n.value,
  Trans: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
}));
vi.mock('next-i18next/serverSideTranslations', () => ({ serverSideTranslations: vi.fn() }));
vi.mock('cookies-next', () => ({ getCookie: () => 'h.p.s', setCookie: vi.fn(), deleteCookie: vi.fn() }));
vi.mock('../../lib/hoc/withAuth', () => ({ default: (C: unknown) => C }));
const auth = vi.hoisted(() => ({ value: { user: { id: 'me', role: 'ADMIN' }, isAuthenticated: true, isLoading: false } }));
vi.mock('../../lib/context/AuthContext', () => ({ useAuth: () => auth.value }));
vi.mock('../../lib/services/user.service', () => ({ UserService: userSvc }));

import UsersPage from '../../pages/users/index';

const user = (id: string, name: string) => ({ id, name, email: `${id}@x.co`, username: id, role: 'USER' });

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('lista de usuários — carga e página', () => {
  it('carrega a página 1 uma vez e, ao avançar, pede a página 2 e mostra os dela', async () => {
    userSvc.getUsers.mockImplementation(async (page: number) => ({
      data: [page === 1 ? user('u1', 'Ana') : user('u2', 'Beto')],
      pagination: { page, totalPages: 2, totalCount: 2, limit: 6 },
    }));
    render(<UsersPage />);
    expect(await screen.findByText('Ana')).toBeInTheDocument();
    expect(userSvc.getUsers).toHaveBeenCalledTimes(1);
    expect(userSvc.getUsers).toHaveBeenLastCalledWith(1, 6);
    const next = screen.getAllByRole('button').find((b) => /next|próxima|userListNext/i.test(b.textContent ?? ''));
    expect(next).toBeDefined();
    fireEvent.click(next!);
    await waitFor(() => expect(screen.getByText('Beto')).toBeInTheDocument());
    expect(userSvc.getUsers).toHaveBeenLastCalledWith(2, 6);
    expect(userSvc.getUsers).toHaveBeenCalledTimes(2);
  });

  it('mostra o carregando até a primeira resposta', async () => {
    let release!: (v: unknown) => void;
    userSvc.getUsers.mockReturnValue(new Promise((r) => { release = r; }));
    const { container } = render(<UsersPage />);
    expect(container.querySelector('.animate-spin')).not.toBeNull();
    release({ data: [user('u1', 'Ana')], pagination: { page: 1, totalPages: 1, totalCount: 1, limit: 6 } });
    expect(await screen.findByText('Ana')).toBeInTheDocument();
    expect(container.querySelector('.animate-spin')).toBeNull();
  });
});

/** L-20261217-211207-5c5c: trocar de página volta a "carregando" e trava os botões até a resposta. */
describe('lista de usuários — troca de página em voo', () => {
  it('Anterior e Próxima ficam desabilitados até a página 2 chegar', async () => {
    let release!: (v: unknown) => void;
    const pagina = (page: number, nome: string) => ({ data: [user(`u${page}`, nome)], pagination: { page, totalPages: 3, totalCount: 3, limit: 6 } });
    userSvc.getUsers.mockImplementation((page: number) =>
      page === 1 ? Promise.resolve(pagina(1, 'Ana')) : new Promise((r) => { release = r; }));
    render(<UsersPage />);
    await screen.findByText('Ana');
    const anterior = () => screen.getByRole('button', { name: /Anterior/ });
    const proxima = () => screen.getByRole('button', { name: /Próxima/ });
    fireEvent.click(proxima());
    await waitFor(() => expect(userSvc.getUsers).toHaveBeenLastCalledWith(2, 6));
    expect(proxima()).toBeDisabled();
    expect(anterior()).toBeDisabled();
    release(pagina(2, 'Beto'));
    await screen.findByText('Beto');
    expect(proxima()).toBeEnabled();
    expect(anterior()).toBeEnabled();
  });
});
