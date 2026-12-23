import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';

(globalThis as unknown as { React: typeof React }).React = React;
import { render, cleanup, fireEvent, screen, act } from '@testing-library/react';
import { KanbanCardDetailModal } from '../KanbanCardDetailModal';
import type { ITableSchema } from '@/features/dashboard/components/shared/dynamic-tables.client';
import type { Task } from '@/types/Task.types';

const updateRecord = vi.hoisted(() => vi.fn());
vi.mock('next-i18next', () => ({ useTranslation: () => ({ t: (k: string, d?: unknown) => (typeof d === 'string' ? d : k) }) }));
vi.mock('@/lib/services/dynamic-table.service', () => ({ DynamicTableService: { updateRecord } }));
vi.mock('@/features/dashboard/components/forms/RelationSelector', () => ({ default: () => null }));
vi.mock('@/lib/context/CurrencyContext', () => ({
  useCurrency: () => ({ currency: 'BRL' }),
  useFormatCurrency: () => (v: number | null | undefined) => String(v ?? 0),
}));

afterEach(() => { cleanup(); updateRecord.mockReset(); });

const schema = {
  fields: [
    { name: 'date', label: 'Prazo', type: 'date' },
    { name: 'note', label: 'Nota', type: 'string' },
  ],
} as unknown as ITableSchema;
const task = {
  id: 'k1', name: 'Tarefa', description: null, status: 'To Do', priority: null,
  date: '2026-12-30T00:00:00.000Z', note: 'antiga',
} as unknown as Task;

function abrir(campo: 'date' | 'note') {
  const onClose = vi.fn();
  const onUpdate = vi.fn();
  render(<KanbanCardDetailModal isOpen onClose={onClose} task={task} tableId="t" tableSchema={schema} onUpdate={onUpdate} />);
  fireEvent.click(screen.getByText(campo === 'date' ? '30/12/2026' : 'antiga'));
  const input = document.querySelector<HTMLInputElement>(`input[name="${campo}"]`)!;
  return { input, onClose, onUpdate };
}
const digitar = (input: HTMLInputElement, value: string) => fireEvent.change(input, { target: { value } });
const enter = (input: HTMLInputElement) => act(async () => { fireEvent.keyDown(input, { key: 'Enter' }); });
const sair = (input: HTMLInputElement) => act(async () => { fireEvent.blur(input); });

describe('KanbanCardDetailModal — edição de campo só salva na confirmação', () => {
  it('a data abre com o valor atual e com o foco no campo', () => {
    const { input } = abrir('date');
    expect(input.value).toBe('2026-12-30');
    expect(document.activeElement).toBe(input);
  });

  it('digitar datas intermediárias não salva; Enter e sair do campo salvam uma vez só', async () => {
    updateRecord.mockResolvedValue({});
    const { input, onUpdate } = abrir('date');
    digitar(input, '0002-12-31');
    digitar(input, '2026-12-31');
    expect(updateRecord).not.toHaveBeenCalled();
    await act(async () => { fireEvent.keyDown(input, { key: 'Enter' }); fireEvent.blur(input); });
    expect(updateRecord).toHaveBeenCalledTimes(1);
    expect(updateRecord.mock.calls[0][2].data.date).toBe('2026-12-31');
    expect(onUpdate).toHaveBeenCalledTimes(1);
    expect(document.querySelector('input[name="date"]')).toBeNull();
  });

  it('sair sem mudar nada não salva', async () => {
    const { input } = abrir('date');
    await sair(input);
    expect(updateRecord).not.toHaveBeenCalled();
    expect(screen.getByText('30/12/2026')).toBeTruthy();
  });

  it('Esc cancela sem salvar e sem fechar o detalhe', () => {
    const { input, onClose } = abrir('date');
    digitar(input, '2026-12-31');
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(updateRecord).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByText('30/12/2026')).toBeTruthy();
  });

  it('o botão fechar do campo cancela, mesmo recebendo o foco antes do clique', async () => {
    const { input, onClose } = abrir('date');
    digitar(input, '2026-12-31');
    const fechar = input.closest('[data-campo-rascunho]')!.querySelector<HTMLButtonElement>('button[aria-label="Fechar"]')!;
    await act(async () => { fechar.focus(); });
    fireEvent.click(fechar);
    expect(updateRecord).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByText('30/12/2026')).toBeTruthy();
  });

  it('limpar a data envia null', async () => {
    updateRecord.mockResolvedValue({});
    const { input } = abrir('date');
    digitar(input, '');
    await enter(input);
    expect(updateRecord.mock.calls[0][2].data.date).toBeNull();
  });

  it('recusa do servidor mantém o editor aberto com o que foi digitado', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    updateRecord.mockRejectedValue(new Error('400'));
    const { input } = abrir('date');
    digitar(input, '2026-12-31');
    await enter(input);
    expect(document.querySelector<HTMLInputElement>('input[name="date"]')?.value).toBe('2026-12-31');
  });

  it('campo de texto não salva na primeira tecla; salva ao sair do campo', async () => {
    updateRecord.mockResolvedValue({});
    const { input } = abrir('note');
    expect(input.value).toBe('antiga');
    digitar(input, 'n');
    digitar(input, 'nova');
    expect(updateRecord).not.toHaveBeenCalled();
    await sair(input);
    expect(updateRecord).toHaveBeenCalledTimes(1);
    expect(updateRecord.mock.calls[0][2].data.note).toBe('nova');
  });
});

describe('KanbanCardDetailModal — número e data com hora (America/Sao_Paulo)', () => {
  const campos = {
    fields: [
      { name: 'qty', label: 'Quantidade', type: 'number' },
      { name: 'reminderAt', label: 'Lembrete', type: 'datetime' },
    ],
  } as unknown as ITableSchema;
  const tarefa = { ...task, qty: 3, reminderAt: '2026-12-30T15:30:45.000Z' } as unknown as Task;
  const visivel = { qty: '3', reminderAt: '30/12/2026, 12:30' };

  function abrirCampo(campo: 'qty' | 'reminderAt') {
    render(<KanbanCardDetailModal isOpen onClose={() => {}} task={tarefa} tableId="t" tableSchema={campos} onUpdate={() => {}} />);
    fireEvent.click(screen.getByText(visivel[campo]));
    return document.querySelector<HTMLInputElement>(`input[name="${campo}"]`)!;
  }
  const gravado = () => updateRecord.mock.calls.map((c) => c[2].data);

  it('número não salva na primeira tecla e vai como número', async () => {
    updateRecord.mockResolvedValue({});
    const input = abrirCampo('qty');
    expect(input.type).toBe('number');
    expect(input.value).toBe('3');
    digitar(input, '1');
    digitar(input, '12');
    expect(updateRecord).not.toHaveBeenCalled();
    await enter(input);
    expect(gravado().map((d) => d.qty)).toEqual([12]);
  });

  it('número vazio vira null, nunca 0', async () => {
    updateRecord.mockResolvedValue({});
    const input = abrirCampo('qty');
    digitar(input, '');
    await enter(input);
    expect(gravado()[0].qty).toBeNull();
  });

  it('número que o navegador não entende não salva e mantém o editor', async () => {
    const input = abrirCampo('qty');
    digitar(input, '');
    Object.defineProperty(input, 'validity', { value: { badInput: true } });
    await enter(input);
    expect(updateRecord).not.toHaveBeenCalled();
    expect(document.querySelector('input[name="qty"]')).not.toBeNull();
  });

  it('Esc no número cancela', () => {
    const input = abrirCampo('qty');
    digitar(input, '9');
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(updateRecord).not.toHaveBeenCalled();
    expect(screen.getByText('3')).toBeTruthy();
  });

  it('data com hora abre com dia e hora locais, e sair sem mudar não salva', async () => {
    const input = abrirCampo('reminderAt');
    expect(input.type).toBe('datetime-local');
    expect(input.value).toBe('2026-12-30T12:30');
    await sair(input);
    expect(updateRecord).not.toHaveBeenCalled();
    expect(screen.getByText('30/12/2026, 12:30')).toBeTruthy();
  });

  it('data com hora alterada salva uma vez, em ISO com Z', async () => {
    updateRecord.mockResolvedValue({});
    const input = abrirCampo('reminderAt');
    digitar(input, '2026-12-31T08:00');
    expect(updateRecord).not.toHaveBeenCalled();
    await enter(input);
    expect(gravado().map((d) => d.reminderAt)).toEqual(['2026-12-31T11:00:00.000Z']);
  });

  it('data com hora vazia vira null', async () => {
    updateRecord.mockResolvedValue({});
    const input = abrirCampo('reminderAt');
    digitar(input, '');
    await enter(input);
    expect(gravado()[0].reminderAt).toBeNull();
  });
});

describe('KanbanCardDetailModal — limpar data e data incompleta', () => {
  const lembrete = '30/12/2026, 12:30';
  const tarefa = { ...task, reminderAt: '2026-12-30T15:30:00.000Z' } as unknown as Task;

  function abrirCampo(campo: 'date' | 'reminderAt', required = false) {
    const campos = {
      fields: [
        { name: 'date', label: 'Prazo', type: 'date', required },
        { name: 'reminderAt', label: 'Lembrete', type: 'datetime', required },
      ],
    } as unknown as ITableSchema;
    const onClose = vi.fn();
    render(<KanbanCardDetailModal isOpen onClose={onClose} task={tarefa} tableId="t" tableSchema={campos} onUpdate={() => {}} />);
    fireEvent.click(screen.getByText(campo === 'date' ? '30/12/2026' : lembrete));
    return document.querySelector<HTMLInputElement>(`input[name="${campo}"]`)!;
  }
  const limpar = () => screen.queryByRole('button', { name: 'Limpar' });
  // O navegador real, com um segmento apagado, entrega value '' e badInput true.
  const apagarSegmento = (input: HTMLInputElement) => {
    digitar(input, '');
    Object.defineProperty(input, 'validity', { configurable: true, value: { badInput: true } });
  };

  it.each(['date', 'reminderAt'] as const)('Limpar (%s opcional) faz um único PUT com null', async (campo) => {
    updateRecord.mockResolvedValue({});
    abrirCampo(campo);
    const botao = limpar()!;
    await act(async () => { botao.focus(); });
    await act(async () => { fireEvent.click(botao); });
    expect(updateRecord).toHaveBeenCalledTimes(1);
    expect(updateRecord.mock.calls[0][2].data[campo]).toBeNull();
    expect(document.querySelector(`input[name="${campo}"]`)).toBeNull();
  });

  it.each(['date', 'reminderAt'] as const)('campo obrigatório (%s) não mostra Limpar', (campo) => {
    abrirCampo(campo, true);
    expect(limpar()).toBeNull();
  });

  it.each(['date', 'reminderAt'] as const)('data incompleta (%s) não salva, avisa e mantém o editor', async (campo) => {
    const input = abrirCampo(campo);
    apagarSegmento(input);
    await enter(input);
    expect(screen.getByRole('alert').textContent).toBe('Data incompleta');
    await sair(input);
    expect(updateRecord).not.toHaveBeenCalled();
    expect(document.querySelector(`input[name="${campo}"]`)).not.toBeNull();
  });
});
