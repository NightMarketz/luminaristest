import { describe, it, expect } from 'vitest';
import { createInstance } from 'i18next';
import pt from '../../../../../public/locales/pt/cadastro_import.json';
import en from '../../../../../public/locales/en/cadastro_import.json';

describe('textos da importação', () => {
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
