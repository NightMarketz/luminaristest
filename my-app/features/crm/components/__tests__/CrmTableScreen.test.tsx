import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { CrmTableScreen } from '../CrmTableScreen';

(globalThis as unknown as { React: typeof React }).React = React;

const mocks = vi.hoisted(() => ({ getTables: vi.fn(), view: vi.fn() }));
vi.mock('next-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('next/dynamic', () => ({
  default: () => (props: Record<string, unknown>) => { mocks.view(props); return <div data-testid="tabela" />; },
}));
vi.mock('../../../../lib/services/dynamic-table.service', () => ({ DynamicTableService: { getTables: mocks.getTables } }));

const screenFor = (internalName: 'crmContacts' | 'crmAccounts' | 'leadProposals' = 'crmContacts') =>
  render(<CrmTableScreen internalName={internalName} titleKey="titulo" descriptionKey="descricao" />);

beforeEach(() => { cleanup(); mocks.getTables.mockReset(); mocks.view.mockReset(); });

describe('CrmTableScreen', () => {
  it('entrega à tabela padrão só a tabela do nome interno, com filtros e ações em lote', async () => {
    const alvo = { id: 't2', internalName: 'crmContacts' };
    mocks.getTables.mockResolvedValue({ data: [{ id: 't1', internalName: 'crmAccounts' }, alvo] });
    screenFor();
    expect(screen.getByText('common.loading')).toBeInTheDocument();
    await screen.findByTestId('tabela');
    expect(mocks.view.mock.lastCall?.[0]).toMatchObject({
      tables: [alvo], title: 'titulo', description: 'descricao',
      enableOwnerFilter: true, enableSavedViews: true, enableBulkActions: true,
    });
  });

  it('sem nome interno, acha pelo nome legível', async () => {
    const alvo = { id: 't3', name: 'CRM Accounts' };
    mocks.getTables.mockResolvedValue({ data: [alvo] });
    screenFor('crmAccounts');
    await screen.findByTestId('tabela');
    expect(mocks.view.mock.lastCall?.[0]).toMatchObject({ tables: [alvo] });
  });

  it.each([
    ['crmContacts', 'contacts.empty'],
    ['crmAccounts', 'accounts.empty'],
    ['leadProposals', 'proposals.empty'],
  ] as const)('%s não instalada mostra o vazio próprio, não a primeira tabela', async (name, key) => {
    mocks.getTables.mockResolvedValue({ data: [{ id: 't9', internalName: 'outra' }] });
    screenFor(name);
    expect(await screen.findByText(key)).toBeInTheDocument();
    expect(screen.queryByTestId('tabela')).toBeNull();
  });

  it('mostra o erro da carga', async () => {
    mocks.getTables.mockRejectedValue(new Error('sem rede'));
    screenFor();
    expect(await screen.findByText('sem rede')).toBeInTheDocument();
  });
});
