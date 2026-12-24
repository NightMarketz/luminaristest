import React from 'react';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, cleanup, act, fireEvent } from '@testing-library/react';
import MyApp from '@/pages/_app';
import { ReleaseRequestBanners } from '@/features/users/security/ReleaseRequestBanner';
import { SecondFactorService } from '@/lib/services/secondFactor.service';
import en from '../../public/locales/en/common.json';
import { tPt } from './i18nSegundoFator';
import { OFF, ON, ok, reply } from './segundoFatorServidor';
import { sectionDriver } from './segundoFatorTela';

/** SEGUNDO-FATOR item 52: a faixa do pedido de liberação em toda página logada. */

const spies = vi.hoisted(() => ({
  apiFetch: vi.fn(),
  notify: vi.fn(),
  user: null as null | { id: string },
  router: { locale: 'pt', asPath: '/dashboard', pathname: '/dashboard' },
}));
vi.mock('next/router', () => ({ useRouter: () => spies.router }));
vi.mock('next-i18next', () => ({
  appWithTranslation: (component: unknown) => component,
  useTranslation: () => ({ t: translate }),
}));
vi.mock('@/lib/api/session-fetch', () => ({ apiFetch: spies.apiFetch, apiBaseUrl: () => '' }));
vi.mock('@/lib/notifications/notify', () => ({ notify: spies.notify }));
vi.mock('@/lib/context/AuthContext', () => ({
  useAuth: () => ({ user: spies.user }),
  AuthProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
// O resto do `_app` não interessa aqui: só onde a faixa é montada.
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
  const text = (en.secondFactor as Record<string, string>)[key.replace('secondFactor.', '')] ?? key;
  return text.replace('{{date}}', String(options?.date));
}

const STATE = '/auth/second-factor';
const CANCEL = `${STATE}/reset-request/cancel`;
/** 02:30 de 25/12 em UTC é 23:30 de 24/12 no fuso dos testes (UTC-3). */
const PENDING = { ...ON, resetRequest: { requestedAt: '2026-12-24T02:30:00.000Z', availableAt: '2026-12-25T02:30:00.000Z' } };
const NONE = { ...ON, resetRequest: null };
const OPEN = 'Cancelar o pedido';

let ui: ReturnType<typeof sectionDriver>;
const reads = () => spies.apiFetch.mock.calls.filter(([path]) => path === STATE).length;
const mount = async () => {
  const view = render(<ReleaseRequestBanners />);
  await act(async () => {});
  return view;
};
const typePassword = (value: string) => ui.fill('Senha atual', value);
const navigate = async (view: ReturnType<typeof render>, asPath: string) => {
  spies.router = { ...spies.router, asPath };
  await act(async () => view.rerender(<ReleaseRequestBanners />));
};

beforeEach(() => {
  ui = sectionDriver(spies.apiFetch);
  spies.user = { id: 'ana' };
  spies.router = { locale: 'pt', asPath: '/dashboard', pathname: '/dashboard' };
});
afterEach(() => {
  cleanup();
  spies.apiFetch.mockReset();
  spies.notify.mockReset();
});

describe('faixa do pedido de liberação: quando aparece', () => {
  it('com pedido, mostra o aviso como alerta, com data e hora do fuso da pessoa', async () => {
    ui.answer(STATE, () => ok(PENDING));
    await mount();
    const text = screen.getByRole('alert').textContent;
    expect(text).toContain('A equipe recebeu um pedido para desligar o segundo fator desta conta.');
    expect(text).toContain('24 de dezembro de 2026');
    expect(text).toContain('23:30');
  });

  it('em inglês, o texto e a data seguem o idioma da tela', async () => {
    spies.router = { ...spies.router, locale: 'en' };
    ui.answer(STATE, () => ok(PENDING));
    await mount();
    const text = screen.getByRole('alert').textContent;
    expect(text).toContain('December 24, 2026');
    expect(text).toContain('11:30 PM');
    expect(screen.getByRole('button', { name: 'Cancel the request' })).toBeTruthy();
  });

  it.each([
    ['sem pedido', NONE],
    // O servidor devolve `null` para pedido vencido (item 51).
    ['fator desligado', { ...OFF, resetRequest: null }],
  ])('%s não desenha nada', async (_name, status) => {
    ui.answer(STATE, () => ok(status));
    const view = await mount();
    expect(view.container.innerHTML).toBe('');
  });

  it('sem sessão, não consulta nem desenha', async () => {
    spies.user = null;
    const view = await mount();
    expect(view.container.innerHTML).toBe('');
    expect(spies.apiFetch).not.toHaveBeenCalled();
  });

  it('consulta demorada não desenha nada enquanto não responde', async () => {
    ui.answer(STATE, () => new Promise<Response>(() => {}));
    const view = await mount();
    expect(view.container.innerHTML).toBe('');
  });

  it('não repete a consulta a cada navegação', async () => {
    ui.answer(STATE, () => ok(NONE));
    const view = await mount();
    await navigate(view, '/users/profile');
    await navigate(view, '/dashboard/crm');
    expect(reads()).toBe(1);
  });

  it('falha não desenha nada nem avisa na tela; a navegação seguinte tenta de novo', async () => {
    ui.answer(STATE, () => reply(500, { message: 'quebrou' }), () => ok(PENDING));
    const view = await mount();
    expect(view.container.innerHTML).toBe('');
    expect(spies.notify).not.toHaveBeenCalled();
    await navigate(view, '/users/profile');
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(reads()).toBe(2);
  });

  it('em StrictMode (o da aplicação) consulta uma vez e mostra a faixa', async () => {
    ui.answer(STATE, () => ok(PENDING));
    render(
      <React.StrictMode>
        <ReleaseRequestBanners />
      </React.StrictMode>,
    );
    await act(async () => {});
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(reads()).toBe(1);
  });

  it('trocar de conta tira a faixa, e a resposta atrasada da conta anterior é descartada', async () => {
    let late!: (response: Response) => void;
    ui.answer(STATE, () => new Promise<Response>((resolve) => (late = resolve)), () => ok(NONE));
    const view = await mount();
    spies.user = { id: 'bia' };
    await navigate(view, '/dashboard');
    await act(async () => late(ok(PENDING)));
    expect(view.container.innerHTML).toBe('');
    expect(reads()).toBe(2);
  });

  it('desligar o fator na mesma aba relê o estado e tira a faixa', async () => {
    ui.answer(STATE, () => ok(PENDING), () => ok({ ...OFF, resetRequest: null }));
    ui.answer(`${STATE}/disable`, () => ok());
    const view = await mount();
    await act(async () => {
      await SecondFactorService.disable({ currentPassword: 'x' });
    });
    expect(view.container.innerHTML).toBe('');
  });
});

describe('faixa do pedido de liberação: cancelar', () => {
  beforeEach(() => {
    ui.answer(STATE, () => ok(PENDING));
  });

  it('pede a senha, com foco no campo; Voltar e Esc fecham sem pedir nada e devolvem o foco', async () => {
    await mount();
    expect(screen.queryByLabelText('Senha atual')).toBeNull();
    await ui.click(OPEN);
    expect(document.activeElement).toBe(screen.getByLabelText('Senha atual'));
    await ui.click('Voltar');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: OPEN }));
    await ui.click(OPEN);
    await act(async () => {
      fireEvent.keyDown(screen.getByLabelText('Senha atual'), { key: 'Escape' });
    });
    expect(screen.queryByLabelText('Senha atual')).toBeNull();
    expect(ui.bodies(CANCEL)).toEqual([]);
  });

  it('senha certa: a faixa sai e fica a confirmação, com o foco nela', async () => {
    ui.answer(CANCEL, () => ok());
    const view = await mount();
    await ui.click(OPEN);
    typePassword(' senha com espaço ');
    await ui.submit();
    expect(ui.bodies(CANCEL)).toEqual([{ currentPassword: ' senha com espaço ' }]);
    expect(screen.queryByRole('alert')).toBeNull();
    const notice = screen.getByRole('status');
    expect(notice.textContent).toBe('Pedido cancelado. O segundo fator continua ligado.');
    expect(document.activeElement).toBe(notice);
    await navigate(view, '/users/profile');
    expect(view.container.innerHTML).toBe('');
  });

  it('senha errada aparece junto do campo, e a faixa continua', async () => {
    ui.answer(CANCEL, () => reply(400, { message: 'x', code: 'CURRENT_PASSWORD_INVALID' }));
    await mount();
    await ui.click(OPEN);
    typePassword('errada');
    await ui.submit();
    const field = screen.getByLabelText('Senha atual') as HTMLInputElement;
    const error = document.getElementById(field.getAttribute('aria-describedby')!)!;
    expect(error.textContent).toBe('Senha atual incorreta.');
    expect(error.getAttribute('role')).toBe('alert');
    expect(field.value).toBe('');
    expect(screen.queryByRole('button', { name: 'Tentar de novo' })).toBeNull();
  });

  it('falha do servidor vira "Tentar de novo", e a segunda tentativa cancela', async () => {
    ui.answer(CANCEL, () => reply(500, { message: 'quebrou' }), () => ok());
    await mount();
    await ui.click(OPEN);
    typePassword('certa');
    await ui.submit();
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeTruthy();
    typePassword('certa');
    await ui.submit();
    expect(screen.getByRole('status').textContent).toContain('Pedido cancelado.');
  });

  it('409: a faixa sai com o texto de que não havia mais pedido', async () => {
    ui.answer(CANCEL, () => reply(409, { message: 'x', code: 'SECOND_FACTOR_RESET_REQUEST_NOT_FOUND' }));
    await mount();
    await ui.click(OPEN);
    typePassword('certa');
    await ui.submit();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByLabelText('Senha atual')).toBeNull();
    expect(screen.getByRole('status').textContent).toBe('Já não havia pedido aberto para cancelar.');
  });

  it('clique duplo envia uma vez, com os botões desligados durante o envio', async () => {
    let release!: (response: Response) => void;
    ui.answer(CANCEL, () => new Promise<Response>((resolve) => (release = resolve)));
    await mount();
    await ui.click(OPEN);
    typePassword('certa');
    await ui.submit();
    await ui.submit();
    expect(ui.bodies(CANCEL)).toHaveLength(1);
    expect((screen.getByRole('button', { name: 'Aguarde...' }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: 'Voltar' }) as HTMLButtonElement).disabled).toBe(true);
    await act(async () => release(ok()));
  });

  it('o campo da faixa não repete o id do campo de senha do perfil', async () => {
    await mount();
    await ui.click(OPEN);
    expect(screen.getByLabelText('Senha atual').id).not.toBe('secondFactor-currentPassword');
  });
});

describe('faixa do pedido de liberação: toda página logada', () => {
  const Page = () => <p>conteúdo</p>;
  const app = async (pathname: string) => {
    spies.router = { locale: 'pt', asPath: pathname, pathname };
    render(<MyApp {...({ Component: Page, pageProps: {}, router: spies.router } as unknown as React.ComponentProps<typeof MyApp>)} />);
    await act(async () => {});
  };

  it.each(['/', '/dashboard', '/users/profile'])('%s mostra a faixa dentro do conteúdo principal', async (path) => {
    ui.answer(STATE, () => ok(PENDING));
    await app(path);
    expect(screen.getByRole('main').contains(screen.getByRole('alert'))).toBe(true);
  });

  it.each(['/users/login', '/users/signup'])('%s não mostra nem consulta', async (path) => {
    ui.answer(STATE, () => ok(PENDING));
    await app(path);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(reads()).toBe(0);
  });
});
