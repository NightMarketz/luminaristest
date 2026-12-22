import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * Lote 2 (L9–L11, L13): guarda de fonte. Locale fixo 'pt-BR' não pode voltar nesses arquivos,
 * que agora seguem o idioma da tela. Moeda BRL continua fixa onde o negócio pede.
 */
const ROOT = path.resolve(__dirname, '..', '..');
const read = (rel: string) => readFileSync(path.join(ROOT, rel), 'utf8');

const arquivos = [
  'features/crm/components/Lead360Modal.tsx',
  'features/crm/components/LeadCard.tsx',
  'features/crm/components/Opp360Modal.tsx',
  'features/crm/components/OpportunityCard.tsx',
  'features/crm/components/analytics/CrmAnalyticsDashboard.tsx',
  'features/dashboard/category-views/finance/components/analytics/charts/BarLineAreaChart.tsx',
  'features/dashboard/category-views/finance/components/analytics/charts/PieDonutChart.tsx',
  'features/dashboard/category-views/finance/components/sales/PackageSaleValidity.tsx',
];

describe('L9–L11, L13 — sem locale fixo pt-BR (guarda de fonte)', () => {
  // Só a chamada literal ('pt-BR' como argumento) é proibida; a fallback `i18n?.language || 'pt-BR'` é permitida.
  it.each(arquivos)('%s não chama formatador com pt-BR literal', (arquivo) => {
    expect(read(arquivo)).not.toMatch(/\(\s*'pt-BR'/);
  });
});

describe('L11 — textos do seletor de período vêm do locale', () => {
  it('chaves analytics.chart_period existem em pt e en', () => {
    for (const lang of ['pt', 'en']) {
      const json = JSON.parse(read(`public/locales/${lang}/finance_view.json`)) as {
        analytics: { chart_period: Record<string, string> };
      };
      for (const k of ['label', 'day', 'week', 'month', 'quarter', 'year']) {
        expect(json.analytics.chart_period[k], `${lang} ${k}`).toBeTruthy();
      }
    }
  });
});
