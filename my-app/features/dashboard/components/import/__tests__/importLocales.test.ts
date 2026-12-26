import { describe, it, expect } from 'vitest';
import { createInstance } from 'i18next';
import pt from '../../../../../public/locales/pt/cadastro_import.json';
import en from '../../../../../public/locales/en/cadastro_import.json';

const keys = (node: unknown, prefix = ''): string[] => (typeof node === 'string' ? [prefix]
  : Object.entries(node as Record<string, unknown>).flatMap(([k, v]) => keys(v, prefix ? `${prefix}.${k}` : k)));

describe('textos da importação', () => {
  it('pt e en têm as mesmas chaves', () => {
    expect(keys(en).sort()).toEqual(keys(pt).sort());
  });

  it.each(['preview.left_out', 'preview.stock_confirm', 'result.stock_done', 'result.stock_left_out', 'result.stock_undone'])(
    'estoque: %s tem singular e plural nas duas línguas', async (key) => {
      for (const [lng, texts] of [['pt', pt], ['en', en]] as const) {
        const i18n = createInstance();
        await i18n.init({ lng, resources: { [lng]: { cadastro_import: texts } }, ns: ['cadastro_import'] });
        const one = i18n.t(`cadastro_import:${key}`, { count: 1, total: 'x', date: 'y' });
        const two = i18n.t(`cadastro_import:${key}`, { count: 2, total: 'x', date: 'y' });
        expect(one.replace('1', 'N')).not.toBe(two.replace('2', 'N'));
      }
    });

  it.each([
    ['pt', pt, 'Importar 1 linha', 'Importar 2 linhas'],
    ['en', en, 'Import 1 row', 'Import 2 rows'],
  ])('%s: o botão concorda com a quantidade', async (lng, texts, one, many) => {
    const i18n = createInstance();
    await i18n.init({ lng, resources: { [lng]: { cadastro_import: texts } }, ns: ['cadastro_import'] });
    expect(i18n.t('cadastro_import:preview.import', { count: 1 })).toBe(one);
    expect(i18n.t('cadastro_import:preview.import', { count: 2 })).toBe(many);
  });
});
