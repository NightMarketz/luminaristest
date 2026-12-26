import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';

(globalThis as unknown as { React: typeof React }).React = React;
import { render, cleanup, screen, within } from '@testing-library/react';
import { FilterGroup } from '../components/FilterGroup';
import { ProductFilterBar } from '../../products/ProductFilterBar';
import { ServiceFilterBar } from '../../services/ServiceFilterBar';
import { PlanningFilterBar } from '../../planning/components/PlanningFilterBar';
import { InventoryFilterBar } from '../../inventory/components/InventoryFilterBar';
import { SalesFilterBar } from '../../finance/components/sales/SalesFilterBar';
import { ExpensesFilterBar } from '../../finance/components/expenses/ExpensesFilterBar';
import { PeopleFilterBar } from '../../people/components/PeopleFilterBar';
import { KanbanFilterBar } from '../../kanban/KanbanFilterBar';
import pt from '../../../../../public/locales/pt/database.json';

/** Rótulo à vista não basta: o campo precisa ter esse nome para o leitor de tela, em todas as barras de filtro. */
vi.mock('next-i18next', () => ({
  useTranslation: () => ({
    i18n: { language: 'pt-BR' },
    t: (key: string, def?: unknown) => {
      const nome = /^database:fields\.(\w+)$/.exec(key)?.[1];
      const traduzido = nome && (pt.fields as Record<string, string>)[nome];
      return traduzido || (typeof def === 'string' ? def : key);
    },
  }),
}));

vi.mock('@/lib/context/CurrencyContext', () => ({ useFormatCurrency: () => (v: number) => String(v), useCurrency: () => ({ formatCurrency: (v: number) => String(v), format: (v: number) => String(v) }) }));

afterEach(() => cleanup());

const nada = () => {};
const schema = { fields: [{ name: 'name', label: 'Name', type: 'string' }, { name: 'brand', label: 'Brand', type: 'string' }, { name: 'nextExpiryDate', label: 'Next Expiry Date', type: 'date' }, { name: 'campoDoDono', label: 'Tom do frasco', type: 'string' }] };
const linha = [{ id: '1', data: { name: 'A', category: 'Cabelo', brand: 'X' } }];
const contas = { eventCounts: { scheduled: 0, completed: 0, noShow: 0, cancelled: 0 }, totalEvents: 0, stats: { total: 0, active: 0, inactive: 0, done: 0, inProgress: 0 }, periodLabels: {}, totalRecords: 0, totalAmount: 0 };
const unidade = [{ id: 'u1', data: { name: 'Centro' } }];

/** As telas passam tipos próprios; aqui só interessa o que a barra desenha. */
const barras: Array<[string, React.ComponentType<Record<string, unknown>>, Record<string, unknown>]> = [
  ['produtos', ProductFilterBar as never, { products: linha, schema, categories: ['Cabelo'], brands: ['X'], statusFilter: 'active', categoryFilter: '', brandFilter: '', usageTypeFilter: '' }],
  ['serviços', ServiceFilterBar as never, { services: linha, schema, categories: ['Cabelo'], statusFilter: 'all', categoryFilter: '' }],
  ['planejamento', PlanningFilterBar as never, { records: linha, schema }],
  ['estoque', InventoryFilterBar as never, { activeTab: 'stock', products: linha, units: unidade, unitFilter: '', setUnitFilter: nada, setSortConfig: nada, expiryFilter: '', setExpiryFilter: nada }],
  ['movimentações', InventoryFilterBar as never, { activeTab: 'movements', movementsQuery: '', setMovementsQuery: nada, movementsTypeFilter: '', setMovementsTypeFilter: nada }],
  ['vendas', SalesFilterBar as never, { statusFilter: '', periodFilter: 'all' }],
  ['despesas', ExpensesFilterBar as never, { records: linha, categoryOptions: ['Aluguel'], categoryFilter: '', periodFilter: 'all' }],
  ['pessoas', PeopleFilterBar as never, { people: linha, statusFilter: 'all' }],
  ['quadro', KanbanFilterBar as never, { tasks: linha, priorityFilter: '' }],
];

describe('barras de filtro: todo campo tem nome', () => {
  it.each(barras)('%s', (_nome, Barra, props) => {
    const { container } = render(<Barra isOpen query="" setQuery={nada} sortConfig={null} setSortConfig={nada} {...contas} {...props} />);
    const campos = [...container.querySelectorAll('input, select')];
    expect(campos.length).toBeGreaterThan(0);
    const semNome = campos.filter((c) => !c.getAttribute('aria-label') && !(c as HTMLInputElement).labels?.length);
    expect(semNome.map((c) => c.outerHTML.slice(0, 90))).toEqual([]);
  });
});

describe('FilterGroup', () => {
  it('campo único: o rótulo é dele, e o id que ele já tem fica', () => {
    render(<><FilterGroup label="Busca"><input /></FilterGroup><FilterGroup label="Marca"><select id="marca" /></FilterGroup></>);
    expect(screen.getByRole('textbox', { name: 'Busca' })).toBeTruthy();
    expect(screen.getByRole('combobox', { name: 'Marca' }).id).toBe('marca');
  });

  it('fileira de botões: o rótulo dá nome ao grupo', () => {
    render(<FilterGroup label="Período"><button>Hoje</button><button>Mês</button></FilterGroup>);
    expect(within(screen.getByRole('group', { name: 'Período' })).getAllByRole('button')).toHaveLength(2);
  });
});

describe('ordenar por', () => {
  it.each([['produtos', ProductFilterBar as never], ['serviços', ServiceFilterBar as never], ['planejamento', PlanningFilterBar as never]] as Array<[string, React.ComponentType<Record<string, unknown>>]>)(
    '%s: os nomes dos campos saem no idioma do app, como no cabeçalho da tabela', (_nome, Barra) => {
      render(<Barra isOpen query="" setQuery={nada} setSortConfig={nada} sortConfig={null} {...contas} products={linha} services={linha} records={linha} categories={[]} brands={[]} schema={schema} />);
      const nomes = within(screen.getByRole('combobox', { name: 'Sort by' })).getAllByRole('option').map((o) => o.textContent);
      expect(nomes.slice(1)).toEqual(['Nome', 'Marca', 'Próximo vencimento', 'Tom do frasco']);
    });
});
