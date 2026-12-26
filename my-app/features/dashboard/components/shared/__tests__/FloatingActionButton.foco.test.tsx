import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';

(globalThis as unknown as { React: typeof React }).React = React;
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import FloatingActionButton from '../FloatingActionButton';
import type { ITableSchema } from '../dynamic-tables.client';
import type { RecordFormRules } from '../../forms/recordFormRules';

/** L-20261224-143652-bb05: o botão Salvar desabilita no envio e o navegador solta o foco no body. */
vi.mock('@/lib/notifications/notify', () => ({ notify: vi.fn() }));
vi.mock('cookies-next', () => ({ getCookie: () => undefined }));
vi.mock('next-i18next', () => ({
  useTranslation: () => ({ t: (key: string, def?: unknown) => (typeof def === 'string' ? def : key), i18n: { exists: () => false } }),
}));
afterEach(cleanup);

const schema = { fields: [{ name: 'name', label: 'Name', type: 'string' }] } as unknown as ITableSchema;

async function recusar(corpo: object, rules?: RecordFormRules) {
  let responder: (r: Response) => void = () => {};
  globalThis.fetch = vi.fn().mockReturnValue(new Promise<Response>((r) => { responder = r; }));
  render(<FloatingActionButton tableId="t1" tableSchema={schema} rules={rules}>Novo</FloatingActionButton>);
  fireEvent.click(screen.getByRole('button', { name: 'Novo' }));
  fireEvent.change(await screen.findByRole('textbox'), { target: { value: 'Esmalte' } });
  const salvar = screen.getByRole('button', { name: 'Save Changes' });
  salvar.focus();
  await act(async () => { fireEvent.click(salvar); });
  // o jsdom não tira o foco de botão desabilitado; o navegador tira
  const fora = document.body.appendChild(document.createElement('input'));
  fora.focus();
  fora.remove();
  expect(document.activeElement).toBe(document.body);
  await act(async () => {
    responder({ ok: false, status: 400, text: async () => JSON.stringify(corpo), json: async () => corpo } as unknown as Response);
  });
}

describe('FloatingActionButton — foco depois de recusa', () => {
  it('recusa num campo: o foco vai para o campo marcado', async () => {
    // o caminho do código de barras repetido: a regra da tabela traduz a recusa em erro de campo
    await recusar({ success: false, message: 'Dados inválidos' }, { explainRefusal: async () => ({ name: 'Já existe' }) });
    const campo = screen.getByRole('textbox');
    expect(campo).toHaveAttribute('aria-invalid', 'true');
    expect(document.activeElement).toBe(campo);
  });

  it('recusa geral: o foco vai para a mensagem de erro', async () => {
    await recusar({ success: false, message: 'Limite do plano atingido' });
    expect(document.activeElement).toHaveTextContent('Limite do plano atingido');
    expect(document.activeElement).toHaveAttribute('role', 'alert');
  });
});
