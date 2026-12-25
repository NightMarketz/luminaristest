import { createDocumentFormatRegistry, type DocumentFormat } from '../DocumentFormatRegistry';

const format = (id: string): DocumentFormat => ({ id, isValid: () => true, message: id });

describe('createDocumentFormatRegistry', () => {
  it('entrega o formato declarado e undefined para o que ninguém declarou', () => {
    const rut = format('rut');
    const registry = createDocumentFormatRegistry([rut]);
    expect(registry.get('rut')).toBe(rut);
    expect(registry.get('nif')).toBeUndefined();
  });

  it('id repetido lança (nada é sobrescrito em silêncio)', () => {
    expect(() => createDocumentFormatRegistry([format('rut'), format('rut')])).toThrow("repetido no registro: 'rut'");
  });

  it.each(['email', 'url', 'custom'])('id reservado pelo motor (%s) lança', (id) => {
    expect(() => createDocumentFormatRegistry([format(id)])).toThrow('reservado pelo motor');
  });
});
