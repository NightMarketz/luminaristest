import React from 'react';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, cleanup, act, waitFor } from '@testing-library/react';

(globalThis as unknown as { React: typeof React }).React = React;

const deleteCookie = vi.fn();
const getCookie = vi.fn(() => 'header.payload.signature');
const rota = vi.hoisted(() => ({ mudou: () => {} }));
vi.mock('next/router', () => ({
  useRouter: () => ({
    push: vi.fn(), replace: vi.fn(), locale: 'pt', asPath: '/',
    events: { on: (_evento: string, aviso: () => void) => { rota.mudou = aviso; }, off: vi.fn() },
  }),
}));
vi.mock('cookies-next', () => ({ getCookie: () => getCookie(), deleteCookie: (...a: unknown[]) => deleteCookie(...a) }));
vi.mock('@/lib/notifications/notify', () => ({ notify: vi.fn() }));

import { AuthProvider, useAuth } from '../AuthContext';
// Pelo caminho de uma tela: service → apiClient (o lint gate barra importar o apiClient fora de lib/services).
import { SetupService } from '../../services/setup.service';
import { UserService } from '../../services/user.service';

/**
 * Sessão no cookie `httpOnly` (BE-INCR-FIX-AUTH-CONTA-19, itens 10 e 11). O "navegador" do teste guarda a versão da
 * sessão no cookie: cada pedido leva a versão do momento do envio, e o servidor responde 401 para versão antiga.
 */
const ME = { data: { id: 'u1', username: 'ana', email: 'a@x.com', name: 'Ana', role: 'USER', locale: 'pt', currency: 'BRL' } };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

let cookie = 1;
let server = 1;
let renewals: Array<() => void> = [];
const calls: string[] = [];

function browser() {
  return vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const path = String(url).replace(/^.*\/api/, '');
    calls.push(`${init?.method ?? 'GET'} ${path}`);
    const sent = cookie;
    if (init?.method === 'PUT') {
      server += 1; // o servidor já gravou a senha; a resposta, com o cookie novo, ainda está a caminho
      const version = server;
      await new Promise<void>((resolve) => renewals.push(resolve));
      cookie = version;
      return json({ success: true, data: ME.data });
    }
    await Promise.resolve();
    return sent === server ? json(ME) : json({ message: 'Invalid or expired token' }, 401);
  });
}

function Status() {
  const { isAuthenticated, isLoading } = useAuth();
  return <span>{isLoading ? '...' : isAuthenticated ? 'logado' : 'deslogado'}</span>;
}

const meCalls = () => calls.filter((c) => c === 'GET /auth/me').length;
const burst = () => Promise.all([1, 2, 3, 4, 5].map(() => SetupService.getPresets().catch(() => undefined)));
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 20)); });

async function montar(estado = 'logado') {
  render(<AuthProvider><Status /></AuthProvider>);
  await waitFor(() => expect(screen.getByText(estado)).toBeTruthy());
}

describe('AuthContext com a sessão no cookie', () => {
  beforeEach(() => {
    cookie = 1;
    server = 1;
    renewals = [];
    calls.length = 0;
    vi.stubGlobal('fetch', browser());
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('pergunta ao /auth/me sem ler token, com credenciais, e só então apaga o auth_token antigo, uma vez', async () => {
    await montar();
    const [, init] = vi.mocked(globalThis.fetch).mock.calls[0] as [string, RequestInit];
    expect(init.credentials).toBe('include');
    expect(new Headers(init.headers).get('authorization')).toBeNull();
    expect(getCookie).not.toHaveBeenCalled();
    expect(deleteCookie.mock.calls).toEqual([['auth_token', { path: '/' }]]);
  });

  it('sem sessão: deslogado, sem apagar cookie (quem limpa é o servidor)', async () => {
    cookie = 0;
    await montar('deslogado');
    expect(deleteCookie).not.toHaveBeenCalled();
  });

  it('cinco 401 juntos com a sessão vencida: uma confirmação só, e vai ao login', async () => {
    await montar();
    calls.length = 0;
    server = 2;
    await act(async () => { await burst(); });
    await waitFor(() => expect(screen.getByText('deslogado')).toBeTruthy());
    await settle();
    expect(meCalls()).toBe(1);
  });

  it('401 com a sessão ainda válida no /auth/me: continua logado, sem laço', async () => {
    await montar();
    vi.mocked(globalThis.fetch).mockImplementation(async (url) => {
      calls.push(`GET ${String(url).replace(/^.*\/api/, '')}`);
      return String(url).endsWith('/auth/me') ? json(ME) : json({}, 401);
    });
    calls.length = 0;
    await act(async () => { await burst(); });
    await settle();
    expect(screen.getByText('logado')).toBeTruthy();
    expect(meCalls()).toBe(1);
    expect(calls).toHaveLength(6);
  });

  it('/auth/me fora do ar na confirmação: não declara a sessão vencida', async () => {
    await montar();
    vi.mocked(globalThis.fetch).mockImplementation(async (url) => {
      if (String(url).endsWith('/auth/me')) throw new TypeError('Failed to fetch');
      return json({}, 401);
    });
    await act(async () => { await burst(); });
    await settle();
    expect(screen.getByText('logado')).toBeTruthy();
  });

  it('troca da própria senha com pedidos em voo: o 401 chega antes do cookie novo e a pessoa continua logada', async () => {
    await montar();
    calls.length = 0;
    let troca!: Promise<unknown>;
    await act(async () => {
      troca = UserService.updateProfile('u1', { password: 'Aa1-nova-senha', currentPassword: 'x' });
      await burst(); // todos com o cookie antigo: 401 antes de a resposta da troca chegar
    });
    await settle();
    expect(meCalls()).toBe(0); // a confirmação espera a resposta que traz o cookie novo
    expect(screen.getByText('logado')).toBeTruthy();

    await act(async () => { renewals.forEach((resolve) => resolve()); await troca; });
    await settle();
    expect(screen.getByText('logado')).toBeTruthy();
    expect(meCalls()).toBe(1);
  });

  it.each([
    ['banco falhando (503)', async () => new Response('{}', { status: 503 })],
    ['servidor fora do ar', async () => { throw new TypeError('Failed to fetch'); }],
  ] as Array<[string, () => Promise<Response>]>)('mudar de tela com %s: continua logado; com 401, sai', async (_caso, resposta) => {
    await montar();
    const falha = vi.fn(resposta);
    vi.stubGlobal('fetch', falha);
    await act(async () => { rota.mudou(); });
    await settle();
    expect(falha).toHaveBeenCalledTimes(1);
    expect(screen.getByText('logado')).toBeTruthy();

    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 401 })));
    await act(async () => { rota.mudou(); });
    await settle();
    expect(screen.getByText('deslogado')).toBeTruthy();
  });

  it('mudar de tela com a troca da própria senha a caminho: espera o cookie novo antes de perguntar', async () => {
    await montar();
    calls.length = 0;
    let troca!: Promise<unknown>;
    await act(async () => {
      troca = UserService.updateProfile('u1', { password: 'Aa1-nova-senha', currentPassword: 'x' });
      rota.mudou();
    });
    await settle();
    expect(meCalls()).toBe(0); // com o cookie antigo a resposta seria 401, e a pessoa sairia sem motivo
    expect(screen.getByText('logado')).toBeTruthy();

    await act(async () => { renewals.forEach((resolve) => resolve()); await troca; });
    await settle();
    expect(meCalls()).toBe(1);
    expect(screen.getByText('logado')).toBeTruthy();
  });
});
