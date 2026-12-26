import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

(globalThis as unknown as { React: typeof React }).React = React;
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { createInstance } from 'i18next';
import { I18nContext } from 'next-i18next';
import { ProductCatalogService } from '@/lib/services/productCatalog.service';
import { CreateVariantsDialog } from '../CreateVariantsDialog';
import pt from '../../../../../../public/locales/pt/common.json';
import en from '../../../../../../public/locales/en/common.json';

vi.mock('@/lib/services/productCatalog.service', () => ({
  ProductCatalogService: { createVariants: vi.fn(), copyVariantFiscalProfiles: vi.fn() },
}));
const createVariants = vi.mocked(ProductCatalogService.createVariants);
const copyProfiles = vi.mocked(ProductCatalogService.copyVariantFiscalProfiles);

const rec = (id: string, data: Record<string, unknown>) => ({ id, data }) as never;
const source = rec('p1', { name: 'Esmalte', variantGroup: 'p1', color: 'Vermelho' });
const nude = rec('p2', { name: 'Esmalte Nude', variantGroup: 'p1', color: 'Nude' });
const made = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `n${i}`, name: `Esmalte ${i}`, color: String(i), size: null }));

async function open(lng: 'pt' | 'en' = 'pt') {
  const i18n = createInstance();
  await i18n.init({ lng, defaultNS: 'common', resources: { pt: { common: pt }, en: { common: en } }, interpolation: { escapeValue: false } });
  const onClose = vi.fn();
  const onChanged = vi.fn();
  render(
    <I18nContext.Provider value={{ i18n }}>
      <CreateVariantsDialog product={source} products={[source, nude]} unitId="u1" onClose={onClose} onChanged={onChanged} />
    </I18nContext.Provider>,
  );
  return { onClose, onChanged };
}
const type = (label: string, text: string) => {
  const input = screen.getByRole('textbox', { name: label });
  fireEvent.change(input, { target: { value: text } });
  fireEvent.keyDown(input, { key: 'Enter' });
};
const submit = () => fireEvent.click(screen.getByRole('button', { name: 'Criar variações' }));

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe('CreateVariantsDialog', () => {
  it('prévia conta o que vai criar e o que já existe; a etiqueta sai com um clique', async () => {
    await open();
    type('Cores', 'Azul, nude, Rosa');
    expect(screen.getByRole('status')).toHaveTextContent('Vai criar 2 produtos. 1 já existe e será pulada.');
    type('Tamanhos', 'P');
    expect(screen.getByRole('status')).toHaveTextContent('Vai criar 3 produtos.');
    fireEvent.click(screen.getByRole('button', { name: 'Tirar Rosa' }));
    expect(screen.getByRole('status')).toHaveTextContent('Vai criar 2 produtos.');
  });

  it('manda as listas, mostra o resumo e recarrega a lista de produtos', async () => {
    createVariants.mockResolvedValue({ variantGroup: 'p1', created: made(2), skipped: [{ color: 'nude', size: null }], fiscalProfiles: { copied: 2, missing: [], skippedReason: null } });
    const { onChanged, onClose } = await open();
    type('Cores', 'Azul, nude, Rosa');
    submit();
    expect(await screen.findByText('2 produtos criados.')).toBeInTheDocument();
    // o botão que criou sai do rodapé: o foco vai ao resumo, não ao body
    expect(document.activeElement).toBe(screen.getByRole('status'));
    expect(createVariants).toHaveBeenCalledWith('p1', { unitId: 'u1', colors: ['Azul', 'nude', 'Rosa'], sizes: [], copyFiscalProfile: true });
    expect(screen.getByText('1 combinação já existia e foi pulada.')).toBeInTheDocument();
    expect(screen.getByText('2 perfis fiscais copiados.')).toBeInTheDocument();
    expect(onChanged).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getAllByRole('button', { name: 'Fechar' }).pop()!);
    expect(onClose).toHaveBeenCalled();
  });

  it('perfil que faltou por falha é copiado de novo dali mesmo', async () => {
    createVariants.mockResolvedValue({ variantGroup: 'p1', created: made(3), skipped: [], fiscalProfiles: { copied: 1, missing: ['n1', 'n2'], skippedReason: null } });
    copyProfiles.mockResolvedValue({ copied: 2, missing: [] });
    await open();
    type('Cores', 'Azul');
    submit();
    expect(await screen.findByText(/2 variações estão sem perfil fiscal/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Copiar os perfis que faltam' }));
    expect(await screen.findByText('3 perfis fiscais copiados.')).toBeInTheDocument();
    expect(copyProfiles).toHaveBeenCalledWith('p1', 'u1');
    expect(screen.queryByText(/sem perfil fiscal/)).toBeNull();
  });

  it('origem sem perfil: diz o motivo e não oferece uma cópia que não teria o que copiar', async () => {
    createVariants.mockResolvedValue({ variantGroup: 'p1', created: made(1), skipped: [], fiscalProfiles: { copied: 0, missing: ['n0'], skippedReason: 'NO_SOURCE_PROFILE' } });
    await open();
    type('Cores', 'Azul');
    submit();
    expect(await screen.findByText(/não tem perfil fiscal para copiar/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Copiar os perfis que faltam' })).toBeNull();
  });

  it('recusa do servidor aparece na janela e as etiquetas continuam lá', async () => {
    createVariants.mockRejectedValue(Object.assign(new Error('Já existe um produto com o nome Esmalte Azul.'), { status: 400 }));
    const { onChanged } = await open();
    type('Cores', 'Azul');
    submit();
    expect(await screen.findByRole('alert')).toHaveTextContent('Já existe um produto com o nome Esmalte Azul.');
    expect(screen.getByRole('button', { name: 'Tirar Azul' })).toBeInTheDocument();
    expect(onChanged).not.toHaveBeenCalled();
  });

  it('sem etiqueta não chama o servidor; acima de 100 o botão trava', async () => {
    await open();
    submit();
    expect(screen.getByRole('status')).toHaveTextContent('Informe ao menos uma cor ou um tamanho.');
    type('Cores', Array.from({ length: 11 }, (_, i) => `c${i}`).join(','));
    type('Tamanhos', Array.from({ length: 10 }, (_, i) => `t${i}`).join(','));
    expect(screen.getByRole('status')).toHaveTextContent('São 110 combinações; o máximo por vez é 100.');
    expect(screen.getByRole('button', { name: 'Criar variações' })).toBeDisabled();
    expect(createVariants).not.toHaveBeenCalled();
  });

  it('mais de 20 etiquetas ou etiqueta longa: avisa no campo e não perde o que foi digitado', async () => {
    await open();
    type('Cores', 'x'.repeat(41));
    expect(screen.getByRole('alert')).toHaveTextContent('Cada cor ou tamanho pode ter até 40 caracteres.');
    expect(screen.getByRole('textbox', { name: 'Cores' })).toHaveValue('x'.repeat(41));
    type('Cores', Array.from({ length: 21 }, (_, i) => `c${i}`).join(','));
    expect(screen.getByRole('alert')).toHaveTextContent('São até 20 por lista.');
  });

  it('em inglês', async () => {
    await open('en');
    type('Colors', 'Blue');
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Will create 1 product.'));
  });
});
