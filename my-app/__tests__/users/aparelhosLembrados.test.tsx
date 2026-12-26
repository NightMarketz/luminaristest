import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, act, fireEvent } from '@testing-library/react';
import { tPt } from './i18nSegundoFator';
import { ok, ON, reply } from './segundoFatorServidor';
import { sectionDriver } from './segundoFatorTela';

(globalThis as unknown as { React: typeof React }).React = React;

/** SEGUNDO-FATOR item 39: a caixa no passo do código e a lista de aparelhos no perfil. Só o `fetch` é falso. */
const spies = vi.hoisted(() => ({ apiFetch: vi.fn() }));
vi.mock('next/router', () => ({ useRouter: () => ({ locale: 'pt' }) }));
vi.mock('next-i18next', () => ({ useTranslation: () => ({ t: tPt }) }));
vi.mock('@/lib/api/session-fetch', () => ({ apiFetch: spies.apiFetch, apiBaseUrl: () => '' }));

import { LoginSecondFactorStep } from '@/features/users/security/LoginSecondFactorStep';

const LIST = '/auth/second-factor/devices';
const STEP2 = '/auth/login/second-factor';
const { answer, bodies, click, mount } = sectionDriver(spies.apiFetch);
const device = (id: string, label: string, current = false) => ({
  id,
  label,
  current,
  createdAt: '2026-12-20T12:00:00.000Z',
  expiresAt: '2027-03-20T12:00:00.000Z',
});
const TWO = [device('d1', 'Chrome · Windows', true), device('d2', '')];
const calls = (path: string) => spies.apiFetch.mock.calls.filter(([route]) => route === path);
const rowButtons = () => screen.queryAllByRole('button', { name: 'Revogar' });

afterEach(() => {
  cleanup();
  spies.apiFetch.mockClear();
});

describe('caixa "lembrar este aparelho" no passo do código', () => {
  const box = () => screen.getByRole('checkbox', { name: 'Lembrar este aparelho por 90 dias' }) as HTMLInputElement;
  const send = async (value: string) => {
    fireEvent.change(document.querySelector('#secondFactorValue')!, { target: { value } });
    await act(async () => {
      fireEvent.submit(document.querySelector('form')!);
    });
  };
  const show = () => {
    answer(STEP2, () => reply(401, { code: 'SECOND_FACTOR_INVALID', message: 'x' }));
    render(<LoginSecondFactorStep onSuccess={vi.fn()} onExpired={vi.fn()} onBack={vi.fn()} />);
  };

  it('nasce desmarcada e o campo não vai no pedido', async () => {
    show();
    expect(box().checked).toBe(false);
    await send('123456');
    expect(bodies(STEP2)).toEqual([{ code: '123456' }]);
  });

  it('marcada: vai rememberDevice com o código, e segue marcada depois do código errado', async () => {
    show();
    fireEvent.click(box());
    await send('123456');
    expect(bodies(STEP2)).toEqual([{ code: '123456', rememberDevice: true }]);
    expect(box().checked).toBe(true);
  });

  it('com a frase não há caixa e o campo não vai', async () => {
    show();
    fireEvent.click(box());
    await click('Usar a frase de recuperação');
    expect(screen.queryByRole('checkbox')).toBeNull();
    await send('abacate abdomen');
    expect(bodies(STEP2)).toEqual([{ recoveryPhrase: 'abacate abdomen' }]);
  });
});

describe('aparelhos lembrados no perfil', () => {
  it('fator desligado: não mostra nem pede a lista', async () => {
    await mount({ ...ON, enabled: false });
    expect(screen.queryByText('Aparelhos lembrados')).toBeNull();
    expect(calls(LIST)).toHaveLength(0);
  });

  it('carregando e vazio', async () => {
    let release!: (r: Response) => void;
    answer(LIST, () => new Promise<Response>((resolve) => (release = resolve)));
    await mount(ON);
    expect(screen.getByText('Carregando...')).toBeTruthy();
    await act(async () => release(ok([])));
    expect(screen.getByText('Nenhum aparelho lembrado.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Revogar todos' })).toBeNull();
  });

  it('erro com "tentar de novo" relê a lista', async () => {
    answer(LIST, () => reply(500, { message: 'x' }), () => ok(TWO));
    await mount(ON);
    expect(screen.getByRole('alert')).toBeTruthy();
    await click('Tentar de novo');
    expect(rowButtons()).toHaveLength(2);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('marca o atual, nomeia o não identificado e não interpreta HTML do rótulo', async () => {
    answer(LIST, () => ok([...TWO, device('d3', '<img src=x>')]));
    await mount(ON);
    expect(screen.getAllByText('Este aparelho')).toHaveLength(1);
    expect(screen.getByText('Aparelho não identificado')).toBeTruthy();
    expect(screen.getByText('<img src=x>')).toBeTruthy();
    expect(document.querySelector('img')).toBeNull();
  });

  it('clique duplo revoga uma vez, desabilita enquanto vai e relê a lista', async () => {
    answer(LIST, () => ok(TWO), () => ok([TWO[1]]));
    let release!: (r: Response) => void;
    answer(`${LIST}/d1/revoke`, () => new Promise<Response>((resolve) => (release = resolve)));
    await mount(ON);
    const first = rowButtons()[0];
    await act(async () => {
      fireEvent.click(first);
      fireEvent.click(first);
    });
    expect(calls(`${LIST}/d1/revoke`)).toHaveLength(1);
    expect((first as HTMLButtonElement).disabled).toBe(true);
    await act(async () => release(ok()));
    expect(rowButtons()).toHaveLength(1);
    expect(document.activeElement?.textContent).toBe('Aparelhos lembrados');
  });

  it('falha ao revogar: mostra o erro e mantém a lista relida', async () => {
    answer(LIST, () => ok(TWO));
    answer(`${LIST}/d1/revoke`, () => reply(500, { message: 'x' }));
    await mount(ON);
    await act(async () => {
      fireEvent.click(rowButtons()[0]);
    });
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(rowButtons()).toHaveLength(2);
    expect(calls(LIST)).toHaveLength(2);
  });

  it('revogar todos esvazia', async () => {
    answer(LIST, () => ok(TWO), () => ok([]));
    answer(`${LIST}/revoke-all`, () => ok());
    await mount(ON);
    await click('Revogar todos');
    expect(calls(`${LIST}/revoke-all`)).toHaveLength(1);
    expect(screen.getByText('Nenhum aparelho lembrado.')).toBeTruthy();
  });
});
