import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';

(globalThis as unknown as { React: typeof React }).React = React;
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import DynamicForm from '../DynamicForm';
import type { ITableSchema } from '../../shared/dynamic-tables.client';

/**
 * L-20261222-150616-c693 — na edição, o campo apagado não ia no envio; o servidor junta o envio ao registro
 * gravado e o valor antigo continuava. Campo que tinha valor e ficou vazio vai como `null`.
 */
vi.mock('@/lib/notifications/notify', () => ({ notify: vi.fn() }));
vi.mock('next-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, def?: unknown) => (typeof def === 'string' ? def : key),
    i18n: { exists: () => false },
  }),
}));
vi.mock('../RelationSelector', () => ({
  default: ({ name, onChange, multiple }: { name: string; onChange: (n: string, v: unknown) => void; multiple?: boolean }) => (
    <button type="button" onClick={() => onChange(name, multiple ? [] : '')}>clear-{name}</button>
  ),
}));

afterEach(() => cleanup());

const schema: ITableSchema = {
  fields: [
    { name: 'phone', label: 'Phone', type: 'string' },
    { name: 'qty', label: 'Qty', type: 'number' },
    { name: 'birth', label: 'Birth', type: 'date' },
    { name: 'nextAt', label: 'Next', type: 'datetime' },
    { name: 'kind', label: 'Kind', type: 'select', options: ['a', 'b'] },
    { name: 'owner', label: 'Owner', type: 'relation', relation: { targetTable: 't' } },
    { name: 'tags', label: 'Tags', type: 'relation', relation: { targetTable: 't', allowMultiple: true } },
  ],
};

const filled = {
  phone: '(11) 99999-0000', qty: 3, birth: '2026-01-02', nextAt: '2026-10-24T15:30:00.000Z',
  kind: 'a', owner: 'c1', tags: ['c2'],
};

function mount(s: ITableSchema, initialData?: Record<string, unknown>) {
  const onSubmit = vi.fn();
  const { container } = render(<DynamicForm schema={s} onSubmit={onSubmit} onClose={() => {}} initialData={initialData} />);
  return { onSubmit, container };
}

function setInput(container: HTMLElement, name: string, value: string) {
  fireEvent.change(container.querySelector(`[name="${name}"], #${name}`) as HTMLElement, { target: { value } });
}

function submit(label = 'Save Changes') {
  fireEvent.click(screen.getByRole('button', { name: label }));
}

describe('DynamicForm — edição: campo apagado vai como null', () => {
  it('texto, número, data, data e hora, seleção e relação apagados vão como null', () => {
    const { onSubmit, container } = mount(schema, filled);
    for (const name of ['phone', 'qty', 'birth', 'nextAt', 'kind']) setInput(container, name, '');
    fireEvent.click(screen.getByText('clear-owner'));
    fireEvent.click(screen.getByText('clear-tags'));
    submit();
    expect(onSubmit).toHaveBeenCalledWith({
      phone: null, qty: null, birth: null, nextAt: null, kind: null, owner: null, tags: null,
    });
  });

  it('campo que já estava vazio e não foi tocado não vai no envio', () => {
    const { onSubmit } = mount(schema, { phone: 'x', qty: null, birth: '', tags: [] });
    submit();
    expect(onSubmit).toHaveBeenCalledWith({ phone: 'x' });
  });

  it('0 e false não são vazio', () => {
    const s: ITableSchema = { fields: [{ name: 'qty', type: 'number' }, { name: 'on', type: 'boolean' }] };
    const { onSubmit } = mount(s, { qty: 0, on: false });
    submit();
    expect(onSubmit).toHaveBeenCalledWith({ qty: 0, on: false });
  });

  it('obrigatório (required, requiredIf e relação múltipla) apagado mostra o erro e não envia', () => {
    const s: ITableSchema = {
      fields: [
        { name: 'status', type: 'string' },
        { name: 'title', type: 'string', required: true },
        { name: 'paidAt', type: 'date', requiredIf: { field: 'status', op: 'eq', value: 'Paid' } },
        { name: 'tags', type: 'relation', required: true, relation: { targetTable: 't', allowMultiple: true } },
      ],
    };
    const { onSubmit, container } = mount(s, { status: 'Paid', title: 'T', paidAt: '2026-01-02', tags: ['c2'] });
    setInput(container, 'title', '');
    setInput(container, 'paidAt', '');
    fireEvent.click(screen.getByText('clear-tags'));
    submit();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getAllByText('This field is required')).toHaveLength(3);
  });

  it('somente leitura e campo que o formulário não mostra nunca vão como null', () => {
    const s: ITableSchema = {
      fields: [
        { name: 'name', type: 'string' },
        { name: 'score', type: 'number', readOnly: true },
        { name: 'detailKey', type: 'string', hidden: true },
        { name: 'updatedAt', type: 'datetime' },
      ],
    };
    // O valor some do estado sem a pessoa tocar: só o que o formulário mostra pode virar null.
    const { onSubmit, container } = mount(s, { name: 'Ana', score: 5, detailKey: 'k', updatedAt: 'x' });
    setInput(container, 'name', '');
    submit();
    expect(onSubmit).toHaveBeenCalledWith({ name: null, detailKey: 'k' });
  });

  it('criação: campo digitado e apagado continua fora do envio', () => {
    const { onSubmit, container } = mount(schema);
    setInput(container, 'phone', '11');
    setInput(container, 'phone', '');
    fireEvent.click(screen.getByText('clear-tags'));
    submit();
    expect(onSubmit).toHaveBeenCalledWith({ tags: [] });
  });
});
