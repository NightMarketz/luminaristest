import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

(globalThis as unknown as { React: typeof React }).React = React;
import { render, screen, fireEvent } from '@testing-library/react';
import SalesCreateModal from '../SalesCreateModal';
import { salesService } from '@/lib/services/sales.service';
import ptFinance from '../../../../../../../public/locales/pt/finance_view.json';

// Só a recusa do produto vencido sai do catálogo pt; o resto da tela usa o texto padrão do componente.
vi.mock('next-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, fallback?: string | Record<string, unknown>) => {
      if (key !== 'finance_view:sales.items.expired_error') return typeof fallback === 'string' ? fallback : key;
      const values = fallback as Record<string, unknown>;
      return ptFinance.sales.items.expired_error.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(values[name]));
    },
    i18n: { language: 'pt' },
  }),
}));
vi.mock('@/features/dashboard/components/forms/RelationSelector', () => ({
  default: ({ name, value, onChange }: { name: string; value: string; onChange: (n: string, v: string) => void }) => (
    <input aria-label={name} value={value} onChange={e => onChange(name, e.target.value)} />
  ),
}));
vi.mock('@/lib/context/CurrencyContext', () => ({ useFormatCurrency: () => (v: number) => String(v) }));
vi.mock('@/lib/notifications/notify', () => ({ notify: vi.fn() }));
vi.mock('../../../hooks/sales/usePackageCatalog', () => ({ usePackageCatalog: () => ({}) }));
vi.mock('../../../hooks/sales/useServicePriceIndex', () => ({ useServicePriceIndex: () => ({}) }));
vi.mock('../../../hooks/sales/useValidityNotice', () => ({ useValidityNotice: () => ({ state: { status: 'idle' }, reload: () => {} }) }));
vi.mock('@/lib/services/sales.service', async (original) => ({
  ...(await original<typeof import('@/lib/services/sales.service')>()),
  salesService: { createSale: vi.fn() },
}));

const table = (id: string, relations: [string, string][]) =>
  ({ id, name: id, schema: { fields: relations.map(([name, targetTable]) => ({ name, label: name, type: 'relation', relation: { targetTable } })) } }) as never;

function sellProduct() {
  render(
    <SalesCreateModal
      isOpen
      onClose={vi.fn()}
      onCreated={vi.fn()}
      salesTable={table('sales', [['unitId', 'units'], ['customerId', 'customers']])}
      saleItemsTable={table('saleItems', [['productId', 'products'], ['serviceId', 'services'], ['packageId', 'packages']])}
      stockIndex={{ 'p1|u1': { stock: 4, reserved: 0, salePrice: 10 } }}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Produtos' }));
  fireEvent.change(screen.getByLabelText('unitId'), { target: { value: 'u1' } });
  fireEvent.change(screen.getByLabelText('customerId'), { target: { value: 'c1' } });
  fireEvent.click(screen.getByRole('button', { name: 'Próximo' }));
  fireEvent.click(screen.getAllByRole('button', { name: /Adicionar produto/ })[0]);
  fireEvent.change(screen.getByLabelText('productId'), { target: { value: 'p1' } });
  fireEvent.click(screen.getByRole('button', { name: 'Finalizar Venda' }));
}
const refuse = (error: object) => vi.mocked(salesService.createSale).mockRejectedValue(Object.assign(new Error('PRODUCT_EXPIRED: p1'), { status: 400 }, error));

describe('Nova venda: recusa do servidor por produto vencido (CP-11)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('a tela diz qual produto venceu e quando, no texto traduzido, e não a mensagem crua', async () => {
    refuse({ code: 'PRODUCT_EXPIRED', details: { productName: 'Tinta', nextExpiryDate: '2027-01-31T00:00:00.000Z' } });
    sellProduct();
    expect(await screen.findByText(/Produto vencido em 31\/01\/2027 nesta unidade: Tinta\./)).toBeInTheDocument();
    expect(screen.queryByText(/PRODUCT_EXPIRED/)).toBeNull();
  });

  it('outra recusa aparece como o servidor a escreveu', async () => {
    refuse({ code: 'OUTRO', message: 'Estoque insuficiente' });
    sellProduct();
    expect(await screen.findByText(/Estoque insuficiente/)).toBeInTheDocument();
  });
});
