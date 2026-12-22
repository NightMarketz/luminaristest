import React from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import pt from '../public/locales/pt/common.json';
import en from '../public/locales/en/common.json';

(globalThis as unknown as { React: typeof React }).React = React;

/** Teste-guarda (J16, J17): criar/editar usuário, enviar documento e assinatura não têm texto fixo em português. */
const i18n = vi.hoisted(() => ({ t: (k: string) => `T:${k}`, i18n: { language: 'en' } }));
const svc = vi.hoisted(() => ({ getTokenCost: vi.fn(), uploadDocument: vi.fn(), getUserById: vi.fn() }));
const actor = vi.hoisted(() => ({ user: { id: 'a1', role: 'ADMIN' }, isLoading: false, isAuthenticated: true }));

vi.mock('next-i18next', () => ({
  useTranslation: () => i18n,
  withTranslation: () => (C: React.ComponentType<Record<string, unknown>>) =>
    function ComTraducao(p: Record<string, unknown>) {
      return <C {...p} {...i18n} />;
    },
}));
vi.mock('next-i18next/serverSideTranslations', () => ({ serverSideTranslations: vi.fn() }));
vi.mock('next/router', () => ({ useRouter: () => ({ push: vi.fn(), query: { id: 'u1' }, isReady: true, locale: 'en' }) }));
vi.mock('cookies-next', () => ({ getCookie: () => undefined }));
vi.mock('../lib/hoc/withAuth', () => ({ default: (C: unknown) => C }));
vi.mock('../lib/context/AuthContext', () => ({ useAuth: () => actor }));
vi.mock('next/link', () => ({ default: ({ children }: { children: React.ReactNode }) => <a>{children}</a> }));
vi.mock('../lib/services/user.service', () => ({ UserService: { getUserById: svc.getUserById } }));
vi.mock('../lib/services/document.service', () => ({ DocumentService: svc }));

import CreateUserPage from '../pages/users/create';
import EditUserPage from '../pages/users/edit/[id]';
import DocumentCreatePage from '../pages/documents/create';
import SubscriptionPage from '../pages/users/subscription';

afterEach(() => cleanup());

/** Texto visível e placeholders, sem as chaves de tradução. */
function textoFixo(el: HTMLElement): string {
  const placeholders = Array.from(el.querySelectorAll('input')).map((i) => i.placeholder);
  return [el.textContent ?? '', ...placeholders].join(' ').replace(/T:[\w.]+/g, '');
}
const PORTUGUES = /[À-ÿ]|Voltar|Cancelar|Salvando|Senha|Dados|Detalhes|Escolher|Formatos|Custo|Estimativa|calcular/;

describe('telas sem texto fixo em português', () => {
  it('criar usuário', () => {
    const { container } = render(React.createElement(CreateUserPage as unknown as React.ComponentType));
    expect(textoFixo(container)).not.toMatch(PORTUGUES);
  });

  it('editar usuário', async () => {
    svc.getUserById.mockResolvedValue({ id: 'u1', name: 'N', email: 'n@x.io', username: 'n', role: 'USER' });
    const { container } = render(React.createElement(EditUserPage as unknown as React.ComponentType));
    await waitFor(() => expect(screen.getByText('T:userEditTitle')).toBeTruthy());
    expect(textoFixo(container)).not.toMatch(PORTUGUES);
  });

  it('enviar documento, com arquivo escolhido e estimativa', async () => {
    svc.getTokenCost.mockResolvedValue({ tokens: 10 });
    const { container } = render(React.createElement(DocumentCreatePage as unknown as React.ComponentType));
    fireEvent.change(container.querySelector('input[type="file"]') as HTMLInputElement, {
      target: { files: [new File(['a'], 'a.pdf')] },
    });
    await waitFor(() => expect(screen.getByText('T:documentTokenTotal')).toBeTruthy());
    expect(textoFixo(container)).not.toMatch(PORTUGUES);
  });

  it('assinatura, com a confirmação aberta', () => {
    const { container } = render(React.createElement(SubscriptionPage as unknown as React.ComponentType));
    fireEvent.click(screen.getAllByText('T:subscriptionSubscribe')[0]);
    expect(screen.getByText('T:subscriptionConfirmTitle')).toBeTruthy();
    expect(textoFixo(container)).not.toMatch(PORTUGUES);
    expect(textoFixo(container)).not.toMatch(/plano|Plano|mês|Suporte|Gratuito|Confirmar|Pagamento|fidelidade/);
    // preços não mudam
    for (const preco of ['50', '200', '1000']) expect(screen.getAllByText(preco, { exact: false }).length).toBeGreaterThan(0);
  });

  it('as chaves novas existem em pt e en', () => {
    const chaves = Object.keys(pt).filter((k) => /^(userForm|userCreate[A-Z]|userEditSubtitle|document[A-Z]|subscription[A-Z])/.test(k));
    expect(chaves.length).toBeGreaterThan(20);
    expect(chaves.filter((k) => !(k in en))).toEqual([]);
  });

  it('toda chave usada no envio de documento existe em pt e en', () => {
    const fonte = readFileSync(join(__dirname, '../pages/documents/create.tsx'), 'utf8');
    const chaves = Array.from(fonte.matchAll(/\bt\(\s*'([\w.]+)'/g), (m) => m[1]);
    expect(chaves).toContain('submitDocument');
    expect(chaves.filter((k) => !(k in pt) || !(k in en))).toEqual([]);
  });
});
