import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { InventoryTable } from '../InventoryTable';
import { useInventoryLogic } from '../../hooks/useInventoryLogic';

(globalThis as unknown as { React: typeof React }).React = React;

const t = vi.hoisted(() => (_key: string, o?: string | Record<string, string>) =>
  typeof o === 'string' ? o : String(o?.defaultValue ?? _key).replace(/{{(\w+)}}/g, (_m, k: string) => o?.[k] ?? ''));
const i18n = vi.hoisted(() => ({ language: 'pt' }));
vi.mock('next-i18next', () => ({ useTranslation: () => ({ t, i18n }) }));
vi.mock('@/lib/notifications/notify', () => ({ notify: vi.fn() }));
vi.mock('@/lib/context/CurrencyContext', () => ({
  useCurrency: () => ({ currency: 'BRL' }),
  SUPPORTED_CURRENCIES: [{ code: 'BRL', symbol: 'R$', locale: 'pt-BR' }],
}));

const rec = (id: string, data: Record<string, unknown>) => ({ id, data }) as never;
const products = [rec('p1', { name: 'Tinta' })];
const units = [rec('u1', { name: 'Matriz', timeZone: 'America/Sao_Paulo' }), rec('u2', { name: 'Filial', timeZone: 'America/Sao_Paulo' })];
const inventoryLookup = { p1: { u1: rec('a', { stock: 6, salePrice: 10 }), u2: rec('b', { stock: 2, salePrice: 12 }) } };

function Screen({ onSave }: { onSave: (id: string, price: number) => Promise<void> }) {
  const logic = useInventoryLogic({ products, units, inventoryLookup, movements: [], onSaveInlinePrice: onSave });
  return (
    <InventoryTable {...logic} onSavePrice={logic.handleSaveInlinePrice} onOpenMovementModal={() => {}} inventoryLookup={inventoryLookup} inventoryTable={null} inventoryRelationLookups={{}} />
  );
}

/** Abre as unidades da Tinta e digita R$ 25,00 na Matriz; a gravação fica presa até `finish`. */
function typePrice() {
  let finish: (ok: boolean) => Promise<void> = async () => {};
  const onSave = vi.fn(() => new Promise<void>((resolve, reject) => {
    finish = (ok) => act(async () => { if (ok) resolve(); else reject(new Error('sem rede')); });
  }));
  render(<Screen onSave={onSave} />);
  fireEvent.click(screen.getByText('Tinta').closest('tr')!);
  const field = screen.getByRole<HTMLInputElement>('textbox', { name: 'Preço de Tinta em Matriz' });
  act(() => field.focus());
  fireEvent.change(field, { target: { value: '2500' } });
  return { field, onSave, finish: (ok: boolean) => finish(ok) };
}

beforeEach(() => cleanup());

describe('Aba de estoque: preço em linha', () => {
  it('cada campo diz de que produto e de que unidade é o preço', () => {
    typePrice();
    expect(screen.getByRole('textbox', { name: 'Preço de Tinta em Filial' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Gravar preço' })).toBeEnabled();
  });

  // O navegador tira o foco de um campo no instante em que ele fica `disabled`; por isso a trava é só de leitura.
  it('Enter grava sem desabilitar o campo, e o foco continua nele', async () => {
    const { field, onSave, finish } = typePrice();
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(onSave).toHaveBeenCalledWith('a', 25);
    expect(field).toBeEnabled();
    expect(field.readOnly).toBe(true);
    await finish(true);
    expect(field.readOnly).toBe(false);
    expect(document.activeElement).toBe(field);
  });

  it('Enter de novo não grava duas vezes, nem zera o preço depois de gravado', async () => {
    const { field, onSave, finish } = typePrice();
    fireEvent.keyDown(field, { key: 'Enter' });
    fireEvent.keyDown(field, { key: 'Enter' });
    await finish(true);
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it('a gravação que falha deixa o que foi digitado', async () => {
    const { field, finish } = typePrice();
    fireEvent.keyDown(field, { key: 'Enter' });
    await finish(false);
    expect(field.value).toBe('25,00');
    expect(document.activeElement).toBe(field);
  });

  it('o botão de gravar não tira o foco do campo', () => {
    const { onSave } = typePrice();
    const button = screen.getByRole('button', { name: 'Gravar preço' });
    expect(fireEvent.mouseDown(button)).toBe(false);
    fireEvent.click(button);
    expect(onSave).toHaveBeenCalledWith('a', 25);
  });
});
