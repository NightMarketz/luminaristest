/**
 * Formatos de documento de um campo de texto das tabelas dinâmicas (ADR-PAIS-NA-BORDA §5, F4). O motor conhece só
 * `email`, `url` e `custom`; o resto é declarado pela borda de cada país e ligado na factory.
 */
export interface DocumentFormat {
  id: string;
  isValid(value: string): boolean;
  message: string;
}

export interface DocumentFormatRegistry {
  get(id: string): DocumentFormat | undefined;
}

/** Formatos que o próprio motor valida: a borda não pode redeclarar. */
export const ENGINE_FORMATS: readonly string[] = ['email', 'url', 'custom'];

/** Monta o registro na subida; id repetido ou reservado lança, para nenhum formato ser sobrescrito em silêncio. */
export function createDocumentFormatRegistry(formats: readonly DocumentFormat[]): DocumentFormatRegistry {
  const byId = new Map<string, DocumentFormat>();
  for (const format of formats) {
    if (ENGINE_FORMATS.includes(format.id)) throw new Error(`Formato de documento reservado pelo motor: '${format.id}'.`);
    if (byId.has(format.id)) throw new Error(`Formato de documento repetido no registro: '${format.id}'.`);
    byId.set(format.id, format);
  }
  return { get: (id) => byId.get(id) };
}
