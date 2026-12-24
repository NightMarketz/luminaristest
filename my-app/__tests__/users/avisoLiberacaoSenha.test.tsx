import React from 'react';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, cleanup, act, fireEvent, within } from '@testing-library/react';
import MyApp from '@/pages/_app';
import withAuth from '@/lib/hoc/withAuth';
import RecoveryPhonePage from '@/pages/users/recovery-phone';
import { ReleaseRequestBanners } from '@/features/users/security/ReleaseRequestBanner';
import pt from '../../public/locales/pt/common.json';
import en from '../../public/locales/en/common.json';
import { tPt } from './i18nSegundoFator';
import { ON, ok, reply } from './segundoFatorServidor';
import { sectionDriver } from './segundoFatorTela';

/** RECUPERAR-SENHA itens 45 e 46: a faixa do pedido de liberação da senha, ao lado da do segundo fator. */

const spies = vi.hoisted(() => ({
  apiFetch: vi.fn(),
  notify: vi.fn(),
  user: null as null | { id: string; role: string },
  router: { locale: 'pt', asPath: '/dashboard', pathname: '/dashboard', query: {}, isReady: true, push: vi.fn(), replace: vi.fn() },
}));
vi.mock('next/router', () => ({ useRouter: () => spies.router }));
vi.mock('next-i18next', () => ({
  appWithTranslation: (component: unknown) => component,
  useTranslation: () => ({ t: translate, i18n: { language: spies.router.locale } }),
}));
vi.mock('next-i18next/serverSideTranslations', () => ({ serverSideTranslations: vi.fn() }));
vi.mock('@/lib/api/session-fetch', () => ({ apiFetch: spies.apiFetch, apiBaseUrl: () => '' }));
vi.mock('@/lib/notifications/notify', () => ({ notify: spies.notify }));
vi.mock('@/lib/context/AuthContext', () => ({
  useAuth: () => ({ user: spies.user, isAuthenticated: !!spies.user, isLoading: false }),
  AuthProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock('@/styles/globals.css', () => ({}));
vi.mock('@/components/layout/Navbar', () => ({ Navbar: () => null }));
vi.mock('@/components/layout/SkipLink', () => ({ SkipLink: () => null }));
vi.mock('@/components/floating-chat', () => ({ FloatingChatContainer: () => null }));
vi.mock('@/lib/context/CurrencyContext', () => ({
  CurrencyProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock('@/lib/context/DashboardDataContext', () => ({
  DashboardDataProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

function translate(key: string, options?: Record<string, unknown>): string {
  if (spies.router.locale === 'pt') return tPt(key, options);
  const [group, name] = key.split('.');
  const text = (en as unknown as Record<string, Record<string, string>>)[group]?.[name] ?? key;
  return text.replace('{{date}}', String(options?.date));
}

const STATE = '/auth/recovery-state';
const CANCEL = '/auth/password-reset/release/cancel';
const FACTOR = '/auth/second-factor';
const FACTOR_CANCEL = `${FACTOR}/reset-request/cancel`;
const OPEN = 'Cancelar o pedido';
const PASSWORD = 'Pedido para trocar a senha';
const SECOND = 'Pedido para desligar o segundo fator';
/** 02:30 de 25/12 em UTC é 23:30 de 24/12 no fuso dos testes. */
const DATES = { requestedAt: '2026-12-24T02:30:00.000Z', availableAt: '2026-12-25T02:30:00.000Z' };
const state = (passwordRelease: typeof DATES | null, phoneRequired = false) => () =>
  ok({ phoneRequired, phoneLast4: phoneRequired ? null : '7777', passwordRelease });

let ui: ReturnType<typeof sectionDriver>;
let seq = 0;
const calls = (route: string) => spies.apiFetch.mock.calls.filter(([path]) => path === route).length;
const mount = async () => {
  const view = render(<ReleaseRequestBanners />);
  await act(async () => {});
  return view;
};
const navigate = async (view: ReturnType<typeof render>, asPath: string) => {
  spies.router = { ...spies.router, asPath };
  await act(async () => view.rerender(<ReleaseRequestBanners />));
};
const region = (name: string) => screen.getByRole('region', { name });
const press = async (scope: string, name: string) => {
  await act(async () => {
    fireEvent.click(within(region(scope)).getByRole('button', { name }));
  });
};
const type = (scope: string, value: string) =>
  fireEvent.change(within(region(scope)).getByLabelText('Senha atual'), { target: { value } });
const submit = async (scope: string) => {
  await act(async () => {
    fireEvent.submit(region(scope).querySelector('form')!);
  });
};
const cancelWith = async (scope: string, password: string) => {
  await press(scope, OPEN);
  type(scope, password);
  await submit(scope);
};
const Content = () => <p>conteúdo</p>;
const app = async (Component: React.ComponentType) => {
  render(<MyApp {...({ Component, pageProps: {}, router: spies.router } as unknown as React.ComponentProps<typeof MyApp>)} />);
  await act(async () => {});
};

beforeEach(() => {
  ui = sectionDriver(spies.apiFetch);
  // Conta nova a cada caso: a consulta em voo e o "não precisa de telefone" são guardados por conta.
  spies.user = { id: `conta-${(seq += 1)}`, role: 'USER' };
  spies.router = { ...spies.router, locale: 'pt', asPath: '/dashboard', pathname: '/dashboard' };
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  spies.apiFetch.mockReset();
  spies.notify.mockReset();
  spies.router.push.mockReset();
  spies.router.replace.mockReset();
});

describe('faixa da senha: quando aparece', () => {
  it('com pedido, avisa com o texto do item 45 e a data e hora no fuso da pessoa', async () => {
    ui.answer(STATE, state(DATES));
    await mount();
    expect(within(region(PASSWORD)).getByRole('alert').textContent).toBe(
      'A equipe recebeu um pedido para trocar a senha desta conta. Vale a partir de 24 de dezembro de 2026 às 23:30. Não foi você? Cancele.',
    );
  });

  it('em inglês, o texto e a data seguem o idioma da tela', async () => {
    spies.router.locale = 'en';
    ui.answer(STATE, state(DATES));
    await mount();
    const text = screen.getByRole('alert').textContent;
    expect(text).toContain('change the password');
    expect(text).toContain('December 24, 2026');
    expect(text).toContain('11:30 PM');
    expect(screen.getByRole('button', { name: 'Cancel the request' })).toBeTruthy();
  });

  it('sem pedido não desenha nada', async () => {
    ui.answer(STATE, state(null));
    const view = await mount();
    expect(view.container.innerHTML).toBe('');
    expect(calls(STATE)).toBe(1);
  });

  it('falha não desenha nem avisa; a navegação seguinte tenta de novo', async () => {
    ui.answer(STATE, () => reply(500, { message: 'quebrou' }), state(DATES));
    const view = await mount();
    expect(view.container.innerHTML).toBe('');
    expect(spies.notify).not.toHaveBeenCalled();
    await navigate(view, '/users/profile');
    expect(region(PASSWORD)).toBeTruthy();
    expect(calls(STATE)).toBe(2);
  });

  it('consulta presa não desenha nada e é abandonada em 8 s', async () => {
    vi.useFakeTimers();
    let signal!: AbortSignal;
    spies.apiFetch.mockImplementation(
      (path: string, init: { signal: AbortSignal }) =>
        new Promise<Response>((_resolve, reject) => {
          if (path !== STATE) return;
          signal = init.signal;
          signal.addEventListener('abort', () => reject(new Error('abortada')));
        }),
    );
    const view = await mount();
    expect(view.container.innerHTML).toBe('');
    await act(async () => {
      vi.advanceTimersByTime(8000);
    });
    expect(signal.aborted).toBe(true);
    expect(view.container.innerHTML).toBe('');
    expect(spies.notify).not.toHaveBeenCalled();
  });
});

describe('faixa da senha: cancelar', () => {
  beforeEach(() => {
    ui.answer(STATE, state(DATES));
  });

  it('pede a senha, com foco no campo; Voltar e Esc fecham sem pedir nada e devolvem o foco', async () => {
    await mount();
    expect(screen.queryByLabelText('Senha atual')).toBeNull();
    await press(PASSWORD, OPEN);
    expect(document.activeElement).toBe(screen.getByLabelText('Senha atual'));
    await press(PASSWORD, 'Voltar');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: OPEN }));
    await press(PASSWORD, OPEN);
    await act(async () => {
      fireEvent.keyDown(screen.getByLabelText('Senha atual'), { key: 'Escape' });
    });
    expect(screen.queryByLabelText('Senha atual')).toBeNull();
    expect(calls(CANCEL)).toBe(0);
  });

  it('senha certa: manda a senha como digitada, a faixa sai e a confirmação recebe o foco', async () => {
    ui.answer(CANCEL, () => ok());
    const view = await mount();
    await cancelWith(PASSWORD, ' senha com espaço ');
    expect(ui.bodies(CANCEL)).toEqual([{ currentPassword: ' senha com espaço ' }]);
    expect(screen.queryByRole('region')).toBeNull();
    const notice = screen.getByRole('status');
    expect(notice.textContent).toBe('Pedido cancelado. A senha continua a mesma.');
    expect(document.activeElement).toBe(notice);
    await navigate(view, '/users/profile');
    expect(view.container.innerHTML).toBe('');
  });

  it('senha errada aparece junto do campo, e a faixa continua', async () => {
    ui.answer(CANCEL, () => reply(400, { message: 'x', code: 'CURRENT_PASSWORD_INVALID' }));
    await mount();
    await cancelWith(PASSWORD, 'errada');
    const field = screen.getByLabelText('Senha atual') as HTMLInputElement;
    const error = document.getElementById(field.getAttribute('aria-describedby')!)!;
    expect(error.textContent).toBe('Senha atual incorreta.');
    expect(field.value).toBe('');
    expect(region(PASSWORD)).toBeTruthy();
  });

  it('falha do servidor vira "Tentar de novo"', async () => {
    ui.answer(CANCEL, () => reply(500, { message: 'quebrou' }), () => ok());
    await mount();
    await cancelWith(PASSWORD, 'certa');
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeTruthy();
    type(PASSWORD, 'certa');
    await submit(PASSWORD);
    expect(screen.getByRole('status').textContent).toContain('Pedido cancelado.');
  });

  it('409 PASSWORD_RELEASE_NOT_FOUND: a faixa sai e explica', async () => {
    ui.answer(CANCEL, () => reply(409, { message: 'x', code: 'PASSWORD_RELEASE_NOT_FOUND' }));
    await mount();
    await cancelWith(PASSWORD, 'certa');
    expect(screen.queryByRole('region')).toBeNull();
    expect(screen.getByRole('status').textContent).toBe('Já não havia pedido aberto para cancelar.');
  });

  it('clique duplo envia uma vez', async () => {
    ui.answer(CANCEL, () => new Promise<Response>(() => {}));
    await mount();
    await cancelWith(PASSWORD, 'certa');
    await submit(PASSWORD);
    expect(calls(CANCEL)).toBe(1);
    expect((screen.getByRole('button', { name: 'Aguarde...' }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('os dois pedidos abertos', () => {
  beforeEach(() => {
    ui.answer(STATE, state(DATES));
    ui.answer(FACTOR, () => ok({ ...ON, resetRequest: DATES }));
    ui.answer(CANCEL, () => ok());
    ui.answer(FACTOR_CANCEL, () => ok());
  });

  it('aparecem as duas faixas, com campos de id diferente', async () => {
    await mount();
    await press(PASSWORD, OPEN);
    await press(SECOND, OPEN);
    const [a, b] = screen.getAllByLabelText('Senha atual');
    expect(a.id).not.toBe(b.id);
  });

  it.each([
    [PASSWORD, SECOND, CANCEL, FACTOR_CANCEL],
    [SECOND, PASSWORD, FACTOR_CANCEL, CANCEL],
  ])('cancelar "%s" não mexe em "%s"', async (target, other, used, unused) => {
    await mount();
    await cancelWith(target, 'certa');
    expect(screen.queryByRole('region', { name: target })).toBeNull();
    expect(region(other)).toBeTruthy();
    expect([calls(used), calls(unused)]).toEqual([1, 0]);
  });
});

describe('uma consulta só de recovery-state por página', () => {
  it('portão do telefone e faixa dividem a resposta: redireciona e mostra o aviso', async () => {
    ui.answer(STATE, state(DATES, true));
    await app(withAuth(Content));
    expect(calls(STATE)).toBe(1);
    expect(spies.router.replace).toHaveBeenCalledWith({ pathname: '/users/recovery-phone', query: { next: '/dashboard' } });
    expect(region(PASSWORD)).toBeTruthy();
  });

  it('na página do telefone, o formulário e a faixa também', async () => {
    spies.router = { ...spies.router, asPath: '/users/recovery-phone', pathname: '/users/recovery-phone' };
    ui.answer(STATE, state(DATES, true));
    await app(RecoveryPhonePage as unknown as React.ComponentType);
    expect(calls(STATE)).toBe(1);
    expect(document.querySelector('input[name="phone"]')).toBeTruthy();
    expect(region(PASSWORD)).toBeTruthy();
  });

  it('consulta que falha não prende a página nem o portão', async () => {
    ui.answer(STATE, () => reply(500, { message: 'quebrou' }));
    await app(withAuth(Content));
    expect(screen.getByText('conteúdo')).toBeTruthy();
    expect(spies.router.replace).not.toHaveBeenCalled();
    expect(spies.notify).not.toHaveBeenCalled();
  });
});

describe('textos do pedido de liberação da senha', () => {
  it('pt e en têm as mesmas chaves', () => {
    const keys = (file: object) => Object.keys((file as { passwordRelease?: object }).passwordRelease ?? {}).sort();
    expect(keys(pt)).toEqual(['cancelled', 'gone', 'label', 'message']);
    expect(keys(en)).toEqual(keys(pt));
  });
});
