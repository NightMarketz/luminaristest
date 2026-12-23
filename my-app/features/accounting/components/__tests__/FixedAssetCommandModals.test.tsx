import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';

(globalThis as unknown as { React: typeof React }).React = React;
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { ActivateAssetModal, DisposeAssetModal } from '../FixedAssetCommandModals';
import type { FixedAsset } from '../../../../lib/services/fixedAssets.service';

const asset = (id: string) => ({ id, code: `PC-${id}`, description: 'Notebook', version: 1 }) as FixedAsset;
const handlers = { unitId: 'u1', onClose: vi.fn(), onDone: vi.fn(), onConflict: vi.fn() };
const opening = () => screen.getByPlaceholderText('0,00') as HTMLInputElement;
const date = () => document.querySelector('input[type="date"]') as HTMLInputElement;

afterEach(cleanup);

describe('FixedAssetCommandModals — campos zeram a cada bem aberto', () => {
  it('ativar: reabrir ou trocar de bem descarta o digitado', () => {
    const view = render(<ActivateAssetModal asset={asset('1')} {...handlers} />);
    const today = date().value;
    fireEvent.change(opening(), { target: { value: '10,00' } });
    fireEvent.change(date(), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: /Ativar/ }));
    expect(screen.getByRole('alert')).toBeTruthy();

    view.rerender(<ActivateAssetModal asset={null} {...handlers} />);
    view.rerender(<ActivateAssetModal asset={asset('2')} {...handlers} />);
    expect(opening().value).toBe('');
    expect(date().value).toBe(today);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('baixar: trocar de bem descarta o valor digitado e o erro', () => {
    const view = render(<DisposeAssetModal asset={asset('1')} accounts={[]} {...handlers} />);
    fireEvent.change(opening(), { target: { value: '10,00' } });
    fireEvent.change(date(), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: /Baixar|Confirmar/ }));
    expect(screen.getByRole('alert')).toBeTruthy();

    view.rerender(<DisposeAssetModal asset={asset('2')} accounts={[]} {...handlers} />);
    expect(opening().value).toBe('');
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
