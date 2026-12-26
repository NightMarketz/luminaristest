import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';

(globalThis as unknown as { React: typeof React }).React = React;
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import EditRecordButton from '../EditRecordButton';
import type { ITableSchema } from '../dynamic-tables.client';
import type { RecordFormRules } from '../../forms/recordFormRules';

/** L-20261224-143652-bb05, lado da edição: o Salvar não desabilita, então a recusa não solta o foco. */
vi.mock('@/lib/notifications/notify', () => ({ notify: vi.fn() }));
vi.mock('cookies-next', () => ({ getCookie: () => undefined }));
vi.mock('next-i18next', () => ({
  useTranslation: () => ({ t: (key: string, def?: unknown) => (typeof def === 'string' ? def : key), i18n: { exists: () => false } }),
}));
afterEach(cleanup);

const schema = { fields: [{ name: 'name', label: 'Name', type: 'string' }] } as unknown as ITableSchema;
const pergunta = { confirmUpdate: () => ({ title: 'Confirmar', message: 'Gravar mesmo?' }) } as unknown as RecordFormRules;

describe.each([['direto', undefined], ['com confirmação', pergunta]] as const)('EditRecordButton — recusa %s', (_nome, rules) => {
  it('mantém o foco no Salvar, que continua habilitado', async () => {
    const corpo = { success: false, message: 'Limite do plano atingido' };
    globalThis.fetch = vi.fn().mockResolvedValue({ ok: false, status: 400, text: async () => JSON.stringify(corpo), json: async () => corpo } as unknown as Response);
    render(<EditRecordButton tableId="t1" tableSchema={schema} record={{ id: 'r1', data: { name: 'Esmalte' } } as never} onSuccess={() => {}} rules={rules} />);
    fireEvent.click(screen.getByRole('button', { name: 'Edit record' }));
    const salvar = screen.getByRole('button', { name: 'Save Changes' });
    salvar.focus();
    await act(async () => { fireEvent.click(salvar); });
    if (rules) {
      const confirmar = screen.getAllByRole('dialog').at(-1)!.querySelectorAll('button');
      await act(async () => { fireEvent.click(confirmar[confirmar.length - 1]); });
    }
    expect(screen.getAllByText('Limite do plano atingido').length).toBeGreaterThan(0);
    expect(salvar).not.toBeDisabled();
    expect(document.activeElement).toBe(salvar);
  });
});
