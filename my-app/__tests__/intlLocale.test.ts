import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';
import { intlLocale } from '../lib/utils/locale';

/** Teste-guarda (J18): o mapa idioma -> locale do estoque tem uma fonte só. */
describe('intlLocale', () => {
  it('mantém o mapeamento anterior', () => {
    expect(['en', 'pt', 'de', 'fr'].map(intlLocale)).toEqual(['en-US', 'pt-BR', 'de-DE', 'en-US']);
  });

  it.each(['components/InventoryHistoryTable.tsx', 'hooks/useInventoryLogic.tsx'])('%s não tem mapa próprio', (arquivo) => {
    const fonte = readFileSync(join(__dirname, '../features/dashboard/category-views/inventory', arquivo), 'utf8');
    expect(fonte).not.toContain('LOCALE_MAP');
    expect(fonte).toContain('intlLocale(i18n.language)');
  });
});
