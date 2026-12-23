import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * Lote 3: chaves novas de analytics (finance_view) existem em pt e en com o mesmo formato.
 * Sem a chave, a tela mostra o texto padrão em português no idioma inglês.
 */
const ROOT = path.resolve(__dirname, '..', '..');
const load = (lang: 'pt' | 'en') =>
  JSON.parse(readFileSync(path.join(ROOT, 'public', 'locales', lang, 'finance_view.json'), 'utf8')) as {
    analytics: Record<string, unknown>;
  };

/** Lista caminhos de folhas (ex.: analytics.period.today) de um objeto. */
function leaves(obj: unknown, prefix = ''): string[] {
  if (obj === null || typeof obj !== 'object') return [prefix];
  return Object.entries(obj as Record<string, unknown>).flatMap(([k, v]) =>
    leaves(v, prefix ? `${prefix}.${k}` : k),
  );
}

const BLOCOS = ['period', 'kpi_info', 'master_detail', 'sections', 'chart_period'] as const;

describe('Lote 3 — paridade de chaves finance_view (pt x en)', () => {
  it.each(BLOCOS)('bloco analytics.%s tem as mesmas chaves em pt e en', (bloco) => {
    const pt = leaves((load('pt').analytics as Record<string, unknown>)[bloco]).sort();
    const en = leaves((load('en').analytics as Record<string, unknown>)[bloco]).sort();
    expect(en).toEqual(pt);
    for (const chave of pt) {
      expect(chave.length, chave).toBeGreaterThan(0);
    }
  });

  it('valores vazios não existem em pt nem em en', () => {
    for (const lang of ['pt', 'en'] as const) {
      for (const bloco of BLOCOS) {
        for (const caminho of leaves((load(lang).analytics as Record<string, unknown>)[bloco])) {
          const valor = caminho
            .split('.')
            .reduce<unknown>((acc, k) => (acc as Record<string, unknown>)[k], load(lang).analytics[bloco]);
          expect(String(valor).trim(), `${lang} ${bloco}.${caminho}`).not.toBe('');
        }
      }
    }
  });
});
