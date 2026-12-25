import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { PersonCard } from '../PersonCard';
import type { PersonRecord } from '../../hooks/usePeopleData';

(globalThis as unknown as { React: typeof React }).React = React;

vi.mock('next-i18next', () => ({
  useTranslation: () => ({ t: (key: string, fallback?: string) => fallback ?? key }),
}));
vi.mock('../../../../components/shared/EditRecordButton', () => ({
  default: () => <button>editar</button>,
}));

const person = {
  id: 'c1', name: 'Bruna Lima', role: 'Gerente', tableName: 'Clientes', tableInternalName: 'clients',
  isActive: true, email: 'bruna@exemplo.test', phone: '1111', data: {},
} as unknown as PersonRecord;

describe('PersonCard', () => {
  it('mostra dados e status; sem contato avisa', () => {
    const view = render(<PersonCard person={person} />);
    for (const text of ['Bruna Lima', 'Gerente', 'Clientes', 'Ativo', 'bruna@exemplo.test', '1111']) {
      expect(screen.getByText(text)).toBeInTheDocument();
    }
    view.rerender(<PersonCard person={{ ...person, isActive: false, email: null, phone: null }} />);
    expect(screen.getByText('Inativo')).toBeInTheDocument();
    expect(screen.getByText('Sem contato cadastrado')).toBeInTheDocument();
  });

  it('abre por clique, Enter e espaço; inativar e editar não abrem o registro', () => {
    const onSelect = vi.fn();
    const onDeleteClick = vi.fn();
    render(<PersonCard person={person} onSelect={onSelect} onDeleteClick={onDeleteClick} tableId="t" tableSchema={{ fields: [] } as never} />);
    const card = screen.getByRole('button', { name: 'Bruna Lima' });
    fireEvent.click(card);
    fireEvent.keyDown(card, { key: 'Enter' });
    fireEvent.keyDown(card, { key: ' ' });
    expect(onSelect).toHaveBeenCalledTimes(3);
    fireEvent.click(screen.getByTitle('Inativar'));
    fireEvent.click(screen.getByRole('button', { name: 'editar' }));
    expect(onDeleteClick).toHaveBeenCalledWith(person);
    expect(onSelect).toHaveBeenCalledTimes(3);
  });

  it('imagem quebrada dá lugar às iniciais', () => {
    render(<PersonCard person={{ ...person, avatarUrl: 'x.png' }} />);
    const img = screen.getByRole('img');
    const initials = img.nextElementSibling as HTMLElement;
    expect(initials.style.display).toBe('none');
    fireEvent.error(img);
    expect(img.style.display).toBe('none');
    expect(initials.style.display).toBe('flex');
  });

  it('Enter e espaço num botão interno não abrem o registro nem cancelam o botão', () => {
    const onSelect = vi.fn();
    render(<PersonCard person={person} onSelect={onSelect} onDeleteClick={vi.fn()} tableId="t" tableSchema={{ fields: [] } as never} />);
    for (const botao of [screen.getByTitle('Inativar'), screen.getByText('editar')]) {
      expect(fireEvent.keyDown(botao, { key: 'Enter' })).toBe(true);
      expect(fireEvent.keyDown(botao, { key: ' ' })).toBe(true);
    }
    expect(onSelect).not.toHaveBeenCalled();
  });
});
