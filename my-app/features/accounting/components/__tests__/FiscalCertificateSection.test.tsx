import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

(globalThis as unknown as { React: typeof React }).React = React;
import { render, screen, cleanup, fireEvent, waitFor, within, renderHook, act } from '@testing-library/react';
import { useFiscalCertificate } from '../../hooks/useFiscalCertificate';
import { FiscalCertificateSection } from '../dfe/FiscalCertificateSection';
import { fiscalCertificateService, type FiscalCertificateView } from '../../../../lib/services/fiscalCertificate.service';

/**
 * FiscalCertificateSection (FE-INCR-NFCE PR-A1, BAL-8 e BAL-35..39): cartão com CNPJ, validade e dias; aviso a ≤ 30 dias
 * e vencido < 0; envio, substituição e remoção (as duas últimas com confirmação); arquivo e senha somem depois do envio,
 * dê certo ou não. Só certificado fictício.
 */
vi.mock('../../../../lib/services/fiscalCertificate.service', () => ({
  fiscalCertificateService: { get: vi.fn(), upload: vi.fn(), remove: vi.fn() },
}));
const service = vi.mocked(fiscalCertificateService);

const VAZIO = 'Esta unidade ainda não tem certificado fiscal.';
const view = (over: Partial<FiscalCertificateView> = {}): FiscalCertificateView => ({
  unitId: 'u1', cnpjCertificado: '12345678000199', notBefore: '2026-01-01', notAfter: '2027-06-01',
  diasParaVencer: 200, fingerprintSha256: 'a'.repeat(64), setAt: '2026-12-01T00:00:00.000Z', ...over,
});
const httpError = (status: number, code: string, message: string) => Object.assign(new Error(message), { status, code });

const senhaInput = () => screen.getByLabelText<HTMLInputElement>(/Senha do certificado/);
const fileInput = () => screen.getByLabelText<HTMLInputElement>(/Arquivo do certificado/);
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
function fill(senha = 'segredo-ficticio', name = 'ficticio.pfx') {
  fireEvent.change(fileInput(), { target: { files: [new File(['x'], name)] } });
  fireEvent.change(senhaInput(), { target: { value: senha } });
}
function expectFieldsCleared() {
  expect(senhaInput().value).toBe('');
  expect(fileInput().files).toHaveLength(0);
}
/** O estado do arquivo também sumiu, não só o campo: enviar de novo pede o arquivo. */
function expectFileForgotten(button: string) {
  click(button);
  expect(screen.getByText(/Escolha o arquivo do certificado/)).toBeInTheDocument();
}

describe('FiscalCertificateSection', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    cleanup();
    service.get.mockResolvedValue(view());
  });
  afterEach(async () => { await new Promise((r) => setTimeout(r, 0)); cleanup(); });

  it('mostra CNPJ, validade e dias para vencer; sem aviso longe do vencimento', async () => {
    render(<FiscalCertificateSection unitId="u1" />);
    expect(await screen.findByText('12.345.678/0001-99')).toBeInTheDocument();
    expect(screen.getByText('01/01/2026 → 01/06/2027')).toBeInTheDocument();
    expect(service.get).toHaveBeenCalledWith('u1');
    expect(screen.getByTestId('fiscal-certificate-view')).toHaveAttribute('data-dias', '200');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it.each([
    [31, false, false],
    [30, true, false],
    [0, true, false],
    [-1, false, true],
  ])('diasParaVencer %i: aviso de vencendo=%s, vencido=%s', async (dias, vencendo, vencido) => {
    service.get.mockResolvedValue(view({ diasParaVencer: dias }));
    render(<FiscalCertificateSection unitId="u1" />);
    await screen.findByTestId('fiscal-certificate-view');
    expect(!!screen.queryByTestId('fiscal-certificate-expiring')).toBe(vencendo);
    expect(!!screen.queryByTestId('fiscal-certificate-expired')).toBe(vencido);
  });

  it('unidade sem certificado: estado vazio, sem cartão e sem botão de remover', async () => {
    service.get.mockResolvedValue(null);
    render(<FiscalCertificateSection unitId="u1" />);
    expect(await screen.findByText(VAZIO)).toBeInTheDocument();
    expect(screen.queryByTestId('fiscal-certificate-view')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remover certificado' })).not.toBeInTheDocument();
  });

  it('o campo da senha não é preenchido pelo navegador e para em 128 caracteres', async () => {
    render(<FiscalCertificateSection unitId="u1" />);
    await screen.findByTestId('fiscal-certificate-view');
    expect(senhaInput()).toHaveAttribute('type', 'password');
    expect(senhaInput()).toHaveAttribute('autocomplete', 'new-password');
    expect(senhaInput().maxLength).toBe(128);
    expect(fileInput()).toHaveAttribute('accept', '.pfx,.p12');
  });

  it('sem arquivo ou sem senha: mensagem na tela e nenhum envio', async () => {
    service.get.mockResolvedValue(null);
    render(<FiscalCertificateSection unitId="u1" />);
    await screen.findByText(VAZIO);
    click('Enviar certificado');
    expect(screen.getByRole('alert')).toHaveTextContent('Escolha o arquivo do certificado');
    fill('');
    click('Enviar certificado');
    expect(screen.getByRole('alert')).toHaveTextContent('Informe a senha do certificado');
    expect(service.upload).not.toHaveBeenCalled();
  });

  it('primeiro envio: sem confirmação, mostra o certificado e apaga arquivo e senha', async () => {
    service.get.mockResolvedValue(null);
    service.upload.mockResolvedValue(view({ cnpjCertificado: '99999999000100' }));
    render(<FiscalCertificateSection unitId="u1" />);
    await screen.findByText(VAZIO);
    fill('segredo-ficticio', 'novo.pfx');
    click('Enviar certificado');
    // já some com a resposta ainda em voo
    expectFieldsCleared();
    const [unitId, file, body] = service.upload.mock.calls[0];
    expect([unitId, file.name, body]).toEqual(['u1', 'novo.pfx', { senha: 'segredo-ficticio' }]);
    expect(await screen.findByText('99.999.999/0001-00')).toBeInTheDocument();
    expect(document.body.innerHTML).not.toContain('segredo-ficticio');
    expectFileForgotten('Substituir certificado');
    expect(service.upload).toHaveBeenCalledTimes(1);
  });

  it('substituir pede confirmação: cancelar não envia nada, confirmar envia', async () => {
    service.upload.mockResolvedValue(view({ cnpjCertificado: '99999999000100' }));
    render(<FiscalCertificateSection unitId="u1" />);
    await screen.findByTestId('fiscal-certificate-view');
    fill();
    click('Substituir certificado');
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Substituir o certificado?');
    fireEvent.click(within(dialog).getByRole('button', { name: 'No, close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(service.upload).not.toHaveBeenCalled();

    click('Substituir certificado');
    fireEvent.click(await screen.findByRole('button', { name: 'Sim, substituir' }));
    expect(await screen.findByText('99.999.999/0001-00')).toBeInTheDocument();
    expect(service.upload.mock.calls[0][2]).toEqual({ senha: 'segredo-ficticio' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expectFieldsCleared();
  });

  it.each([
    ['certificado_senha_invalida', 'Senha do certificado incorreta.'],
    ['certificado_vencido', 'Certificado vencido em 2026-01-01.'],
    ['certificado_cnpj_divergente', 'O certificado é do CNPJ 99999999000100, e a unidade é 12345678000199.'],
  ])('422 %s: o motivo aparece como veio, o certificado atual fica e arquivo e senha somem', async (code, message) => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    service.upload.mockRejectedValue(httpError(422, code, message));
    render(<FiscalCertificateSection unitId="u1" />);
    await screen.findByTestId('fiscal-certificate-view');
    fill();
    click('Substituir certificado');
    fireEvent.click(await screen.findByRole('button', { name: 'Sim, substituir' }));
    expect(await screen.findByText(message)).toHaveAttribute('role', 'alert');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByText('12.345.678/0001-99')).toBeInTheDocument();
    expectFieldsCleared();
    expectFileForgotten('Substituir certificado');
    // nem a senha nem o erro do servidor (que traz CNPJ) vão para o console
    expect(JSON.stringify(log.mock.calls.map((c) => c.map(String)))).not.toMatch(/segredo-ficticio|99999999000100/);
    log.mockRestore();
  });

  it.each([
    ['503 sem chave no servidor', httpError(503, 'dfe_cert_key_missing', 'Chave de cifra (DFE_CERT_KEYS) ausente.'), /não está preparado para guardar certificados/],
    ['413 arquivo grande', { status: 413, error: 'File too large.' }, /não é um certificado A1 válido/],
    ['415 tipo recusado', { status: 415, error: 'File content does not match.' }, /não é um certificado A1 válido/],
    ['falha de rede', new TypeError('Failed to fetch'), /Não foi possível enviar o certificado/],
  ])('%s: texto próprio, sem a mensagem técnica', async (_name, error, text) => {
    service.get.mockResolvedValue(null);
    service.upload.mockRejectedValue(error);
    render(<FiscalCertificateSection unitId="u1" />);
    await screen.findByText(VAZIO);
    fill();
    click('Enviar certificado');
    expect(await screen.findByRole('alert')).toHaveTextContent(text);
    expect(screen.getByRole('alert')).not.toHaveTextContent(/DFE_CERT_KEYS|File |Failed/);
    expectFieldsCleared();
  });

  it('remover pede confirmação, explica o efeito e volta ao estado vazio', async () => {
    service.remove.mockResolvedValue(undefined);
    render(<FiscalCertificateSection unitId="u1" />);
    await screen.findByTestId('fiscal-certificate-view');
    click('Remover certificado');
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('o servidor não assina as notas desta unidade');
    expect(service.remove).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Sim, remover' }));
    expect(await screen.findByText(VAZIO)).toBeInTheDocument();
    expect(service.remove).toHaveBeenCalledWith('u1');
    expect(screen.queryByTestId('fiscal-certificate-view')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Enviar certificado' })).toBeInTheDocument();
  });

  it('remoção recusada: mostra o erro e relê o servidor (o certificado continua)', async () => {
    service.remove.mockRejectedValue(httpError(403, 'forbidden', 'Sem permissão.'));
    render(<FiscalCertificateSection unitId="u1" />);
    await screen.findByTestId('fiscal-certificate-view');
    click('Remover certificado');
    fireEvent.click(await screen.findByRole('button', { name: 'Sim, remover' }));
    expect(await screen.findByText('Sem permissão.')).toHaveAttribute('role', 'alert');
    await waitFor(() => expect(service.get).toHaveBeenCalledTimes(2));
    expect(screen.getByTestId('fiscal-certificate-view')).toBeInTheDocument();
  });

  it('falha ao carregar: mostra o erro, não deixa enviar às cegas e "Tentar de novo" recupera', async () => {
    service.get.mockRejectedValueOnce(new Error('boom'));
    render(<FiscalCertificateSection unitId="u1" />);
    expect(await screen.findByRole('alert')).toHaveTextContent('boom');
    expect(screen.queryByRole('button', { name: /Enviar|Substituir/ })).not.toBeInTheDocument();
    click('Tentar de novo');
    expect(await screen.findByTestId('fiscal-certificate-view')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('quem não pode configurar (403 na leitura): mostra a recusa e nenhum campo ou ação do certificado', async () => {
    service.get.mockRejectedValue(httpError(403, 'forbidden', 'Você não tem permissão para gerenciar o certificado fiscal.'));
    render(<FiscalCertificateSection unitId="u1" />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Você não tem permissão');
    expect(screen.queryByLabelText(/Senha do certificado|Arquivo do certificado/)).not.toBeInTheDocument();
    expect(screen.queryByTestId('fiscal-certificate-view')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Enviar|Substituir|Remover/ })).not.toBeInTheDocument();
  });

  it('troca de unidade: some o que foi digitado, e a resposta da unidade antiga não aparece na nova', async () => {
    service.get.mockResolvedValue(null);
    let resolveUpload: (v: FiscalCertificateView) => void = () => {};
    service.upload.mockReturnValue(new Promise<FiscalCertificateView>((r) => { resolveUpload = r; }));
    const { rerender } = render(<FiscalCertificateSection unitId="uA" />);
    await screen.findByText(VAZIO);
    fill();
    click('Enviar certificado');
    fireEvent.change(senhaInput(), { target: { value: 'outra-senha' } });
    rerender(<FiscalCertificateSection unitId="uB" />);
    await screen.findByText(VAZIO);
    expect(service.get).toHaveBeenLastCalledWith('uB');
    expectFieldsCleared();
    expect(senhaInput()).toBeEnabled();
    resolveUpload(view({ unitId: 'uA' }));
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByTestId('fiscal-certificate-view')).not.toBeInTheDocument();
  });
});

/** L-20261223-202449-5bfd: leitura pedida antes do envio e respondida depois não vale. */
describe('useFiscalCertificate — leitura atrasada depois do envio', () => {
  beforeEach(() => { vi.resetAllMocks(); });

  const novo = view({ cnpjCertificado: '98765432000100' });

  async function enviarComLeituraEmVoo() {
    let resolve!: (v: FiscalCertificateView) => void;
    let reject!: (e: unknown) => void;
    service.get.mockReturnValue(new Promise((ok, no) => { resolve = ok; reject = no; }));
    service.upload.mockResolvedValue(novo);
    const hook = renderHook(() => useFiscalCertificate('u1'));
    await act(async () => { await hook.result.current.upload(new File(['x'], 'ficticio.pfx'), 'segredo-ficticio'); });
    expect(hook.result.current.view).toEqual(novo);
    return { hook, resolve, reject };
  }

  it('o certificado anterior que chega depois não volta para a tela', async () => {
    const { hook, resolve } = await enviarComLeituraEmVoo();
    await act(async () => { resolve(view()); });
    expect(hook.result.current.view).toEqual(novo);
  });

  it('a falha da leitura antiga também é descartada', async () => {
    const { hook, reject } = await enviarComLeituraEmVoo();
    await act(async () => { reject(httpError(500, 'x', 'falha da leitura antiga')); });
    expect(hook.result.current.loadError).toBeNull();
  });
});
