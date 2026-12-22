import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

const root = process.cwd();
const readJson = (rel: string) => JSON.parse(fs.readFileSync(path.resolve(root, rel), 'utf8'));
const readSrc = (rel: string) => fs.readFileSync(path.resolve(root, rel), 'utf8');

const flatKeys = (obj: Record<string, unknown>, prefix = ''): string[] =>
    Object.entries(obj).flatMap(([k, v]) =>
        v && typeof v === 'object' ? flatKeys(v as Record<string, unknown>, `${prefix}${k}.`) : [`${prefix}${k}`]
    );

describe('L16–L19: chaves de texto fixo existem em pt e en', () => {
    it('common.json: chaves dashboardGridError* em pt e en, sem valor vazio', () => {
        const pt = readJson('public/locales/pt/common.json');
        const en = readJson('public/locales/en/common.json');
        const keys = Object.keys(pt).filter(k => k.startsWith('dashboardGridError'));
        expect(keys.length).toBeGreaterThan(0);
        for (const k of keys) {
            expect(en[k], `en.${k}`).toBeTruthy();
            expect(pt[k]).toBeTruthy();
        }
        expect(Object.keys(en).filter(k => k.startsWith('dashboardGridError')).sort()).toEqual(keys.sort());
    });

    it('analytics.json: bloco widget em pt e en com as mesmas chaves', () => {
        const pt = readJson('public/locales/pt/analytics.json');
        const en = readJson('public/locales/en/analytics.json');
        expect(flatKeys(pt.widget).sort()).toEqual(flatKeys(en.widget).sort());
        expect(flatKeys(pt.widget).length).toBeGreaterThan(0);
    });

    it('finance_view.json: drill_down, period_options e empty_category em pt e en', () => {
        const pt = readJson('public/locales/pt/finance_view.json').analytics;
        const en = readJson('public/locales/en/finance_view.json').analytics;
        for (const block of ['drill_down', 'period_options', 'empty_category']) {
            expect(flatKeys(pt[block]).sort(), block).toEqual(flatKeys(en[block]).sort());
            for (const k of flatKeys(en[block])) {
                const [head, ...rest] = k.split('.');
                const value = rest.reduce((o: any, p) => o?.[p], en[head]);
                expect(String(value).trim(), `${block}.${k}`).not.toBe('');
            }
        }
    });
});

describe('L16–L19: textos fixos removidos do código', () => {
    it('dashboard-grid não tem mensagens de erro em português literais', () => {
        const src = readSrc('components/widgets/dashboard-grid/dashboard-grid.tsx');
        expect(src).not.toMatch(/setError\(\s*['"`]/);
    });

    it('AnalyticsWidget não tem textos fixos em português no JSX', () => {
        const src = readSrc('components/widgets/analytics/AnalyticsWidget.tsx');
        // Cada texto só pode aparecer como valor padrão de uma chamada t('analytics:widget.…')
        for (const txt of ['Buscando indicadores...', 'Carregando métricas disponíveis...', 'Voltar para Categorias', 'Escolha o indicador']) {
            const lines = src.split('\n').filter(l => l.includes(txt));
            expect(lines.length, txt).toBeGreaterThan(0);
            for (const line of lines) expect(line, txt).toContain("t('analytics:widget.");
        }
    });

    it('KpiDrillDownDrawer não tem textos fixos em português no JSX', () => {
        const src = readSrc('features/dashboard/category-views/finance/components/analytics/dashboard/KpiDrillDownDrawer.tsx');
        for (const txt of ['Fechar painel"', 'Carregando dados da tabela...</', 'Erro de Comunicação</', 'Página Anterior\n', 'Próxima Página\n']) {
            expect(src).not.toContain(txt);
        }
    });

    it('AnalyticsDashboard não tem opções de período nem estado vazio literais', () => {
        const src = readSrc('features/dashboard/category-views/finance/components/analytics/dashboard/AnalyticsDashboard.tsx');
        expect(src).not.toContain('>Hoje</option>');
        expect(src).not.toContain('Nenhum indicador disponível nesta categoria.</p>');
        expect(src).not.toMatch(/Intl\.NumberFormat\('pt-BR'/);
    });
});
