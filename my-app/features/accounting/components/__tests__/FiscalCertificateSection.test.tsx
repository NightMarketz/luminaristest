import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

(globalThis as unknown as { React: typeof React }).React = React;
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { FiscalCertificateSection } from '../dfe/FiscalCertificateSection';
import { fiscalCertificateService, type FiscalCertificateView } from '../../../../lib/services/fiscalCertificate.service';

/**
 * FiscalCertificateSection (FE-INCR-NFCE PR-A, BAL-8): mostra CNPJ, validade e dias; aviso a ≤ 30 dias (mesma régua do
 * assinador) e vencido < 0; envia `.pfx` + senha; a senha é apagada do campo depois do envio (deu certo ou não); erro
 * do servidor aparece como veio; sem arquivo/senha nada vai ao servidor.
 */
vi.mock('../../../../lib/services/fiscalCertificate.service', () => ({
  fiscalCertificateService: { get: vi.fn(), upload: vi.fn() },
}));

const view = (over: Partial<FiscalCertificateView> = {}): FiscalCertificateView => ({
  unitId: 'u1', cnpjCertificado: '12345678000199', notBefore: '2026-01-01T00:00:00.000Z', notAfter: '2027-06-01T00:00:00.000Z',
  diasParaVencer: 200, fingerprintSha256: 'ab', setAt: '2026-12-01T00:00:00.000Z', ...over,
});

const senhaInput = () => screen.getByLabelText(/Senha do certificado/) as HTMLInputElement;
const fileInput = () => screen.getByLabelText(/Arquivo do certificado/) as HTMLInputElement;
const pick = (name = 'cert.pfx') => fireEvent.change(fileInput(), { target: { files: [new File(['x'], name)] } });

describe('FiscalCertificateSection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    cleanup();
    vi.mocked(fiscalCertificateService.get).mockResolvedValue(view());
  });
  afterEach(async () => { await new Promise((r) => setTimeout(r, 0)); cleanup(); });

  it('mostra CNPJ e dias para vencer; sem aviso longe do vencimento', async () => {
    render(<FiscalCertificateSection unitId="u1" />);
    expect(await screen.findByText('12345678000199')).toBeInTheDocument();
    expect(fiscalCertificateService.get).toHaveBeenCalledWith('u1');
    expect(screen.getByTestId('fiscal-certificate-view')).toHaveAttribute('data-dias', '200');
    expect(screen.queryByTestId('fiscal-certificate-expiring')).not.toBeInTheDocument();
    expect(screen.queryByTestId('fiscal-certificate-expired')).not.toBeInTheDocument();
  });

  it.each([
    [31, false, false],
    [30, true, false],
    [0, true, false],
    [-1, false, true],
  ])('diasParaVencer %i: aviso de vencendo=%s, vencido=%s', async (dias, vencendo, vencido) => {
    vi.mocked(fiscalCertificateService.get).mockResolvedValue(view({ diasParaVencer: dias }));
    render(<FiscalCertificateSection unitId="u1" />);
    await screen.findByTestId('fiscal-certificate-view');
    expect(!!screen.queryByTestId('fiscal-certificate-expiring')).toBe(vencendo);
    expect(!!screen.queryByTestId('fiscal-certificate-expired')).toBe(vencido);
  });

  it('unidade sem certificado (get → null) mostra o estado vazio, sem view', async () => {
    vi.mocked(fiscalCertificateService.get).mockResolvedValue(null);
    render(<FiscalCertificateSection unitId="u1" />);
    expect(await screen.findByText('Esta unidade ainda não tem certificado fiscal.')).toBeInTheDocument();
    expect(screen.queryByTestId('fiscal-certificate-view')).not.toBeInTheDocument();
  });

  it('sem arquivo ou sem senha: mensagem na tela e nenhum envio', async () => {
    vi.mocked(fiscalCertificateService.get).mockResolvedValue(null);
    render(<FiscalCertificateSection unitId="u1" />);
    await screen.findByText('Esta unidade ainda não tem certificado fiscal.');
    fireEvent.click(screen.getByRole('button', { name: 'Enviar certificado' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Escolha o arquivo do certificado');
    pick();
    fireEvent.click(screen.getByRole('button', { name: 'Enviar certificado' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Informe a senha do certificado'));
    expect(fiscalCertificateService.upload).not.toHaveBeenCalled();
  });

  it('envia arquivo + senha, mostra o novo certificado e apaga a senha do campo', async () => {
    vi.mocked(fiscalCertificateService.get).mockResolvedValue(null);
    vi.mocked(fiscalCertificateService.upload).mockResolvedValue(view({ cnpjCertificado: '99999999000100' }));
    render(<FiscalCertificateSection unitId="u1" />);
    await screen.findByText('Esta unidade ainda não tem certificado fiscal.');
    pick('novo.pfx');
    fireEvent.change(senhaInput(), { target: { value: 'segredo' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar certificado' }));
    await waitFor(() => expect(fiscalCertificateService.upload).toHaveBeenCalledTimes(1));
    const [unitId, file, body] = vi.mocked(fiscalCertificateService.upload).mock.calls[0];
    expect(unitId).toBe('u1');
    expect(file.name).toBe('novo.pfx');
    expect(body).toEqual({ senha: 'segredo' });
    expect(await screen.findByText('99999999000100')).toBeInTheDocument();
    expect(senhaInput().value).toBe('');
    expect(document.body.innerHTML).not.toContain('segredo');
  });

  it('erro do servidor aparece como veio e a senha também é apagada', async () => {
    vi.mocked(fiscalCertificateService.upload).mockRejectedValue(new Error('Senha do certificado incorreta.'));
    render(<FiscalCertificateSection unitId="u1" />);
    await screen.findByTestId('fiscal-certificate-view');
    pick();
    fireEvent.change(senhaInput(), { target: { value: 'errada' } });
    fireEvent.click(screen.getByRole('button', { name: 'Substituir certificado' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Senha do certificado incorreta.');
    expect(senhaInput().value).toBe('');
  });

  it('falha ao carregar mostra o erro', async () => {
    vi.mocked(fiscalCertificateService.get).mockRejectedValue(new Error('boom'));
    render(<FiscalCertificateSection unitId="u1" />);
    expect(await screen.findByRole('alert')).toHaveTextContent('boom');
  });

  it('troca de unidade com envio em voo: a resposta da unidade antiga não aparece na nova', async () => {
    vi.mocked(fiscalCertificateService.get).mockResolvedValue(null);
    let resolveUpload: (v: FiscalCertificateView) => void = () => {};
    vi.mocked(fiscalCertificateService.upload).mockReturnValue(new Promise<FiscalCertificateView>((r) => { resolveUpload = r; }));
    const { rerender } = render(<FiscalCertificateSection unitId="uA" />);
    await screen.findByText('Esta unidade ainda não tem certificado fiscal.');
    pick();
    fireEvent.change(senhaInput(), { target: { value: 'segredo' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar certificado' }));
    await waitFor(() => expect(fiscalCertificateService.upload).toHaveBeenCalledTimes(1));
    rerender(<FiscalCertificateSection unitId="uB" />);
    await waitFor(() => expect(fiscalCertificateService.get).toHaveBeenCalledWith('uB'));
    await screen.findByText('Esta unidade ainda não tem certificado fiscal.');
    resolveUpload(view({ unitId: 'uA', cnpjCertificado: 'CNPJ-DA-UNIDADE-A' }));
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByText('CNPJ-DA-UNIDADE-A')).not.toBeInTheDocument();
    expect(screen.queryByTestId('fiscal-certificate-view')).not.toBeInTheDocument();
  });
});
