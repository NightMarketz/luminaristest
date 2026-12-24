import React from 'react';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { screen, cleanup, act, fireEvent } from '@testing-library/react';
import { tPt } from './i18nSegundoFator';
import { OFF, ON, SETUP, WORDS, ok, reply } from './segundoFatorServidor';
import { sectionDriver } from './segundoFatorTela';

/** SEGUNDO-FATOR item 30: ligar em 4 passos; a frase e o segredo não ficam para trás. */

const spies = vi.hoisted(() => ({ apiFetch: vi.fn() }));
vi.mock('next/router', () => ({ useRouter: () => ({ locale: 'pt' }) }));
vi.mock('next-i18next', () => ({ useTranslation: () => ({ t: tPt }) }));
vi.mock('@/lib/api/session-fetch', () => ({ apiFetch: spies.apiFetch, apiBaseUrl: () => '' }));

const BASE = '/auth/second-factor';
const writeText = vi.fn(async (_text: string) => {});
const logs: unknown[] = [];
let ui: ReturnType<typeof sectionDriver>;

beforeEach(() => {
  ui = sectionDriver(spies.apiFetch);
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
  (['log', 'info', 'warn', 'error', 'debug'] as const).forEach((level) =>
    vi.spyOn(console, level).mockImplementation((...args) => void logs.push(args)),
  );
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  spies.apiFetch.mockReset();
  writeText.mockClear();
  logs.length = 0;
});

async function reachPhrase() {
  const view = await ui.mount(OFF);
  ui.answer(`${BASE}/setup`, () => ok(SETUP));
  await ui.click('Ligar o segundo fator');
  ui.fill('Senha atual', 'Senha123');
  ui.fill('Telefone com DDD', '11988887777');
  await ui.submit();
  await ui.click('Continuar');
  return view;
}

describe('ligar o segundo fator', () => {
  it('dono sem telefone vê o campo com a finalidade; funcionário e dono com telefone não veem', async () => {
    await ui.mount(OFF);
    await ui.click('Ligar o segundo fator');
    expect(screen.getByLabelText('Telefone com DDD')).toBeTruthy();
    expect(screen.getByText('Usado só para avisar você se alguém pedir para recuperar esta conta.')).toBeTruthy();
    for (const [status, actor] of [[OFF, 'MEMBER'], [{ ...OFF, phoneLast4: '7777' }, 'OWNER']] as const) {
      cleanup();
      await ui.mount(status, actor);
      await ui.click('Ligar o segundo fator');
      expect(screen.getByLabelText('Senha atual')).toBeTruthy();
      expect(screen.queryByLabelText('Telefone com DDD')).toBeNull();
    }
  });

  it('QR e chave, frase numerada com copiar, 3 palavras conferidas na tela e código', async () => {
    await ui.mount(OFF);
    ui.answer(`${BASE}/setup`, () => ok(SETUP));
    await ui.click('Ligar o segundo fator');
    expect(document.activeElement).toBe(screen.getByLabelText('Senha atual'));
    ui.fill('Senha atual', 'Senha123');
    ui.fill('Telefone com DDD', '11988887777');
    await ui.submit();
    expect(ui.bodies(`${BASE}/setup`)).toEqual([{ currentPassword: 'Senha123', phone: '11988887777' }]);

    const qr = screen.getByRole('img', { name: 'QR do segundo fator' });
    expect(qr.querySelector('path')!.getAttribute('d')!.length).toBeGreaterThan(500);
    expect(screen.getByText(SETUP.secret)).toBeTruthy();
    await ui.click('Continuar');
    expect(document.body.innerHTML).not.toContain(SETUP.secret);
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual(WORDS.map((w, i) => `${i + 1}.${w}`));
    await ui.click('Copiar');
    expect(writeText).toHaveBeenCalledWith(WORDS.join(' '));
    expect(screen.getByRole('status').textContent).toBe('Frase copiada.');

    await ui.click('Já anotei');
    ui.noPhraseAnywhere();
    ui.fillWords([WORDS[1], 'errada', WORDS[10]]);
    ui.fill('Código de 6 dígitos', '123456');
    await ui.submit();
    expect(screen.getByRole('alert').textContent).toBe('As palavras não conferem com a frase.');
    expect(ui.bodies(`${BASE}/confirm`)).toEqual([]);

    ui.answer(`${BASE}/confirm`, () => ok({ enabledAt: ON.enabledAt }));
    ui.answer(BASE, () => ok(ON));
    ui.fillWords([' ABDOMEN ', WORDS[4], WORDS[10]]);
    ui.fill('Código de 6 dígitos', '123456');
    await ui.submit();
    expect(ui.bodies(`${BASE}/confirm`)).toEqual([
      { code: '123456', words: [2, 5, 11].map((position) => ({ position, word: WORDS[position - 1] })) },
    ]);
    expect(screen.getByRole('status').textContent).toBe('Segundo fator ligado.');
    ui.noPhraseAnywhere();
    expect(JSON.stringify(logs)).not.toMatch(new RegExp(`${WORDS.join('|')}|${SETUP.secret}`));
    // Nenhum serviço de fora recebe o segredo: só as rotas do próprio Luminaris.
    expect(spies.apiFetch.mock.calls.every(([path]) => /^\/(auth|tenant)\//.test(path))).toBe(true);
  });

  it('cancelar com Esc na frase a descarta, devolve o foco à seção e recarregar não a traz', async () => {
    const view = await reachPhrase();
    fireEvent.keyDown(screen.getByText(WORDS[0]), { key: 'Escape' });
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Segundo fator' }));
    ui.noPhraseAnywhere();
    await ui.click('Ligar o segundo fator');
    ui.noPhraseAnywhere();
    view.unmount();
    await ui.mount(OFF);
    ui.noPhraseAnywhere();
  });

  it('cadastro vencido volta à senha com o motivo', async () => {
    await reachPhrase();
    await ui.click('Já anotei');
    ui.answer(`${BASE}/confirm`, () => reply(409, { code: 'SECOND_FACTOR_SETUP_EXPIRED', message: 'x' }));
    ui.fillWords();
    ui.fill('Código de 6 dígitos', '123456');
    await ui.submit();
    expect(screen.getByRole('alert').textContent).toBe('O prazo acabou: comece de novo.');
    expect(screen.getByLabelText('Senha atual')).toBeTruthy();
  });

  it('503 ao ligar mostra recurso indisponível e apaga a senha', async () => {
    await ui.mount(OFF, 'MEMBER');
    ui.answer(`${BASE}/setup`, () => reply(503, { message: 'x' }));
    await ui.click('Ligar o segundo fator');
    ui.fill('Senha atual', 'Senha123');
    await ui.submit();
    expect(screen.getByRole('alert').textContent).toBe('Recurso indisponível, fale com o suporte.');
    expect((screen.getByLabelText('Senha atual') as HTMLInputElement).value).toBe('');
  });

  it.each(['setup', 'confirm'])('dois envios seguidos de %s fazem um pedido só', async (route) => {
    if (route === 'confirm') {
      await reachPhrase();
      await ui.click('Já anotei');
      ui.fillWords();
      ui.fill('Código de 6 dígitos', '123456');
    } else {
      await ui.mount(OFF, 'MEMBER');
      await ui.click('Ligar o segundo fator');
      ui.fill('Senha atual', 'Senha123');
    }
    ui.answer(`${BASE}/${route}`, () => new Promise<Response>(() => {}));
    const before = ui.bodies(`${BASE}/${route}`).length;
    act(() => {
      fireEvent.submit(ui.form());
      fireEvent.submit(ui.form());
    });
    expect(ui.bodies(`${BASE}/${route}`)).toHaveLength(before + 1);
  });
});
