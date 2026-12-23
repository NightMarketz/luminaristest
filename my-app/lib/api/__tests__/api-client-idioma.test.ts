import { describe, it, expect, vi, beforeEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import { apiClient, NETWORK_ERROR_MESSAGE, API_TIMEOUT_MESSAGE } from '../api-client';
import { notify } from '../../notifications/notify';

/**
 * L25: a mensagem de rede/timeout segue o idioma da tela. Sem i18n iniciado (servidor, testes) volta ao
 * português das constantes, que continuam sendo o que o código compara.
 */
const i18nState = vi.hoisted(() => ({
  instance: null as null | { isInitialized: boolean; t: (key: string, opts?: { defaultValue?: string }) => string },
}));
vi.mock('react-i18next', () => ({ getI18n: () => i18nState.instance }));
vi.mock('cookies-next', () => ({ getCookie: () => 'cookie-tok' }));
vi.mock('../../notifications/notify', () => ({ notify: vi.fn() }));

const en = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'public/locales/en/common.json'), 'utf8'));

describe('apiClient — mensagens de rede no idioma da tela (L25)', () => {
  beforeEach(() => {
    globalThis.fetch = vi.fn();
    vi.mocked(notify).mockClear();
    i18nState.instance = null;
  });

  it('sem i18n iniciado: falha de rede usa o texto português da constante', async () => {
    vi.mocked(globalThis.fetch).mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(apiClient.get('/x')).rejects.toEqual(new Error(NETWORK_ERROR_MESSAGE));
    expect(notify).toHaveBeenCalledWith(NETWORK_ERROR_MESSAGE, 'error', 'Erro');
  });

  it('com i18n em inglês: falha de rede mostra e rejeita com o texto em inglês', async () => {
    i18nState.instance = {
      isInitialized: true,
      t: (key, opts) => en[key] ?? opts?.defaultValue ?? key,
    };
    vi.mocked(globalThis.fetch).mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(apiClient.get('/x')).rejects.toEqual(new Error(en.apiNetworkErrorMessage));
    expect(notify).toHaveBeenCalledWith(en.apiNetworkErrorMessage, 'error', 'Erro');
  });

  it('com i18n em inglês: timeout mostra e rejeita com o texto em inglês', async () => {
    i18nState.instance = {
      isInitialized: true,
      t: (key, opts) => en[key] ?? opts?.defaultValue ?? key,
    };
    vi.mocked(globalThis.fetch).mockRejectedValue(new DOMException('timeout', 'TimeoutError'));
    await expect(apiClient.get('/x')).rejects.toEqual(new Error(en.apiTimeoutMessage));
    expect(notify).toHaveBeenCalledWith(en.apiTimeoutMessage, 'error', 'Erro');
    expect(en.apiTimeoutMessage).not.toBe(API_TIMEOUT_MESSAGE);
  });

  it('i18n instalado mas não iniciado: continua em português', async () => {
    i18nState.instance = { isInitialized: false, t: () => 'INGLÊS-NÃO-DEVERIA' };
    vi.mocked(globalThis.fetch).mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(apiClient.get('/x')).rejects.toEqual(new Error(NETWORK_ERROR_MESSAGE));
  });
});
