import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { WizardTabBar } from '../WizardTabBar';

(globalThis as unknown as { React: typeof React }).React = React;

const tabs = [
  { id: 'a', label: 'Dados' },
  { id: 'x', label: 'Escondida', hidden: true },
  { id: 'b', label: 'Endereço', badge: 0 },
  { id: 'c', label: 'Fim', disabled: true },
];
const button = (label: string) => screen.getByRole('button', { name: new RegExp(label) });

describe('WizardTabBar', () => {
  it('não mostra a aba escondida, marca a atual e numera só as visíveis', () => {
    render(<WizardTabBar tabs={tabs} activeTab="b" onTabChange={() => {}} />);
    expect(screen.queryByText('Escondida')).toBeNull();
    expect(button('Endereço')).toHaveAttribute('aria-current', 'step');
    expect(button('Dados')).not.toHaveAttribute('aria-current');
    // Passo anterior vira um sinal de feito (sem número); o selo 0 aparece.
    expect(button('Dados').textContent).toBe('Dados');
    expect(button('Dados').querySelector('svg')).not.toBeNull();
    expect(button('Endereço').textContent).toBe('2Endereço0');
    expect(button('Fim').textContent).toBe('3Fim');
  });

  it('clique troca de aba, menos na desabilitada', () => {
    const onTabChange = vi.fn();
    render(<WizardTabBar tabs={tabs} activeTab="a" onTabChange={onTabChange} />);
    fireEvent.click(button('Endereço'));
    fireEvent.click(button('Fim'));
    expect(onTabChange.mock.calls).toEqual([['b']]);
    expect(button('Fim')).toBeDisabled();
  });

  it('com ícone, o ícone entra no lugar do número', () => {
    render(<WizardTabBar tabs={[{ id: 'a', label: 'Dados', icon: <i data-testid="ico" /> }]} activeTab="a" onTabChange={() => {}} />);
    expect(screen.getByTestId('ico')).toBeInTheDocument();
    expect(button('Dados').textContent).toBe('Dados');
  });
});
