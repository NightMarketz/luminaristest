import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';

(globalThis as unknown as { React: typeof React }).React = React;
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { FixedAssetClassesSection } from '../FixedAssetClassesSection';
import type { FixedAssetClass } from '../../../../lib/services/fixedAssets.service';

const cls: FixedAssetClass = { id: 'c1', code: 'MAQ', name: 'Máquinas', depreciable: true, costAccountId: 'a1', accumulatedDepreciationAccountId: 'a2' };

afterEach(cleanup);

const values = () => screen.getAllByRole('textbox').map((el) => (el as HTMLInputElement).value);

describe('FixedAssetClassesSection — formulário na reabertura do modal', () => {
  it('cada abertura parte da classe editada (ou vazio), sem rascunho nem erro anterior', () => {
    render(<FixedAssetClassesSection unitId="u1" classes={[cls]} accounts={[]} onChanged={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /Editar/ }));
    expect(values()).toEqual(['MAQ', 'Máquinas']);
    fireEvent.change(screen.getAllByRole('textbox')[0], { target: { value: 'RASCUNHO' } });
    fireEvent.click(screen.getByRole('button', { name: /Cancelar/ }));

    fireEvent.click(screen.getByRole('button', { name: /Nova classe/ }));
    expect(values()).toEqual(['', '']);
    fireEvent.click(screen.getByRole('button', { name: /Salvar/ }));
    expect(screen.getByRole('alert')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Cancelar/ }));

    fireEvent.click(screen.getByRole('button', { name: /Editar/ }));
    expect(values()).toEqual(['MAQ', 'Máquinas']);
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
