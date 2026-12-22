import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';

// L26 (lote 4): o servidor manda a categoria em minúsculas (`services`, `sales`, chaves de tablePresetSuites em
// server/src/features/dynamicTables/domain/presets/index.ts). Este teste usa esse valor real e o JSON real de pt —
// não uma chave inventada — e confere o título que aparece na tela.
(globalThis as unknown as { React: typeof React }).React = React;

import ptCommon from '../../../../public/locales/pt/common.json';

type Json = string | { [k: string]: Json };
function lookup(path: string): string | undefined {
  let cur: Json | undefined = ptCommon as unknown as Json;
  for (const part of path.split('.')) {
    if (!cur || typeof cur === 'string') return undefined;
    cur = cur[part];
  }
  return typeof cur === 'string' ? cur : undefined;
}

// `t` real: resolve a chave no common.json de pt; sem chave, cai no defaultValue (comportamento do i18next).
vi.mock('next-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, opts?: { defaultValue?: string }) => {
      const hit = (globalThis as unknown as { __ptLookup: (p: string) => string | undefined }).__ptLookup(key);
      return hit ?? opts?.defaultValue ?? key;
    },
    i18n: { language: 'pt-BR' },
  }),
}));
(globalThis as unknown as { __ptLookup: typeof lookup }).__ptLookup = lookup;

const push = vi.fn();
const router = { push, replace: vi.fn() };
const auth = { user: { id: 'u-1' }, isLoading: false };
vi.mock('next/router', () => ({ useRouter: () => router }));
vi.mock('cookies-next', () => ({ getCookie: () => 'tok' }));
vi.mock('../../../../lib/context/AuthContext', () => ({ useAuth: () => auth }));

const getPresets = vi.fn();
const getPresetDetails = vi.fn();
vi.mock('../../../../lib/services/setup.service', () => ({
  SetupService: {
    getPresets: (...a: unknown[]) => getPresets(...a),
    getPresetDetails: (...a: unknown[]) => getPresetDetails(...a),
    createDashboard: vi.fn(),
  },
}));

// Valor exatamente como o servidor devolve: minúsculas.
const PRESETS_DO_SERVIDOR = [
  { category: 'services', key: 'beautySalon', name: 'Salão', description: 'salão de beleza' },
  { category: 'sales', key: 'crmModule', name: 'CRM', description: 'relacionamento com clientes' },
];

import QuickSetup from '../QuickSetup';
import TotalControlSetup from '../TotalControlSetup';

describe('Categorias da configuração inicial — valor real do servidor (L26)', () => {
  beforeEach(() => {
    push.mockReset();
    getPresets.mockResolvedValue(PRESETS_DO_SERVIDOR);
    getPresetDetails.mockResolvedValue({ tables: {}, moduleViews: [] });
  });

  it('QuickSetup mostra "Serviços" e "Vendas" para category services/sales', async () => {
    render(<QuickSetup />);
    expect(await screen.findByRole('heading', { name: 'Serviços' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Vendas' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'SERVICES' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'services' })).toBeNull();
  });

  it('TotalControlSetup mostra "Serviços" e "Vendas" para category services/sales', async () => {
    render(<TotalControlSetup />);
    expect(await screen.findByRole('heading', { name: 'Serviços' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Vendas' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'SALES' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'sales' })).toBeNull();
  });
});
