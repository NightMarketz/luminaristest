import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';

(globalThis as unknown as { React: typeof React }).React = React;
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import EditRecordButton from '../EditRecordButton';
import type { ITableSchema } from '../dynamic-tables.client';

/** A linha continua montada depois de gravar (a lista não vira "carregando"): a janela reaberta começa sem alterações. */
vi.mock('@/lib/notifications/notify', () => ({ notify: vi.fn() }));
vi.mock('cookies-next', () => ({ getCookie: () => undefined }));
vi.mock('next-i18next', () => ({
  useTranslation: () => ({ t: (key: string, def?: unknown) => (typeof def === 'string' ? def : key), i18n: { exists: () => false } }),
}));
afterEach(cleanup);

describe('EditRecordButton — reabrir depois de gravar', () => {
  it('Esc fecha sem perguntar por alterações que não existem', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, text: async () => JSON.stringify({ success: true, data: {} }) } as unknown as Response);
    const schema = { fields: [{ name: 'name', label: 'Name', type: 'string' }] } as unknown as ITableSchema;
    render(<EditRecordButton tableId="t1" tableSchema={schema} record={{ id: 'r1', data: { name: 'Esmalte' } } as never} onSuccess={() => {}} />);
    const open = screen.getByRole('button', { name: 'Edit record' });

    fireEvent.click(open);
    fireEvent.change(screen.getByDisplayValue('Esmalte'), { target: { value: 'Base' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    fireEvent.click(open);
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});
