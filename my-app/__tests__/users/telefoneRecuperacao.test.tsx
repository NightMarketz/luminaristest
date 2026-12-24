import React from 'react';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, cleanup, act, fireEvent } from '@testing-library/react';
import pt from '@/public/locales/pt/common.json';
import en from '@/public/locales/en/common.json';

(globalThis as unknown as { React: typeof React }).React = React;

/**
 * BE-INCR-RECUPERAR-SENHA PR-5b (itens 32 e 36; critério 9) — telefone de recuperação no cadastro, na página que o pede
 * e no portão do `withAuth`. O dublê é o `apiClient`: serviços, HOC e telas são os de verdade.
 */
const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
const nav = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  pathname: '/accounting',
  asPath: '/accounting?aba=dre',
  query: {} as Record<string, string>,
}));
const session = vi.hoisted(() => ({ user: null as null | { id: string; role: string } }));

vi.mock('next/router', () => ({ useRouter: () => ({ ...nav, locale: 'pt', isReady: true }) }));
vi.mock('next-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'pt' } }) }));
vi.mock('next-i18next/serverSideTranslations', () => ({ serverSideTranslations: vi.fn() }));
vi.mock('@/lib/api/api-client', () => ({ apiClient: api }));
vi.mock('@/lib/context/AuthContext', () => ({
  useAuth: () => ({ user: session.user, isAuthenticated: !!session.user, isLoading: false }),
}));
vi.mock('@/components/layout/AuthSplitLayout', () => ({
  AuthSplitLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

import withAuth from '@/lib/hoc/withAuth';
import RecoveryPhonePage from '@/pages/users/recovery-phone';
import SignupPage from '@/pages/users/signup';

const PHONE = '(11) 98888-7777';
const PAGE = '/users/recovery-phone';
const Protected = withAuth(() => <p>conteudo</p>);
const AdminOnly = withAuth(() => <p>conteudo</p>, { allowedRoles: ['ADMIN'] });
const Signup = SignupPage as unknown as React.ComponentType;

let seq = 0;
const signIn = (role = 'USER') => {
  session.user = { id: `u-${(seq += 1)}`, role };
};
const answers = (phoneRequired: boolean) =>
  api.get.mockResolvedValue({ data: { phoneRequired, phoneLast4: phoneRequired ? null : '7777', passwordRelease: null } });
const settle = () => act(async () => {});
const toPage = { pathname: PAGE, query: { next: '/accounting?aba=dre' } };
const input = (name: string) => document.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
const type = (name: string, value: string) => fireEvent.change(input(name), { target: { name, value } });
const submit = () => act(async () => {
  fireEvent.submit(document.querySelector('form')!);
});

beforeEach(() => {
  api.get.mockReset();
  api.post.mockReset().mockResolvedValue({ success: true });
  nav.push.mockReset();
  nav.replace.mockReset();
  nav.pathname = '/accounting';
  nav.asPath = '/accounting?aba=dre';
  nav.query = {};
  signIn();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('portão do withAuth (critério 9)', () => {
  it.each(['USER', 'ADMIN'])('conta %s sem telefone vai à página, levando o caminho', async (role) => {
    signIn(role);
    answers(true);
    render(<Protected />);
    await settle();
    expect(nav.replace).toHaveBeenCalledWith(toPage);
    expect(api.get).toHaveBeenCalledWith('/auth/recovery-state', expect.objectContaining({ silent: true }));
  });

  it('vale para página restrita por papel; papel recusado não consulta', async () => {
    answers(true);
    render(<AdminOnly />);
    await settle();
    expect(nav.push).toHaveBeenCalledWith('/');
    expect(api.get).not.toHaveBeenCalled();
    signIn('ADMIN');
    render(<AdminOnly />);
    await settle();
    expect(nav.replace).toHaveBeenCalledWith(toPage);
  });

  it('quem não precisa (inclui funcionário) fica, e não é perguntado de novo', async () => {
    answers(false);
    render(<Protected />);
    await settle();
    cleanup();
    render(<Protected />);
    await settle();
    expect(screen.getByText('conteudo')).toBeTruthy();
    expect(nav.replace).not.toHaveBeenCalled();
    expect(api.get).toHaveBeenCalledTimes(1);
  });

  it('a consulta que falha ou demora não prende a pessoa', async () => {
    api.get.mockRejectedValueOnce(new Error('500'));
    render(<Protected />);
    await settle();
    expect(screen.getByText('conteudo')).toBeTruthy();
    cleanup();
    api.get.mockReturnValueOnce(new Promise(() => {}));
    render(<Protected />);
    await settle();
    expect(screen.getByText('conteudo')).toBeTruthy();
    expect(nav.replace).not.toHaveBeenCalled();
  });

  it('a resposta que chega depois de sair da página não redireciona', async () => {
    let reply: (v: unknown) => void = () => {};
    api.get.mockReturnValueOnce(new Promise((r) => (reply = r)));
    const view = render(<Protected />);
    view.unmount();
    await act(async () => reply({ data: { phoneRequired: true } }));
    expect(nav.replace).not.toHaveBeenCalled();
  });

  it('na própria página e sem sessão não há redirecionamento para ela', async () => {
    answers(true);
    nav.pathname = PAGE;
    render(<Protected />);
    await settle();
    session.user = null;
    nav.pathname = '/users/signup';
    render(<Signup />);
    await settle();
    expect(api.get).not.toHaveBeenCalled();
    expect(nav.replace).not.toHaveBeenCalled();
  });
});

describe('página /users/recovery-phone', () => {
  const open = async (next?: string) => {
    nav.pathname = PAGE;
    nav.asPath = PAGE;
    nav.query = next === undefined ? {} : { next };
    render(<RecoveryPhonePage />);
    await settle();
  };
  const fillAndSubmit = async () => {
    type('phone', PHONE);
    type('currentPassword', 'Passw0rd!');
    await submit();
  };

  it('carregando; falha mostra "tentar de novo", que carrega o formulário', async () => {
    api.get.mockReturnValueOnce(new Promise(() => {}));
    await open();
    expect(screen.getByRole('status').textContent).toBe('recoveryPhone.loading');
    cleanup();
    signIn(); // a consulta presa acima segue em voo, dividida por conta, até o limite de 8 s
    api.get.mockRejectedValueOnce(new Error('500'));
    await open();
    expect(screen.getByRole('alert').textContent).toContain('recoveryPhone.loadError');
    answers(true);
    await act(async () => {
      fireEvent.click(screen.getByText('recoveryPhone.retry'));
    });
    expect(input('phone')).toBeTruthy();
    expect(document.activeElement).toBe(input('phone'));
  });

  it('grava uma vez mesmo com envio duplo e volta para onde a pessoa ia, sem guardar o número', async () => {
    answers(true);
    const saved = vi.spyOn(Storage.prototype, 'setItem');
    const logs = (['log', 'info', 'warn', 'error'] as const).map((l) => vi.spyOn(console, l));
    await open('/accounting?aba=dre');
    type('phone', PHONE);
    type('currentPassword', 'Passw0rd!');
    await act(async () => {
      const form = document.querySelector('form')!;
      fireEvent.submit(form);
      fireEvent.submit(form);
    });
    expect(api.post.mock.calls).toEqual([
      ['/auth/recovery-phone/first', { phone: PHONE, currentPassword: 'Passw0rd!' }, { silent: true }],
    ]);
    expect(nav.replace.mock.calls).toEqual([['/accounting?aba=dre']]);
    const leaked = JSON.stringify([nav.push.mock.calls, saved.mock.calls, logs.map((l) => l.mock.calls), api.get.mock.calls]);
    expect(leaked).not.toContain('98888');
  });

  it.each(['//evil.example', 'https://evil.example', '/\\evil.example', '/\t/evil.example', PAGE])(
    'destino %j não é seguido: vai para /',
    async (next) => {
      answers(false);
      await open(next);
      expect(nav.replace.mock.calls).toEqual([['/']]);
    },
  );

  it.each([
    ['PHONE_INVALID', 'phone', 'recoveryPhone.invalid'],
    ['CURRENT_PASSWORD_INVALID', 'currentPassword', 'recoveryPhone.wrongPassword'],
  ])('%s aparece junto do campo %s', async (code, field, text) => {
    answers(true);
    api.post.mockRejectedValueOnce(Object.assign(new Error('x'), { code }));
    await open();
    await fillAndSubmit();
    expect(screen.getByRole('alert').textContent).toBe(text);
    expect(input(field).getAttribute('aria-invalid')).toBe('true');
    expect(input(field).getAttribute('aria-describedby')).toContain(screen.getByRole('alert').id);
    expect(document.activeElement).toBe(input(field));
    expect(nav.replace).not.toHaveBeenCalled();
  });

  it('409 (já registrado em outra aba) segue; outro erro fica no formulário', async () => {
    answers(true);
    api.post.mockRejectedValueOnce(Object.assign(new Error('muitas tentativas'), { code: 'TOO_MANY_ATTEMPTS' }));
    await open();
    await fillAndSubmit();
    expect(screen.getByRole('alert').textContent).toBe('muitas tentativas');
    expect(document.activeElement).toBe(document.querySelector('button[type="submit"]'));
    api.post.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'PHONE_ALREADY_SET' }));
    await submit();
    expect(nav.replace.mock.calls).toEqual([['/']]);
  });
});

describe('cadastro (item 32)', () => {
  const fill = () => {
    session.user = null;
    nav.pathname = '/users/signup';
    render(<Signup />);
    type('name', 'Ana');
    type('username', 'ana');
    type('email', 'ana@teste.co');
    type('password', 'Passw0rd!');
    type('recoveryPhone', PHONE);
  };

  it('envia o telefone uma vez, encerra a sessão aberta pelo cadastro e manda entrar', async () => {
    fill();
    await act(async () => {
      const form = document.querySelector('form')!;
      fireEvent.submit(form);
      fireEvent.submit(form);
    });
    expect(api.post.mock.calls.map((c) => c[0])).toEqual(['/auth/register', '/auth/logout']);
    expect(api.post.mock.calls[0][1]).toEqual({
      name: 'Ana',
      username: 'ana',
      email: 'ana@teste.co',
      password: 'Passw0rd!',
      recoveryPhone: PHONE,
    });
    // a tela mostra a recusa; o aviso global repetiria o nome do campo (`recoveryPhone: …`) por cima do botão
    expect(api.post.mock.calls[0][2]).toEqual({ silent: true });
    expect(nav.push.mock.calls).toEqual([['/users/login?created=true']]);
    expect(screen.getByText('recoveryPhone.hint')).toBeTruthy();
  });

  it('logout que falha não vira erro de cadastro', async () => {
    api.post.mockResolvedValueOnce({}).mockRejectedValueOnce(new Error('rede'));
    fill();
    await submit();
    expect(nav.push.mock.calls).toEqual([['/users/login?created=true']]);
  });

  it('telefone recusado pelo servidor aparece junto do campo', async () => {
    api.post.mockRejectedValueOnce(
      Object.assign(new Error('recoveryPhone: x'), { error: { formErrors: [], fieldErrors: { recoveryPhone: ['x'] } } }),
    );
    fill();
    await submit();
    expect(screen.getByRole('alert').textContent).toBe('recoveryPhone.invalid');
    expect(input('recoveryPhone').getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(input('recoveryPhone'));
    expect(nav.push).not.toHaveBeenCalled();
  });
});

describe('textos', () => {
  it('as chaves novas existem em pt e en, e o motivo do telefone é o da spec', () => {
    const block = (file: object) => (file as Record<string, Record<string, string>>).recoveryPhone;
    expect(Object.keys(block(pt)).sort()).toEqual(Object.keys(block(en)).sort());
    expect(block(pt).hint.toLowerCase()).toBe('usado só para avisar você se alguém pedir a recuperação da conta');
  });
});
