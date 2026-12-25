import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

(globalThis as unknown as { React: typeof React }).React = React;
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ProductFiscalProfilesPanel } from '../ProductFiscalProfilesPanel';
import { productFiscalProfileService, type ProductFiscalProfileView } from '../../../../lib/services/productFiscalProfile.service';
import { loadProductOptions } from '../../lib/loadProductOptions';

/** EN-21: o código de atividade do Simples no cadastro fiscal do produto. */
vi.mock('../../../../lib/services/productFiscalProfile.service', () => ({
  productFiscalProfileService: { list: vi.fn(), put: vi.fn(), getBr: vi.fn(), putBr: vi.fn() },
}));
vi.mock('../../lib/loadProductOptions', () => ({ loadProductOptions: vi.fn() }));

const svc = vi.mocked(productFiscalProfileService);
const profile: ProductFiscalProfileView = {
  productRef: 'p1', ncm: '33051000', cest: null, origem: 0, cfopPadrao: '5102', csosn: '102', cstIcms: null, uCom: 'UN',
  cEan: 'SEM GTIN', cstPis: '49', cstCofins: '49', ibsCbsCst: null, ibsCbsClassTrib: null, xProd: null,
  updatedAt: '2026-12-16T00:00:00.000Z',
};
const codigo = () => screen.getByLabelText<HTMLSelectElement>(/Código de atividade do Simples/);

describe('ProductFiscalProfilesPanel', () => {
  beforeEach(() => {
    cleanup();
    vi.resetAllMocks();
    vi.mocked(loadProductOptions).mockResolvedValue([{ id: 'p1', name: 'Shampoo' }, { id: 'p2', name: 'Pente' }]);
    svc.list.mockResolvedValue([profile]);
    svc.getBr.mockResolvedValue({ productRef: 'p1', cAtivSN: null, updatedAt: null });
  });

  it('mostra as cinco opções sem nenhuma marcada', async () => {
    render(<ProductFiscalProfilesPanel unitId="u1" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Editar Shampoo' }));
    await waitFor(() => expect(codigo()).toBeEnabled());
    expect(codigo().value).toBe('');
    expect([...codigo().options].map((o) => o.value)).toEqual(['', '01', '02', '03', '04', '90']);
    expect(codigo().selectedOptions[0]).toHaveTextContent('Não informado');
  });

  it('produto sem perfil: código desabilitado, com explicação, e nada pré-preenchido', async () => {
    render(<ProductFiscalProfilesPanel unitId="u1" />);
    expect(await screen.findByText('sem perfil')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Configurar Pente' }));
    expect(codigo()).toBeDisabled();
    expect(screen.getByText(/Salve primeiro o perfil fiscal do produto/)).toBeInTheDocument();
    expect(screen.getAllByRole<HTMLSelectElement>('combobox').every((s) => s.value === '')).toBe(true);
  });

  it('a falha do código fica à vista e o botão Salvar continua lá para repetir', async () => {
    svc.putBr.mockRejectedValue({ status: 500, error: 'Falha no servidor.' });
    render(<ProductFiscalProfilesPanel unitId="u1" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Editar Shampoo' }));
    await waitFor(() => expect(codigo()).toBeEnabled());
    fireEvent.change(codigo(), { target: { value: '01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('O código de atividade não foi salvo. Falha no servidor.');
    expect(codigo().value).toBe('01');
    expect(screen.getByRole('button', { name: 'Salvar' })).toBeEnabled();
    // L-20261216-145137-14d6: repetir de verdade — o segundo clique manda o mesmo código de novo.
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(svc.putBr).toHaveBeenCalledTimes(2));
    expect(svc.putBr.mock.calls[1]).toEqual(svc.putBr.mock.calls[0]);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Salvar' })).toBeEnabled());
  });

  it('quem só lê: depois do 403 os campos travam, "Salvar" some e a lista passa a "Ver"', async () => {
    svc.putBr.mockRejectedValue({ status: 403, error: 'Você não tem permissão para alterar o perfil fiscal de produtos.' });
    render(<ProductFiscalProfilesPanel unitId="u1" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Editar Shampoo' }));
    await waitFor(() => expect(codigo()).toBeEnabled());
    fireEvent.change(codigo(), { target: { value: '01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('não tem permissão');
    expect(codigo()).toBeDisabled();
    expect(screen.getByLabelText(/NCM/)).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Salvar' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.getByRole('button', { name: 'Ver Shampoo' })).toBeInTheDocument();
  });

  it('erro de carga aparece; lista vazia tem aviso', async () => {
    svc.list.mockRejectedValueOnce({ status: 403, error: 'Sem permissão.' });
    render(<ProductFiscalProfilesPanel unitId="u1" />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Sem permissão.');
    cleanup();
    vi.mocked(loadProductOptions).mockResolvedValue([]);
    render(<ProductFiscalProfilesPanel unitId="u1" />);
    expect(await screen.findByText('Nenhum produto cadastrado.')).toBeInTheDocument();
  });
});
