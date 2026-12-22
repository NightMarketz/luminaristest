// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { PeopleWizardModal } from '../PeopleWizardModal';
import type { ITableSchema } from '../../../../components/shared/dynamic-tables.client';

vi.mock('next-i18next', () => ({
    useTranslation: () => ({ t: (_key: string, fallback?: string) => fallback ?? _key }),
}));

const schema = { fields: [{ name: 'name', label: 'Nome', type: 'string' }] } as unknown as ITableSchema;

function open(onSubmit: () => Promise<void>, onSuccess = vi.fn()) {
    render(<PeopleWizardModal isOpen onClose={vi.fn()} onSuccess={onSuccess} onSubmit={onSubmit} tableId="t1" schema={schema} />);
    return onSuccess;
}

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('PeopleWizardModal: falha ao salvar', () => {
    it('mostra a mensagem do erro dentro do formulário quando não há erro por campo', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const onSuccess = open(vi.fn().mockRejectedValue(new Error('Recusado pelo servidor')));

        fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

        expect((await screen.findByRole('alert')).textContent).toBe('Recusado pelo servidor');
        expect(screen.getByRole('dialog').contains(screen.getByRole('alert'))).toBe(true);
        expect(onSuccess).not.toHaveBeenCalled();
    });

    it('limpa a mensagem na tentativa seguinte que dá certo', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const onSubmit = vi.fn().mockRejectedValueOnce(new Error('Recusado pelo servidor')).mockResolvedValue(undefined);
        const onSuccess = open(onSubmit);

        fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
        await screen.findByRole('alert');
        fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

        await vi.waitFor(() => expect(onSuccess).toHaveBeenCalled());
        expect(screen.queryByRole('alert')).toBeNull();
    });
});
