import { validateAnalyticsDefinition } from '../AnalyticsDefinitionValidator';
import type { ITableSchema } from '@/features/dynamicTables/models/DynamicTable.model';

const schemas = new Map<string, ITableSchema>([['sales', { fields: [] } as unknown as ITableSchema]]);
const pipeline = { source: { kind: 'presetTable', key: '@@PRESET_TABLE_KEY::sales' }, measures: [{ type: 'count', as: 'n' }] };
const validate = (def: unknown) => validateAnalyticsDefinition(def as Parameters<typeof validateAnalyticsDefinition>[0], schemas);

describe('validateAnalyticsDefinition', () => {
  it('aceita uma definição completa sobre uma tabela que existe', () => {
    expect(validate({ key: 'k', title: 't', pipeline })).toEqual({ valid: true, errors: [] });
  });

  it.each([
    ['vazia', undefined, 'Definition is empty'],
    ['sem key', { title: 't', pipeline }, 'Missing key or title'],
    ['sem título', { key: 'k', pipeline }, 'Missing key or title'],
    ['sem pipeline', { key: 'k', title: 't' }, 'Missing pipeline'],
    ['com pipeline que não é objeto', { key: 'k', title: 't', pipeline: 'x' }, 'Pipeline must be an object'],
    ['sem fonte', { key: 'k', title: 't', pipeline: { measures: pipeline.measures } }, 'Pipeline must have a source'],
    ['sem medida', { key: 'k', title: 't', pipeline: { ...pipeline, measures: [] } }, 'Pipeline must have at least one measure'],
    ['com tabela inexistente', { key: 'k', title: 't', pipeline: { ...pipeline, source: { kind: 'presetTable', key: '@@PRESET_TABLE_KEY::nada' } } }, "Source table 'nada' not found"],
    ['com id de tabela inexistente', { key: 'k', title: 't', pipeline: { ...pipeline, source: { kind: 'tableId', id: 'x' } } }, "Table with ID 'x' not found"],
    ['com medida que não compila', { key: 'k', title: 't', pipeline: { ...pipeline, measures: [{ type: 'sum' }] } }, 'sum measure requires field'],
  ])('recusa definição %s', (_caso, def, erro) => {
    const result = validate(def);
    expect(result.valid).toBe(false);
    expect(result.errors).toContain(erro);
  });
});
