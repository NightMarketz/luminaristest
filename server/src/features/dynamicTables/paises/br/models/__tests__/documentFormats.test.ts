/**
 * Formatos de documento do Brasil (PAIS-NA-BORDA F4). Herda os vetores de BE-INCR-DFE F-DFE-17 → a e ADR-DFE §9.2
 * item 10 (unidade com CNPJ alfanumérico cadastra) e fixa as mensagens que o usuário lê.
 */
import { BR_DOCUMENT_FORMATS } from '../documentFormats';
import { createDocumentFormatRegistry } from '../../../../ports/DocumentFormatRegistry';
import { SchemaValidator } from '../../../../services/SchemaValidator';
import { proposalDataIssue, configureProposalDataCheck } from '../../../../services/proposalDataCheck';
import { tablePresetSuites, CoreSystemPreset } from '../../../../domain/presets';
import { composeModuleTables, MODULE_REGISTRY } from '../../../../domain/presets/modules/registry';
import { composeSuiteDefaultTables } from '../../../../domain/presets/modules/moduleSelection';
import * as textFieldPresets from '../../../../domain/presets/fields/text/TextPresets';
import type { ModuleKey } from '../../../../models/PresetModuleKeys';
import { unitsModule } from '../../../../domain/presets/modules/core/UnitsModule';
import { ValidationError } from '../../../../../../lib/errors';
import type { ITableSchema } from '../../../../models/DynamicTable.model';

const registry = createDocumentFormatRegistry(BR_DOCUMENT_FORMATS);
const validator = new SchemaValidator(registry);
const valid = (id: string, value: string) => registry.get(id)!.isValid(value);

describe('regras', () => {
  it('CNPJ alfanumérico e numérico: DV confere, máscara tolerada', () => {
    expect(['12ABC34501DE35', '12.ABC.345/01-DE35', '11222333000181'].map((v) => valid('cnpj', v))).toEqual([true, true, true]);
    expect(['12ABC34501DE36', '11222333000182', '11111111111111'].map((v) => valid('cnpj', v))).toEqual([false, false, false]);
  });

  it('CPF: DV confere', () => {
    expect(valid('cpf', '529.982.247-25')).toBe(true);
    expect(valid('cpf', '52998224726')).toBe(false);
  });

  it('telefone: 10 ou 11 dígitos', () => {
    expect(['(11) 9999-0000', '(11) 99999-0000'].map((v) => valid('phone', v))).toEqual([true, true]);
    expect(['999990000', '551199999000000'].map((v) => valid('phone', v))).toEqual([false, false]);
  });

  it('valor vazio passa nos três (quem decide é o required)', () => {
    expect(['cpf', 'cnpj', 'phone'].map((id) => valid(id, ''))).toEqual([true, true, true]);
  });

  it.each([
    ['cpf', 'CPF/CNPJ inválido. CPF deve ter 11 dígitos ou CNPJ deve ter 14 dígitos.'],
    ['cnpj', 'CNPJ inválido. Deve conter 14 posições: 12 letras ou números e 2 dígitos'],
    ['phone', 'Telefone inválido. Deve conter 10 ou 11 dígitos numéricos.'],
  ])('mensagem de %s', (id, message) => {
    expect(registry.get(id)!.message).toBe(message);
  });
});

describe('preset `units` — CNPJ alfanumérico cadastra', () => {
  const row = (cnpj: string) => validator.validateDataAgainstSchema({ name: 'Filial Centro', cnpj, type: 'Own' }, unitsModule.schema);

  it('aceita DV válido e recusa DV inválido', () => {
    expect(row('12ABC34501DE35').cnpj).toBe('12ABC34501DE35');
    expect(() => row('12ABC34501DE36')).toThrow(ValidationError);
  });
});

describe('presets do sistema', () => {
  const sources = {
    // Campos prontos de texto (`fields/`): é onde mora o `cpf`.
    fields: { text: { schema: { fields: Object.values(textFieldPresets) } } },
    core: CoreSystemPreset.tables,
    modules: composeModuleTables(Object.keys(MODULE_REGISTRY) as ModuleKey[]),
    ...Object.fromEntries(
      Object.entries(tablePresetSuites).flatMap(([category, suites]) =>
        Object.entries(suites).map(([name, suite]) => [`${category}/${name}`, composeSuiteDefaultTables(suite)]),
      ),
    ),
  };

  it('nenhuma definição lança com o registro do Brasil, e a varredura vê os três formatos', () => {
    const tables = Object.entries(sources).flatMap(([source, byName]) =>
      Object.entries(byName).map(([name, table]) => ({ id: `${source}/${name}`, schema: table.schema as unknown as ITableSchema })),
    );
    const formats = new Set(tables.flatMap((t) => t.schema.fields.map((f) => f.format)));
    expect(['cpf', 'cnpj', 'phone'].every((f) => formats.has(f))).toBe(true);
    const failed = tables.flatMap(({ id, schema }) => {
      try {
        validator.buildZodSchema(schema);
        return [];
      } catch (error) {
        return [`${id}: ${(error as Error).message}`];
      }
    });
    expect(failed).toEqual([]);
  });
});

describe('proposta do chat e dos funcionários de IA', () => {
  const schema = { fields: [{ name: 'doc', label: 'CNPJ', type: 'string', required: true, format: 'cnpj' }] };
  beforeAll(() => configureProposalDataCheck(validator));

  it('aceita CNPJ com letras e recusa dígito errado, sem repetir o valor', () => {
    expect(proposalDataIssue({ doc: '12ABC34501DE35' }, schema, false, 'Fornecedores')).toBeNull();
    const issue = proposalDataIssue({ doc: '12ABC34501DE36' }, schema, false, 'Fornecedores');
    expect(issue).toBe('Os dados não valem para a tabela "Fornecedores": confira doc.');
  });
});
