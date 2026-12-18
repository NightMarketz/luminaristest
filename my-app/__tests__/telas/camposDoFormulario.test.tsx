import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';

// Fatia 6 do #1627: setState em efeito virou ajuste no render. Fixa o comportamento dos campos do formulário.
(globalThis as unknown as { React: typeof React }).React = React;
vi.mock('next-i18next', () => ({ useTranslation: () => ({ t: (_k: string, d?: string) => d ?? _k }) }));
const cur = vi.hoisted(() => ({ currency: 'BRL' }));
vi.mock('@/lib/context/CurrencyContext', () => ({
  useCurrency: () => ({ currency: cur.currency }),
  SUPPORTED_CURRENCIES: [
    { code: 'BRL', locale: 'pt-BR', symbol: 'R$' },
    { code: 'USD', locale: 'en-US', symbol: '$' },
  ],
}));
const fetchCep = vi.hoisted(() => vi.fn());
vi.mock('../../lib/services/location.service', () => ({ LocationService: { fetchCepData: fetchCep } }));

import CurrencyField from '../../features/dashboard/components/forms/dynamic-form-fields/CurrencyField';
import SelectOrInputField from '../../features/dashboard/components/forms/dynamic-form-fields/SelectOrInputField';
import CepAddressField from '../../features/dashboard/components/forms/dynamic-form-fields/CepAddressField';

describe('CurrencyField', () => {
  beforeEach(() => { cur.currency = 'BRL'; });
  const base = { name: 'v', onChange: () => {}, className: '' };

  it('mostra o valor formatado e acompanha o valor externo e a moeda', () => {
    const { rerender } = render(<CurrencyField {...base} value={1234.5} />);
    const input = screen.getByRole('textbox') as HTMLInputElement;
    expect(input.value).toBe('1.234,50');
    rerender(<CurrencyField {...base} value={10} />);
    expect(input.value).toBe('10,00');
    cur.currency = 'USD';
    rerender(<CurrencyField {...base} value={10} />);
    expect(input.value).toBe('10.00');
    rerender(<CurrencyField {...base} value={null} />);
    expect(input.value).toBe('');
  });
});

describe('SelectOrInputField', () => {
  const opts = ['a', 'b'];
  it('valor fora das opções começa no modo simples; valor que passa a ficar fora também vira simples', () => {
    const { rerender } = render(<SelectOrInputField name="x" value="a" onChange={() => {}} className="" options={opts} />);
    expect(screen.getAllByRole('combobox').length).toBe(1);
    rerender(<SelectOrInputField name="x" value="zzz" onChange={() => {}} className="" options={opts} />);
    expect(screen.queryAllByRole('combobox')).toHaveLength(0);
    expect(screen.getAllByRole('textbox').length).toBeGreaterThan(0);
  });

  it('com valor fora das opções, o usuário ainda volta ao modo lista (não é forçado de volta no render)', () => {
    render(<SelectOrInputField name="x" value="zzz" onChange={() => {}} className="" options={opts} />);
    fireEvent.click(screen.getByText('select', { exact: false }));
    expect(screen.getAllByRole('combobox').length).toBe(1);
  });
});

describe('CepAddressField', () => {
  beforeEach(() => fetchCep.mockReset());
  it('erro da consulta some quando o CEP deixa de estar completo', async () => {
    fetchCep.mockResolvedValue({ erro: true });
    const { rerender } = render(<CepAddressField name="cep" value="01310100" onChange={() => {}} />);
    await screen.findByText('ZIP code not found');
    rerender(<CepAddressField name="cep" value="0131010" onChange={() => {}} />);
    expect(screen.queryByText('ZIP code not found')).toBeNull();
  });
  it('CEP completo consulta uma vez e aplica o patch', async () => {
    fetchCep.mockResolvedValue({ cep: '01310-100', logradouro: 'Av Paulista', localidade: 'São Paulo', uf: 'SP' });
    const applyPatch = vi.fn();
    render(<CepAddressField name="cep" value="01310100" onChange={() => {}} applyPatch={applyPatch} />);
    await waitFor(() => expect(applyPatch).toHaveBeenCalledTimes(1));
    expect(applyPatch.mock.calls[0][0]).toMatchObject({ street: 'Av Paulista', city: 'São Paulo', uf: 'SP' });
    await act(async () => {});
    expect(fetchCep).toHaveBeenCalledTimes(1);
  });
});
