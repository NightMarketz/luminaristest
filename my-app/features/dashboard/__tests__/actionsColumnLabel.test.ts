import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createInstance } from 'i18next';

/**
 * Teste-guarda — L-20261215-181814-b162: `actions` em `common.json` é um objeto (`actions.save` etc.), então
 * `t('actions')` no cabeçalho da coluna mostrava o erro de tradução. Resolve, no i18next com o `common.json` real,
 * a chave que cada tabela usa no rótulo da coluna.
 */
const TABLES = [
  'finance/components/expenses/ExpensesTable.tsx',
  'inventory/components/InventoryTable.tsx',
  'people/components/PeopleTable.tsx',
  'planning/components/PlanningTable.tsx',
  'products/components/ProductsTable.tsx',
  'services/components/ServicesTable.tsx',
  'shared/components/GenericTable.tsx',
];

async function commonT(lng: string) {
  const common = JSON.parse(readFileSync(path.resolve(__dirname, `../../../public/locales/${lng}/common.json`), 'utf8'));
  const i18n = createInstance();
  await i18n.init({ lng, ns: ['common'], defaultNS: 'common', resources: { [lng]: { common } } });
  return i18n.getFixedT(lng, 'common');
}

describe.each([['en', 'Actions'], ['pt', 'Ações']])('rótulo da coluna de ações (%s)', (lng, esperado) => {
  it.each(TABLES)('%s', async (table) => {
    const src = readFileSync(path.resolve(__dirname, '../category-views', table), 'utf8');
    const keys = [...src.matchAll(/\bt\('(actions[A-Za-z]*)'/g)].map((m) => m[1]);
    expect(keys).toHaveLength(1);

    const t = await commonT(lng);
    expect(t(keys[0])).toBe(esperado);
  });
});
