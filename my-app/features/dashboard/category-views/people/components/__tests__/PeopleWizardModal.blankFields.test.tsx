// @vitest-environment jsdom
/** IP-21, critério 22: campo opcional em branco não vai no envio (a API recusa `email: ""`). */
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { PeopleWizardModal } from '../PeopleWizardModal';
import type { ITableSchema } from '../../../../components/shared/dynamic-tables.client';

vi.mock('next-i18next', () => ({
    useTranslation: () => ({ t: (_key: string, fallback?: string) => fallback ?? _key }),
}));

const schema = {
    fields: [
        { name: 'name', label: 'Nome', type: 'string', required: true },
        { name: 'email', label: 'Email', type: 'string', format: 'email', required: false },
        { name: 'phone', label: 'Telefone', type: 'string', required: false },
    ],
} as unknown as ITableSchema;

afterEach(cleanup);

describe('PeopleWizardModal: campo em branco', () => {
    it('e-mail digitado e apagado não vai no envio, e o cliente é criado', async () => {
        const onSubmit = vi.fn().mockResolvedValue(undefined);
        const onSuccess = vi.fn();
        const { container } = render(
            <PeopleWizardModal isOpen onClose={vi.fn()} onSuccess={onSuccess} onSubmit={onSubmit} tableId="t1" schema={schema} />,
        );
        const input = (name: string) => container.querySelector(`input[name="${name}"]`) as HTMLInputElement;
        fireEvent.change(input('name'), { target: { value: 'Maria' } });
        fireEvent.change(input('email'), { target: { value: 'maria@t.co' } });
        fireEvent.change(input('email'), { target: { value: '' } });

        fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

        await vi.waitFor(() => expect(onSuccess).toHaveBeenCalled());
        expect(onSubmit).toHaveBeenCalledWith({ name: 'Maria' });
        expect(onSubmit.mock.calls[0][0]).not.toHaveProperty('email');
    });
});
