import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

(globalThis as unknown as { React: typeof React }).React = React;
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createInstance } from 'i18next';
import { I18nContext } from 'next-i18next';
import { ProductFiscalProfilesPanel } from '../ProductFiscalProfilesPanel';
import { productFiscalProfileService, type ProductFiscalProfileView } from '../../../../lib/services/productFiscalProfile.service';
import { loadProductOptions } from '../../lib/loadProductOptions';
import pt from '../../../../public/locales/pt/accounting.json';
import en from '../../../../public/locales/en/accounting.json';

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

  describe('código de barras e unidade vêm do cadastro quando o perfil está vazio (CP-21)', () => {
    const campo = (nome: RegExp) => screen.getByLabelText<HTMLInputElement>(nome);
    const codigoDeBarras = () => campo(/Código de barras/);
    const unidade = () => campo(/Unidade de venda/);
    /** Textos reais dos arquivos de idioma: chave que falte neles aparece aqui. */
    async function editar(produto: Record<string, unknown>, over: Partial<ProductFiscalProfileView> = {}, lng: 'pt' | 'en' = 'pt') {
      const i18n = createInstance();
      await i18n.init({ lng, resources: { pt: { accounting: pt }, en: { accounting: en } }, interpolation: { escapeValue: false } });
      vi.mocked(loadProductOptions).mockResolvedValue([{ id: 'p1', name: 'Shampoo', ...produto }]);
      svc.list.mockResolvedValue([{ ...profile, uCom: null, cEan: null, ...over }]);
      render(<I18nContext.Provider value={{ i18n }}><ProductFiscalProfilesPanel unitId="u1" /></I18nContext.Provider>);
      fireEvent.click(await screen.findByRole('button', { name: /(Editar|Edit) Shampoo/ }));
      await waitFor(() => expect(svc.getBr).toHaveBeenCalled());
    }

    it('mostra o valor do cadastro ao lado do campo vazio, ligado a ele para o leitor de tela', async () => {
      await editar({ barcode: '7891000315507', unitOfMeasure: 'CX' });
      expect([codigoDeBarras().value, unidade().value]).toEqual(['', '']);
      expect(codigoDeBarras()).toHaveAccessibleDescription('Do cadastro: 7891000315507');
      expect(unidade()).toHaveAccessibleDescription('Do cadastro: CX');
    });

    it.each([
      ['sem código', undefined, 'Cadastro sem código de barras: a nota sai com SEM GTIN.'],
      ['com código interno da loja', '2000000000008', 'O código do cadastro (2000000000008) é interno da loja: a nota sai com SEM GTIN.'],
    ])('cadastro %s: diz que a nota sai com SEM GTIN', async (_caso, barcode, aviso) => {
      await editar({ barcode, unitOfMeasure: 'UN' });
      expect(codigoDeBarras()).toHaveAccessibleDescription(aviso);
    });

    it('sem unidade nos dois lados: avisa que a nota não sai', async () => {
      await editar({});
      expect(unidade()).toHaveAccessibleDescription('O cadastro não tem unidade de medida: preencha aqui ou no cadastro, senão a nota não sai.');
    });

    it('em inglês, os mesmos avisos', async () => {
      await editar({ barcode: '7891000315507' }, {}, 'en');
      expect(campo(/^Barcode/)).toHaveAccessibleDescription('From the product record: 7891000315507');
      expect(campo(/^Sales unit/)).toHaveAccessibleDescription(/^The product record has no unit of measure/);
    });

    it('campo preenchido vale por si: o aviso some e volta quando o campo é esvaziado', async () => {
      await editar({ barcode: '7891000315507', unitOfMeasure: 'CX' }, { uCom: 'UN', cEan: 'SEM GTIN' });
      expect(codigoDeBarras()).not.toHaveAccessibleDescription();
      expect(unidade()).not.toHaveAccessibleDescription();
      fireEvent.change(unidade(), { target: { value: '' } });
      expect(unidade()).toHaveAccessibleDescription('Do cadastro: CX');
    });

    it('salva com os dois vazios, mandando null', async () => {
      await editar({ barcode: '7891000315507', unitOfMeasure: 'CX' }, { uCom: 'UN', cEan: '7891000315507' });
      svc.put.mockResolvedValue({ ...profile, uCom: null, cEan: null });
      fireEvent.change(unidade(), { target: { value: ' ' } });
      fireEvent.change(codigoDeBarras(), { target: { value: '' } });
      fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
      await waitFor(() => expect(svc.put).toHaveBeenCalledWith('p1', expect.objectContaining({ uCom: null, cEan: null, ncm: '33051000' })));
    });
  });
});
