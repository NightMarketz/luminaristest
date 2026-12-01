import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

(globalThis as unknown as { React: typeof React }).React = React;
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react';
import { ProductFiscalProfilesPanel } from '../ProductFiscalProfilesPanel';
import { productFiscalProfileService, type ProductFiscalProfileView } from '../../../../lib/services/productFiscalProfile.service';
import { loadProductOptions } from '../../lib/loadProductOptions';

/**
 * ProductFiscalProfilesPanel (FE-INCR-NFCE PR-A, BAL-7): produto sem linha na lista de cadastros mostra "sem cadastro"
 * e entra na contagem; o formulário em branco NÃO sugere valor fiscal; faltou obrigatório → nada vai ao servidor;
 * opcional vazio vai `null`; o `productRef` é o id da linha; o erro do BE aparece íntegro.
 */
vi.mock('../../../../lib/services/productFiscalProfile.service', () => ({
  productFiscalProfileService: { list: vi.fn(), put: vi.fn() },
}));
vi.mock('../../lib/loadProductOptions', () => ({ loadProductOptions: vi.fn() }));

const profile = (over: Partial<ProductFiscalProfileView> = {}): ProductFiscalProfileView => ({
  productRef: 'p-shampoo', ncm: '33051000', cest: null, origem: 0, cfopPadrao: '5102', csosn: '102', cstIcms: null, uCom: 'UN',
  cEan: 'SEM GTIN', cstPis: '49', cstCofins: '49', ibsCbsCst: null, ibsCbsClassTrib: null, xProd: null, updatedAt: '2026-12-01T00:00:00.000Z', ...over,
});

const wire = (fn: unknown) => JSON.parse(JSON.stringify((fn as { mock: { calls: unknown[][] } }).mock.calls[0]));
const rowOf = (name: string) => screen.getByText(name).closest('tr') as HTMLElement;

describe('ProductFiscalProfilesPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    cleanup();
    vi.mocked(loadProductOptions).mockResolvedValue([
      { id: 'p-shampoo', name: 'Shampoo' },
      { id: 'p-pomada', name: 'Pomada' },
    ]);
    vi.mocked(productFiscalProfileService.list).mockResolvedValue([profile()]);
  });
  afterEach(async () => { await new Promise((r) => setTimeout(r, 0)); cleanup(); });

  it('compara as listas: produto sem cadastro ganha o badge e entra na contagem; o cadastrado mostra NCM/CFOP/GTIN', async () => {
    render(<ProductFiscalProfilesPanel unitId="u1" />);
    await screen.findByText('Shampoo');
    expect(productFiscalProfileService.list).toHaveBeenCalledWith('u1');
    expect(within(rowOf('Shampoo')).getByText('33051000')).toBeInTheDocument();
    expect(within(rowOf('Shampoo')).getByText('5102')).toBeInTheDocument();
    expect(within(rowOf('Shampoo')).getByText('SEM GTIN')).toBeInTheDocument();
    expect(within(rowOf('Shampoo')).queryByText('sem cadastro')).not.toBeInTheDocument();
    expect(within(rowOf('Pomada')).getByText('sem cadastro')).toBeInTheDocument();
    // sem instância i18next (vitest) o t não interpola {{n}}: a contagem é conferida pelos atributos que a alimentam
    expect(screen.getByTestId('product-profile-count')).toHaveAttribute('data-missing', '1');
    expect(screen.getByTestId('product-profile-count')).toHaveAttribute('data-total', '2');
  });

  it('formulário em branco não sugere valor fiscal nenhum (nem origem, nem GTIN, nem CST)', async () => {
    render(<ProductFiscalProfilesPanel unitId="u1" />);
    await screen.findByText('Pomada');
    fireEvent.click(within(rowOf('Pomada')).getByRole('button', { name: /Configurar/ }));
    const dialog = screen.getByRole('dialog');
    for (const label of [/NCM \(8/, /CEST/, /CFOP padrão/, /Unidade comercial/, /GTIN \(8/, /IBS\/CBS — CST/, /cClassTrib/, /Descrição do produto/]) {
      expect(within(dialog).getByLabelText(label)).toHaveValue('');
    }
    for (const label of [/Origem da mercadoria/, /CSOSN/, /CST do ICMS/, /CST do PIS/, /CST da COFINS/]) {
      expect(within(dialog).getByLabelText(label)).toHaveValue('');
    }
  });

  it('obrigatório em branco barra o salvar: mensagem na tela e nenhum PUT', async () => {
    render(<ProductFiscalProfilesPanel unitId="u1" />);
    await screen.findByText('Pomada');
    fireEvent.click(within(rowOf('Pomada')).getByRole('button', { name: /Configurar/ }));
    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Informe o NCM.');
    expect(productFiscalProfileService.put).not.toHaveBeenCalled();
  });

  it('configurar: corpo com unitId, productRef = id da linha, opcionais vazios como null; ao salvar o badge some', async () => {
    vi.mocked(productFiscalProfileService.put).mockResolvedValue(profile({ productRef: 'p-pomada', ncm: '33059000' }));
    render(<ProductFiscalProfilesPanel unitId="u1" />);
    await screen.findByText('Pomada');
    fireEvent.click(within(rowOf('Pomada')).getByRole('button', { name: /Configurar/ }));
    const dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText(/NCM \(8/), { target: { value: '33059000' } });
    fireEvent.change(within(dialog).getByLabelText(/Origem da mercadoria/), { target: { value: '0' } });
    fireEvent.change(within(dialog).getByLabelText(/CFOP padrão/), { target: { value: '5102' } });
    fireEvent.change(within(dialog).getByLabelText(/Unidade comercial/), { target: { value: 'UN' } });
    fireEvent.change(within(dialog).getByLabelText(/GTIN \(8/), { target: { value: 'SEM GTIN' } });
    fireEvent.change(within(dialog).getByLabelText(/CST do PIS/), { target: { value: '49' } });
    fireEvent.change(within(dialog).getByLabelText(/CST da COFINS/), { target: { value: '49' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(productFiscalProfileService.put).toHaveBeenCalledTimes(1));
    const [productRef, body] = wire(productFiscalProfileService.put);
    expect(productRef).toBe('p-pomada');
    expect(body).toEqual({
      unitId: 'u1', ncm: '33059000', cest: null, origem: 0, cfopPadrao: '5102', csosn: null, cstIcms: null, uCom: 'UN',
      cEan: 'SEM GTIN', cstPis: '49', cstCofins: '49', ibsCbsCst: null, ibsCbsClassTrib: null, xProd: null,
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(within(rowOf('Pomada')).queryByText('sem cadastro')).not.toBeInTheDocument();
  });

  it('editar hidrata o formulário do cadastro existente', async () => {
    render(<ProductFiscalProfilesPanel unitId="u1" />);
    await screen.findByText('Shampoo');
    fireEvent.click(within(rowOf('Shampoo')).getByRole('button', { name: /Editar/ }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByLabelText(/NCM \(8/)).toHaveValue('33051000');
    expect(within(dialog).getByLabelText(/Origem da mercadoria/)).toHaveValue('0');
    expect(within(dialog).getByLabelText(/CSOSN/)).toHaveValue('102');
    expect(within(dialog).getByLabelText(/CST do PIS/)).toHaveValue('49');
  });

  it('erro do servidor (formato de NCM etc.) aparece como veio e o modal continua aberto', async () => {
    vi.mocked(productFiscalProfileService.put).mockRejectedValue(new Error('ncm: NCM deve ter 8 dígitos'));
    render(<ProductFiscalProfilesPanel unitId="u1" />);
    await screen.findByText('Shampoo');
    fireEvent.click(within(rowOf('Shampoo')).getByRole('button', { name: /Editar/ }));
    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('NCM deve ter 8 dígitos');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('falha ao carregar mostra o erro e não lista produtos', async () => {
    vi.mocked(productFiscalProfileService.list).mockRejectedValue(new Error('boom'));
    render(<ProductFiscalProfilesPanel unitId="u1" />);
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByText('Shampoo')).not.toBeInTheDocument();
  });
});
