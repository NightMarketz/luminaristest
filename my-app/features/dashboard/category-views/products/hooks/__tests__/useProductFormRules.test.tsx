import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

(globalThis as unknown as { React: typeof React }).React = React;
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react';
import { useProductFormRules } from '../useProductFormRules';
import EditRecordButton from '../../../../components/shared/EditRecordButton';
import { FloatingActionButton } from '../../../../components/shared/FloatingActionButton';
import type { ITableSchema, IDynamicTableData } from '../../../../components/shared/dynamic-tables.client';

const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn() }));
// Os serviços são os reais e só a rede é falsa: rota e corpo fazem parte do contrato.
vi.mock('@/lib/api/api-client', () => ({ apiClient: mocks }));
vi.mock('@/lib/notifications/notify', () => ({ notify: vi.fn() }));
vi.mock('next-i18next', () => {
  const t = (key: string, opts?: string | ({ defaultValue?: string } & Record<string, unknown>)) => {
    if (typeof opts === 'string') return opts;
    return (opts?.defaultValue ?? key).replace(/{{(\w+)}}/g, (_m, name: string) => String(opts?.[name]));
  };
  return { useTranslation: () => ({ t, i18n: { exists: () => false } }) };
});

const EAN = '7891000315507';
const schema = {
  fields: [
    { name: 'name', label: 'Nome', type: 'string', required: true },
    { name: 'sku', label: 'Código interno', type: 'string' },
    { name: 'barcode', label: 'Código de barras', type: 'string' },
    { name: 'unitOfMeasure', label: 'Unidade de medida', type: 'string', defaultValue: 'UN' },
  ],
} as unknown as ITableSchema;
const stock = (n: number) => ({ p1: { u1: { id: 'i1', data: { stock: n } } } }) as never;
const product = (data: Record<string, unknown>) => ({ id: 'p1', data: { name: 'Shampoo', ...data } }) as unknown as IDynamicTableData;
const refused = (extra: object = {}) => Object.assign(new Error('The value already exists and must be unique.'), { status: 400, ...extra });
const found = (id: string, name: string, match: 'barcode' | 'sku') => ({ data: { match, product: { id, name }, productUnit: null } });

function Create() {
  return <FloatingActionButton tableId="t-p" tableSchema={schema} rules={useProductFormRules(stock(0))}>Novo</FloatingActionButton>;
}
function Edit({ record, saldo }: { record: IDynamicTableData; saldo: number }) {
  return <EditRecordButton tableId="t-p" tableSchema={schema} record={record} onSuccess={() => {}} rules={useProductFormRules(stock(saldo))} />;
}
const field = (name: string) => document.getElementById(name) as HTMLInputElement;
const type = (name: string, value: string) => fireEvent.change(field(name), { target: { value } });
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));
async function openCreate() {
  render(<Create />);
  fireEvent.click(screen.getByRole('button', { name: /Novo/ }));
  await screen.findByRole('button', { name: 'Save Changes' });
}
async function openEdit(record: IDynamicTableData, saldo: number) {
  render(<Edit record={record} saldo={saldo} />);
  fireEvent.click(screen.getByRole('button', { name: 'Edit record' }));
  await screen.findByRole('button', { name: 'Save Changes' });
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.post.mockResolvedValue({});
  mocks.put.mockResolvedValue({});
});
afterEach(() => cleanup());

describe('formulário de produto (CP-13 a CP-16)', () => {
  it('dígito errado aparece no campo e nada é enviado', async () => {
    await openCreate();
    type('name', 'Shampoo');
    type('barcode', '7891000315508');
    save();
    expect(await screen.findByText(/Código de barras inválido/)).toBeInTheDocument();
    expect(mocks.post).not.toHaveBeenCalled();

    type('barcode', EAN);
    save();
    await waitFor(() => expect(mocks.post).toHaveBeenCalledWith(
      '/dynamic-tables/t-p/data', { data: { name: 'Shampoo', barcode: EAN, unitOfMeasure: 'UN' } }, { silent: true },
    ));
  });

  it('código de outro uso que já estava gravado não trava a edição dos outros campos', async () => {
    await openEdit(product({ barcode: 'ETIQUETA-9' }), 0);
    type('name', 'Shampoo novo');
    save();
    await waitFor(() => expect(mocks.put).toHaveBeenCalledTimes(1));
  });

  it('código repetido mostra o nome do produto que já o usa, ao criar e ao editar', async () => {
    mocks.post.mockRejectedValue(refused());
    mocks.get.mockResolvedValue(found('p9', 'Creme X', 'barcode'));
    await openCreate();
    type('name', 'Shampoo');
    type('barcode', EAN);
    save();
    expect(await screen.findByText('Este código já é do produto "Creme X".')).toBeInTheDocument();
    expect(mocks.get).toHaveBeenCalledWith(`/product-catalog/lookup?code=${EAN}`, { silent: true });
    cleanup();

    mocks.put.mockRejectedValue(refused());
    mocks.get.mockResolvedValue(found('p9', 'Creme X', 'sku'));
    await openEdit(product({}), 0);
    type('sku', 'CR-01');
    save();
    expect(await screen.findByText('Este código já é do produto "Creme X".')).toBeInTheDocument();
  });

  it('recusa por outro motivo mostra a mensagem do servidor, mesmo com o código já gravado neste produto', async () => {
    mocks.put.mockRejectedValue(refused({ message: 'Outra recusa.' }));
    mocks.get.mockResolvedValue(found('p1', 'Shampoo', 'barcode'));
    await openEdit(product({ barcode: EAN }), 0);
    save();
    expect((await screen.findAllByText('Outra recusa.')).length).toBeGreaterThan(0);
    expect(screen.queryByText(/já é do produto/)).toBeNull();
  });

  it('a unidade sugere a lista, aceita outro texto e recusa mais de 6 caracteres', async () => {
    await openCreate();
    const options = within(field('unitOfMeasure')).getAllByRole('option').map(o => (o as HTMLOptionElement).value).filter(Boolean);
    expect(options).toEqual(['UN', 'CX', 'KG', 'L', 'ML', 'PCT', 'PAR', 'KIT']);

    type('name', 'Shampoo');
    fireEvent.click(screen.getByRole('button', { name: 'Simple' }));
    type('unitOfMeasure', 'CAIXOTE');
    save();
    expect(await screen.findByText('Use até 6 caracteres na unidade.')).toBeInTheDocument();
    type('unitOfMeasure', 'FARDO');
    save();
    await waitFor(() => expect(mocks.post.mock.calls[0]?.[1]).toEqual({ data: { name: 'Shampoo', unitOfMeasure: 'FARDO' } }));
  });

  it('trocar a unidade com saldo pergunta antes; cancelar não grava e confirmar grava', async () => {
    await openEdit(product({ unitOfMeasure: 'UN' }), 10);
    type('unitOfMeasure', 'CX');
    save();
    expect(await screen.findByText('O saldo continua 10; agora são 10 CX. Nada é convertido.')).toBeInTheDocument();
    expect(mocks.put).not.toHaveBeenCalled();

    // Esc é da pergunta: o formulário, já alterado, segue aberto e sem o aviso de alterações não salvas.
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByText(/O saldo continua 10/)).toBeNull());
    expect(screen.queryByText(/unsaved changes/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Save Changes' })).toBeInTheDocument();
    expect(mocks.put).not.toHaveBeenCalled();

    save();
    const confirmar = await screen.findByRole('button', { name: 'Trocar unidade' });
    fireEvent.mouseDown(confirmar);
    expect(screen.queryByText(/unsaved changes/)).toBeNull();
    fireEvent.click(confirmar);
    await waitFor(() => expect(mocks.put).toHaveBeenCalledWith(
      '/dynamic-tables/t-p/data/p1', { data: { name: 'Shampoo', unitOfMeasure: 'CX' } }, { silent: true },
    ));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Save Changes' })).toBeNull());
  });

  it('sem saldo, ou sem trocar a unidade, grava direto', async () => {
    await openEdit(product({}), 0);
    type('unitOfMeasure', 'CX');
    save();
    await waitFor(() => expect(mocks.put).toHaveBeenCalledTimes(1));
    cleanup();

    await openEdit(product({}), 10); // sem o campo vale UN, a mesma unidade
    type('unitOfMeasure', 'UN');
    save();
    await waitFor(() => expect(mocks.put).toHaveBeenCalledTimes(2));
  });
});
