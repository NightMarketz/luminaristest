import React from 'react';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, cleanup, act, fireEvent } from '@testing-library/react';
import { SecondFactorSection } from '@/features/users/security/SecondFactorSection';
import { tPt } from './i18nSegundoFator';
import { OFF, ON, PHRASE, ok, reply } from './segundoFatorServidor';
import { sectionDriver } from './segundoFatorTela';

/** SEGUNDO-FATOR itens 30 e 32: estados da seção, desligar, trocar a frase e o telefone. */

const spies = vi.hoisted(() => ({ apiFetch: vi.fn() }));
vi.mock('next/router', () => ({ useRouter: () => ({ locale: 'pt' }) }));
vi.mock('next-i18next', () => ({ useTranslation: () => ({ t: tPt }) }));
vi.mock('@/lib/api/session-fetch', () => ({ apiFetch: spies.apiFetch, apiBaseUrl: () => '' }));

const BASE = '/auth/second-factor';
const PHRASE_ROUTE = `${BASE}/recovery-phrase`;
let ui: ReturnType<typeof sectionDriver>;

beforeEach(() => {
  ui = sectionDriver(spies.apiFetch);
});
afterEach(() => {
  cleanup();
  spies.apiFetch.mockReset();
});

describe('seção do segundo fator: estados', () => {
  it('carregando, depois desligado', async () => {
    let release!: (response: Response) => void;
    ui.answer(BASE, () => new Promise<Response>((resolve) => (release = resolve)));
    ui.answer('/tenant/me', () => ok({ actorKind: 'OWNER' }));
    render(<SecondFactorSection />);
    expect(screen.getByRole('status').textContent).toBe('Carregando...');
    await act(async () => release(ok(OFF)));
    expect(screen.getByText('O segundo fator está desligado.')).toBeTruthy();
  });

  it('erro mostra "Tentar de novo", que recarrega', async () => {
    ui.answer('/tenant/me', () => ok({ actorKind: 'OWNER' }));
    ui.answer(BASE, () => reply(503, { message: 'x' }), () => ok(ON));
    render(<SecondFactorSection />);
    await act(async () => {});
    expect(screen.getByRole('alert').textContent).toBe('Recurso indisponível, fale com o suporte.');
    await ui.click('Tentar de novo');
    expect(screen.getByText(/Ligado desde 20\/12\/2026/)).toBeTruthy();
    expect(screen.getByText('Telefone de recuperação com final 7777')).toBeTruthy();
  });

  it('403 diz que não há permissão e não oferece tentar de novo', async () => {
    ui.answer('/tenant/me', () => ok({ actorKind: 'OWNER' }));
    ui.answer(BASE, () => reply(403, { message: 'x' }));
    render(<SecondFactorSection />);
    await act(async () => {});
    expect(screen.getByRole('alert').textContent).toBe('Você não tem permissão para gerenciar o segundo fator.');
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('desligar', () => {
  it('pede a senha; senha errada mostra o motivo e não sai do passo', async () => {
    await ui.mount(ON);
    await ui.click('Desligar');
    ui.answer(`${BASE}/disable`, () => reply(400, { code: 'CURRENT_PASSWORD_INVALID', message: 'x' }), () => ok());
    ui.fill('Senha atual', 'errada');
    await ui.submit();
    expect(screen.getByRole('alert').textContent).toBe('Senha atual incorreta.');
    ui.answer(BASE, () => ok(OFF));
    ui.answer(`${BASE}/disable`, () => ok());
    ui.fill('Senha atual', 'Senha123');
    await ui.submit();
    expect(ui.bodies(`${BASE}/disable`)).toEqual([{ currentPassword: 'errada' }, { currentPassword: 'Senha123' }]);
    expect(screen.getByRole('status').textContent).toBe('Segundo fator desligado.');
  });

  it('dois envios seguidos fazem um pedido só', async () => {
    await ui.mount(ON);
    await ui.click('Desligar');
    ui.fill('Senha atual', 'Senha123');
    ui.answer(`${BASE}/disable`, () => new Promise<Response>(() => {}));
    act(() => {
      fireEvent.submit(ui.form());
      fireEvent.submit(ui.form());
    });
    expect(ui.bodies(`${BASE}/disable`)).toHaveLength(1);
  });
});

async function askNewPhrase() {
  await ui.click('Trocar a frase');
  ui.fill('Senha atual', 'Senha123');
  ui.fill('Código de 6 dígitos', '123456');
  await ui.submit();
}

describe('trocar a frase', () => {
  it('pede senha e código, mostra a frase nova e confirma as 3 palavras', async () => {
    await ui.mount(ON);
    ui.answer(PHRASE_ROUTE, () => ok(PHRASE));
    ui.answer(`${PHRASE_ROUTE}/confirm`, () => ok());
    await askNewPhrase();
    expect(ui.bodies(PHRASE_ROUTE)).toEqual([{ currentPassword: 'Senha123', code: '123456' }]);
    await ui.click('Já anotei');
    ui.noPhraseAnywhere();
    expect(screen.queryByLabelText('Código de 6 dígitos')).toBeNull();
    ui.fillWords();
    await ui.submit();
    expect(ui.bodies(`${PHRASE_ROUTE}/confirm`)[0].words).toHaveLength(3);
    expect(screen.getByRole('status').textContent).toBe('Frase trocada.');
    ui.noPhraseAnywhere();
  });

  it('frase vencida volta à senha e ao código, com o motivo', async () => {
    await ui.mount(ON);
    ui.answer(PHRASE_ROUTE, () => ok(PHRASE));
    ui.answer(`${PHRASE_ROUTE}/confirm`, () => reply(409, { code: 'RECOVERY_PHRASE_EXPIRED', message: 'x' }));
    await askNewPhrase();
    await ui.click('Já anotei');
    ui.fillWords();
    await ui.submit();
    expect(screen.getByRole('alert').textContent).toBe('O prazo acabou: comece de novo.');
    expect(screen.getByLabelText('Senha atual')).toBeTruthy();
  });

  it('bloqueio mostra o tempo que falta', async () => {
    await ui.mount(ON);
    ui.answer(PHRASE_ROUTE, () => reply(400, { code: 'SECOND_FACTOR_LOCKED', retryAfterSeconds: 45, message: 'x' }));
    await askNewPhrase();
    expect(screen.getByRole('alert').textContent).toBe('Muitas tentativas. Tente de novo em 45 s.');
  });
});

describe('trocar o telefone', () => {
  it.each([
    ['ligado pede o código', ON, 'Código de 6 dígitos', '123456', { code: '123456' }],
    ['desligado pede a senha', { ...OFF, phoneLast4: '7777' }, 'Senha atual', 'Senha123', { currentPassword: 'Senha123' }],
  ])('%s', async (_name, status, label, value, proof) => {
    await ui.mount(status);
    ui.answer('/auth/recovery-phone', () => ok());
    await ui.click('Trocar telefone');
    ui.fill('Telefone novo com DDD', '11977776666');
    ui.fill(label, value);
    await ui.submit();
    expect(ui.bodies('/auth/recovery-phone')).toEqual([{ phone: '11977776666', ...proof }]);
    expect(screen.getByRole('status').textContent).toBe('Telefone trocado.');
  });

  it('funcionário não vê telefone', async () => {
    await ui.mount(ON, 'MEMBER');
    expect(screen.queryByRole('button', { name: 'Trocar telefone' })).toBeNull();
    expect(screen.queryByText(/final 7777/)).toBeNull();
  });
});
