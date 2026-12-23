/**
 * PAIS-NA-BORDA F4 (`L-20261115-013846-5722`): o formato de documento vem do registro que a borda declara. O motor só
 * valida `email`, `url` e `custom`; formato que ninguém declara é recusado, na definição e na gravação.
 */
import { SchemaValidator } from '../SchemaValidator';
import { createDocumentFormatRegistry } from '../../ports/DocumentFormatRegistry';
import { ValidationError } from '../../../../lib/errors';
import type { ITableSchema } from '../../models/DynamicTable.model';

const schemaOf = (format: string | undefined, type = 'string') =>
  ({ fields: [{ name: 'doc', label: 'Documento', type, required: false, ...(format ? { format } : {}) }] }) as unknown as ITableSchema;

const rut = { id: 'rut', isValid: (v: string) => v === '12345678-5', message: 'RUT inválido.' };

function caught(run: () => unknown): ValidationError {
  try {
    run();
  } catch (error) {
    if (error instanceof ValidationError) return error;
    throw error;
  }
  throw new Error('nada foi lançado');
}

describe('formato declarado pela borda', () => {
  const validator = new SchemaValidator(createDocumentFormatRegistry([rut]));

  it('usa a regra e a mensagem do registro, sem o motor conhecer o formato', () => {
    expect(validator.validateDataAgainstSchema({ doc: '12345678-5' }, schemaOf('rut'))).toEqual({ doc: '12345678-5' });
    const error = caught(() => validator.validateDataAgainstSchema({ doc: '1-9' }, schemaOf('rut')));
    expect(error.details).toEqual({ doc: ['RUT inválido.'] });
  });
});

describe('formato que ninguém declara', () => {
  const validator = new SchemaValidator();

  it.each(['string', 'number'])('na definição (campo %s) lança UNKNOWN_FIELD_FORMAT com o nome do campo', (type) => {
    const error = caught(() => validator.buildZodSchema(schemaOf('rut', type)));
    expect(error.errorCode).toBe('UNKNOWN_FIELD_FORMAT');
    expect(error.statusCode).toBe(400);
    expect(error.message).toContain("campo 'Documento'");
    expect(Object.keys(error.details ?? {})).toEqual(['doc']);
  });

  it('na gravação o código não vira o erro genérico', () => {
    const error = caught(() => validator.validateDataAgainstSchema({ doc: 'x' }, schemaOf('rut')));
    expect(error.errorCode).toBe('UNKNOWN_FIELD_FORMAT');
  });

  it('o registro vazio (padrão) não conhece formato de país nenhum', () => {
    expect(caught(() => validator.buildZodSchema(schemaOf('cpf'))).errorCode).toBe('UNKNOWN_FIELD_FORMAT');
  });

  it('campo sem format segue sem validação de formato', () => {
    expect(validator.validateDataAgainstSchema({ doc: 'qualquer coisa' }, schemaOf(undefined))).toEqual({ doc: 'qualquer coisa' });
  });
});
