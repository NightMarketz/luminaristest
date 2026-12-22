import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

const root = process.cwd();
const readJson = (rel: string) => JSON.parse(fs.readFileSync(path.resolve(root, rel), 'utf8'));
const readSrc = (rel: string) => fs.readFileSync(path.resolve(root, rel), 'utf8');

const COMMON_KEYS = [
  'servicesViewAll',
  'dashboardViewLoading',
  'planningUntitled',
  'wizardCloseModal',
  'apiTimeoutMessage',
  'apiNetworkErrorMessage',
];
const CATEGORY_KEYS = ['SERVICES', 'SALES', 'Outros'];

describe('L22–L26: chaves em pt e en', () => {
  it('common.json tem as chaves novas nos dois idiomas, sem valor vazio', () => {
    const pt = readJson('public/locales/pt/common.json');
    const en = readJson('public/locales/en/common.json');
    for (const k of COMMON_KEYS) {
      expect(pt[k], `pt.${k}`).toBeTruthy();
      expect(en[k], `en.${k}`).toBeTruthy();
    }
    for (const k of CATEGORY_KEYS) {
      expect(pt.onboardingCategory[k], `pt.onboardingCategory.${k}`).toBeTruthy();
      expect(en.onboardingCategory[k], `en.onboardingCategory.${k}`).toBeTruthy();
    }
  });

  it('finance_view.json: analytics.no_data tem as mesmas chaves em pt e en', () => {
    const pt = readJson('public/locales/pt/finance_view.json').analytics.no_data;
    const en = readJson('public/locales/en/finance_view.json').analytics.no_data;
    expect(Object.keys(pt).sort()).toEqual(Object.keys(en).sort());
    for (const k of Object.keys(en)) expect(String(en[k]).trim(), k).not.toBe('');
  });

  it('as chaves de placeholder do no_data estão nos dois idiomas com as mesmas variáveis', () => {
    const pt = readJson('public/locales/pt/finance_view.json').analytics.no_data;
    const en = readJson('public/locales/en/finance_view.json').analytics.no_data;
    const vars = (s: string) => (s.match(/\{\{\w+\}\}/g) || []).sort().join(',');
    for (const k of Object.keys(pt)) expect(vars(en[k]), k).toBe(vars(pt[k]));
  });
});

describe('L22–L26: textos fixos removidos do código', () => {
  it('InternalServicesView não tem o link em português literal', () => {
    const src = readSrc('features/dashboard/category-views/services/InternalServicesView.tsx');
    expect(src).not.toContain('Ver todos os serviços (');
  });

  it('pages/dashboard não tem "Carregando..." como texto JSX fixo', () => {
    const src = readSrc('pages/dashboard/index.tsx');
    expect(src).not.toMatch(/>Carregando\.\.\.<\/div>/);
    expect(src).toContain("t('dashboardViewLoading'");
  });

  it('NoDataCard não tem texto de explicação solto fora de defaultValue', () => {
    const src = readSrc('features/dashboard/category-views/finance/components/common/NoDataCard.tsx');
    expect(src).not.toMatch(/explanation = '/);
    expect(src).not.toMatch(/details\.push\(`•/);
  });

  it('WizardModal não tem aria-label fixo em português', () => {
    const src = readSrc('components/ui/wizard/WizardModal.tsx');
    expect(src).not.toContain('aria-label="Fechar modal"');
  });

  it('usePlanningData não tem "(Sem título)" fixo no fluxo de exibição (só como padrão do parâmetro)', () => {
    const src = readSrc('features/dashboard/category-views/planning/hooks/usePlanningData.ts');
    expect(src).not.toMatch(/d\.name \|\| '\(Sem título\)'/);
    expect(src).toContain('untitledLabel');
  });

  it('categorias de QuickSetup e TotalControlSetup não exibem a chave crua', () => {
    for (const rel of ['features/interview/setup/QuickSetup.tsx', 'features/interview/setup/TotalControlSetup.tsx']) {
      const src = readSrc(rel);
      expect(src, rel).not.toMatch(/>\{category\}<\/h3>/);
      expect(src, rel).toContain('onboardingCategory.');
    }
  });
});
