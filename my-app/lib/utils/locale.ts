/** Idioma da interface -> locale do `Intl` (número e data). Fonte única. */
const LOCALE_MAP: Record<string, string> = { en: 'en-US', pt: 'pt-BR', de: 'de-DE' };

export function intlLocale(language: string): string {
  return LOCALE_MAP[language] || 'en-US';
}
