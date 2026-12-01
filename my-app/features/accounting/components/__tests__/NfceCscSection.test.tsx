import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

(globalThis as unknown as { React: typeof React }).React = React;
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react';
import { NfceCscSection } from '../dfe/NfceCscSection';
import { nfceCscService, type NfceCscView } from '../../../../lib/services/nfceCsc.service';

/**
 * NfceCscSection (FE-INCR-NFCE PR-A, BAL-9): grava CSC + ID por ambiente; mostra só o ID; o CSC nunca é reexibido
 * (campo apagado depois do envio, deu certo ou não); campo vazio barra; erro do servidor (503 sem DFE_PSC_KEYS etc.)
 * aparece como veio.
 */
vi.mock('../../../../lib/services/nfceCsc.service', () => ({
  nfceCscService: { list: vi.fn(), put: vi.fn() },
}));

const SECRET = 'SEGREDO-DO-CSC-0123456789ABCDEF';
const row = (over: Partial<NfceCscView> = {}): NfceCscView => ({ unitId: 'u1', ambiente: 'homologacao', cscId: '1', createdAt: '2026-12-01T00:00:00.000Z', ...over });

const cscField = () => screen.getByLabelText('CSC') as HTMLInputElement;
const idField = () => screen.getByLabelText('ID do CSC') as HTMLInputElement;
const ambienteField = () => screen.getByLabelText('Ambiente') as HTMLSelectElement;

describe('NfceCscSection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    cleanup();
    vi.mocked(nfceCscService.list).mockResolvedValue([row()]);
  });
  afterEach(async () => { await new Promise((r) => setTimeout(r, 0)); cleanup(); });

  it('mostra o ID por ambiente e "não configurado" para o que falta', async () => {
    render(<NfceCscSection unitId="u1" />);
    await screen.findByTestId('nfce-csc-homologacao');
    expect(nfceCscService.list).toHaveBeenCalledWith('u1');
    expect(within(screen.getByTestId('nfce-csc-homologacao')).getByText('ID 1')).toBeInTheDocument();
    expect(within(screen.getByTestId('nfce-csc-producao')).getByText('não configurado')).toBeInTheDocument();
  });

  it('formulário em branco não sugere ambiente', async () => {
    render(<NfceCscSection unitId="u1" />);
    await screen.findByTestId('nfce-csc-homologacao');
    expect(ambienteField()).toHaveValue('');
    expect(idField()).toHaveValue('');
    expect(cscField()).toHaveValue('');
  });

  it('campo vazio barra o salvar: mensagem na tela e nenhum PUT', async () => {
    render(<NfceCscSection unitId="u1" />);
    await screen.findByTestId('nfce-csc-homologacao');
    fireEvent.click(screen.getByRole('button', { name: 'Salvar CSC' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Escolha o ambiente.');
    fireEvent.change(ambienteField(), { target: { value: 'producao' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar CSC' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Informe o ID do CSC.'));
    expect(nfceCscService.put).not.toHaveBeenCalled();
  });

  it('salva: corpo exato, ID aparece na linha do ambiente e o CSC não fica na tela nem no campo', async () => {
    vi.mocked(nfceCscService.put).mockResolvedValue(row({ ambiente: 'producao', cscId: '7' }));
    render(<NfceCscSection unitId="u1" />);
    await screen.findByTestId('nfce-csc-homologacao');
    fireEvent.change(ambienteField(), { target: { value: 'producao' } });
    fireEvent.change(idField(), { target: { value: '7' } });
    fireEvent.change(cscField(), { target: { value: SECRET } });
    expect(cscField().type).toBe('password');
    fireEvent.click(screen.getByRole('button', { name: 'Salvar CSC' }));
    await waitFor(() => expect(nfceCscService.put).toHaveBeenCalledTimes(1));
    expect(nfceCscService.put).toHaveBeenCalledWith('u1', { ambiente: 'producao', cscId: '7', csc: SECRET });
    await waitFor(() => expect(within(screen.getByTestId('nfce-csc-producao')).getByText('ID 7')).toBeInTheDocument());
    expect(cscField().value).toBe('');
    expect(document.body.innerHTML).not.toContain(SECRET);
  });

  it('erro do servidor aparece como veio e o CSC também é apagado', async () => {
    vi.mocked(nfceCscService.put).mockRejectedValue(new Error('Cofre de segredos não configurado.'));
    render(<NfceCscSection unitId="u1" />);
    await screen.findByTestId('nfce-csc-homologacao');
    fireEvent.change(ambienteField(), { target: { value: 'homologacao' } });
    fireEvent.change(idField(), { target: { value: '1' } });
    fireEvent.change(cscField(), { target: { value: SECRET } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar CSC' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Cofre de segredos não configurado.');
    expect(cscField().value).toBe('');
    expect(document.body.innerHTML).not.toContain(SECRET);
  });

  it('falha ao carregar mostra o erro', async () => {
    vi.mocked(nfceCscService.list).mockRejectedValue(new Error('boom'));
    render(<NfceCscSection unitId="u1" />);
    expect(await screen.findByRole('alert')).toHaveTextContent('boom');
  });

  it('troca de unidade com gravação em voo: a resposta da unidade antiga não aparece na nova', async () => {
    vi.mocked(nfceCscService.list).mockResolvedValue([]);
    let resolvePut: (v: NfceCscView) => void = () => {};
    vi.mocked(nfceCscService.put).mockReturnValue(new Promise<NfceCscView>((r) => { resolvePut = r; }));
    const { rerender } = render(<NfceCscSection unitId="uA" />);
    await screen.findByTestId('nfce-csc-homologacao');
    fireEvent.change(ambienteField(), { target: { value: 'homologacao' } });
    fireEvent.change(idField(), { target: { value: '7' } });
    fireEvent.change(cscField(), { target: { value: SECRET } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar CSC' }));
    await waitFor(() => expect(nfceCscService.put).toHaveBeenCalledTimes(1));
    rerender(<NfceCscSection unitId="uB" />);
    await waitFor(() => expect(nfceCscService.list).toHaveBeenCalledWith('uB'));
    await screen.findByTestId('nfce-csc-homologacao');
    resolvePut(row({ unitId: 'uA', cscId: '7' }));
    await new Promise((r) => setTimeout(r, 0));
    expect(within(screen.getByTestId('nfce-csc-homologacao')).queryByText('ID 7')).not.toBeInTheDocument();
    expect(within(screen.getByTestId('nfce-csc-homologacao')).getByText('não configurado')).toBeInTheDocument();
  });
});
