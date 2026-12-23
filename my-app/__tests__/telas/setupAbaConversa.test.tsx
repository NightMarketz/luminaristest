// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import SetupDashboardPage from '../../pages/dashboard/setup';

const h = vi.hoisted(() => ({
    chat: vi.fn(async () => ({ response: 'Olá, conte sobre o seu negócio', nextStage: 'GREETING' })),
    router: { replace: vi.fn(), push: vi.fn(), query: {} },
    auth: { user: { id: 'u1' }, isLoading: false },
    t: (key: string, fallback?: unknown) => (typeof fallback === 'string' ? fallback : key),
}));

vi.mock('next-i18next', () => ({ useTranslation: () => ({ t: h.t, i18n: { language: 'pt' } }) }));
vi.mock('next/router', () => ({ useRouter: () => h.router }));
vi.mock('next/head', () => ({ default: () => null }));
vi.mock('../../lib/context/AuthContext', () => ({ useAuth: () => h.auth }));
vi.mock('../../lib/services/dynamic-table.service', () => ({
    DynamicTableService: { getTables: vi.fn(async () => ({ data: [] })) },
}));
vi.mock('@/lib/services/interview.service', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/lib/services/interview.service')>()),
    InterviewService: { chatInterview: h.chat, interviewModules: vi.fn() },
}));
// O QuickSetup (modo padrão) busca os presets ao montar. Simulada com resposta imediata: a busca real, se
// falha depois do cleanup, grava estado depois do jsdom sair e o vitest reprova ("window is not defined").
vi.mock('@/lib/services/setup.service', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/lib/services/setup.service')>()),
    SetupService: { getPresets: vi.fn(async () => []) },
}));

afterEach(() => cleanup());

// Espera a carga do QuickSetup terminar (o texto de carregamento sai), para nenhuma atualização ficar pendente.
const esperaCarga = () => waitFor(() => expect(screen.queryByText('loading')).toBeNull());

describe('configuração: trocar de aba', () => {
    it('não perde a conversa com a IA nem recomeça a entrevista', async () => {
        Element.prototype.scrollIntoView = vi.fn();
        render(<SetupDashboardPage />);
        await esperaCarga();
        fireEvent.click(await screen.findByRole('button', { name: 'aiInterviewMode' }));
        const greeting = await screen.findByText('Olá, conte sobre o seu negócio');

        fireEvent.click(screen.getByRole('button', { name: 'quickMode' }));
        expect(greeting.closest('[hidden]')).not.toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'aiInterviewMode' }));

        expect(screen.getByText('Olá, conte sobre o seu negócio')).toBe(greeting);
        expect(greeting.closest('[hidden]')).toBeNull();
        expect(h.chat).toHaveBeenCalledTimes(1);
    });

    it('não começa a entrevista antes de a aba da IA ser aberta', async () => {
        h.chat.mockClear();
        render(<SetupDashboardPage />);
        await screen.findByRole('button', { name: 'aiInterviewMode' });
        await esperaCarga();
        expect(h.chat).not.toHaveBeenCalled();
    });
});
