import { SchemaValidator } from '../SchemaValidator';
import { ValidationError } from '../../../../lib/errors';
import type { ITableSchema } from '../../models/DynamicTable.model';

/**
 * CADASTRO-PRODUTO CP-0 (`L-20261223-032702-7b64`): o `new Date` não recusa dia que não existe, ele rola. Um campo de
 * data das tabelas dinâmicas aceitava `2027-02-30` e gravava 2 de março, em silêncio.
 * Esperado: dia que não existe → ValidationError no campo; o que já era aceito e o formato gravado não mudam.
 */
const schema = {
  fields: [
    { name: 'dueDate', label: 'Due', type: 'date', required: true },
    { name: 'nextActionAt', label: 'Next action', type: 'datetime', required: false },
  ],
} as unknown as ITableSchema;

const validator = new SchemaValidator();

function rejectedFields(data: Record<string, unknown>, isPartial = true): string[] | 'aceito' {
  try {
    validator.validateDataAgainstSchema(data, schema, isPartial);
    return 'aceito';
  } catch (e) {
    if (!(e instanceof ValidationError)) throw e;
    return Object.keys((e as unknown as { details?: Record<string, unknown> }).details ?? {});
  }
}

const parsed = (data: Record<string, unknown>) =>
  validator.validateDataAgainstSchema(data, schema, true) as Record<string, Date>;

describe('SchemaValidator — dia que não existe é recusado', () => {
  it.each(['2027-02-30', '2027-02-29', '2027-04-31', ' 2027-02-30 ', '2027-02-30T00:00:00.000Z', '2027-13-01', '2027-00-10'])(
    'date %s → ValidationError em dueDate',
    (value) => {
      expect(rejectedFields({ dueDate: value })).toEqual(['dueDate']);
    },
  );

  it.each(['2027-02-30T10:00:00.000Z', '2027-02-30T10:00:00-03:00', '2027-02-30'])(
    'datetime %s → ValidationError em nextActionAt',
    (value) => {
      expect(rejectedFields({ nextActionAt: value })).toEqual(['nextActionAt']);
    },
  );

  it('recusa também na criação, não só na edição parcial', () => {
    expect(rejectedFields({ dueDate: '2027-02-30' }, false)).toEqual(['dueDate']);
  });

  // Controles — iguais antes e depois.
  it('29/02 de ano bissexto e o último dia do ano seguem válidos, no mesmo formato gravado', () => {
    expect(parsed({ dueDate: '2028-02-29' }).dueDate.toISOString()).toBe('2028-02-29T00:00:00.000Z');
    expect(parsed({ dueDate: '2027-12-31' }).dueDate.toISOString()).toBe('2027-12-31T00:00:00.000Z');
  });

  it('valor que já vem gravado (instante ISO, Date e número) segue aceito', () => {
    const instante = '2027-03-02T00:00:00.000Z';
    expect(parsed({ dueDate: instante }).dueDate.toISOString()).toBe(instante);
    expect(parsed({ dueDate: new Date(instante) }).dueDate.toISOString()).toBe(instante);
    expect(parsed({ dueDate: Date.parse(instante) }).dueDate.toISOString()).toBe(instante);
  });

  it('o dia conferido é o escrito, não o do instante: 28/02 às 22h de Brasília já é março em UTC e passa', () => {
    expect(parsed({ nextActionAt: '2027-02-28T22:00:00-03:00' }).nextActionAt.toISOString()).toBe('2027-03-01T01:00:00.000Z');
  });

  it('null limpa o campo opcional, como hoje', () => {
    expect(parsed({ nextActionAt: null })).toEqual({ nextActionAt: null });
  });

  it('texto fora do formato AAAA-MM-DD segue como hoje', () => {
    expect(rejectedFields({ dueDate: '12/31/2026' })).toBe('aceito');
    expect(rejectedFields({ dueDate: 'amanhã' })).toEqual(['dueDate']);
  });

  it('data obrigatória ausente na criação segue recusada; na edição parcial segue opcional', () => {
    expect(rejectedFields({}, false)).toEqual(['dueDate']);
    expect(rejectedFields({})).toBe('aceito');
  });
});
