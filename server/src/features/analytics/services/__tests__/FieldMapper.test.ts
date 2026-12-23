import { mapConfigurationToProcessorParams, getProcessorKeyFromConfig } from '../FieldMapper';
import { registerTemplate } from '../../domain/core';
import type { AnalyticsConfiguration } from '../../models/AnalyticsConfiguration';

registerTemplate({ key: 'tpl-teste', processor: 'proc-teste', defaultParams: { limite: 5, groupBy: 'padrao', fixo: true } } as never);
const config = (over: Record<string, unknown>) => ({ templateKey: 'tpl-teste', fieldMapping: {}, ...over }) as unknown as AnalyticsConfiguration;

describe('FieldMapper', () => {
  it('params vence o padrão do template e fieldMapping vence params', () => {
    const out = mapConfigurationToProcessorParams(config({ params: { limite: 10, groupBy: 'param' }, fieldMapping: { groupBy: 'status' } }));
    expect(out).toEqual({ limite: 10, groupBy: 'status', fixo: true, fieldMapping: { groupBy: 'status' } });
  });

  it('leva options e labelMap, e campo ausente no mapeamento fica com o padrão', () => {
    const out = mapConfigurationToProcessorParams(config({ options: { labelMap: { a: 'A' } } }));
    expect(out).toMatchObject({ options: { labelMap: { a: 'A' } }, labelMap: { a: 'A' }, groupBy: 'padrao' });
  });

  it('devolve o processador do template e recusa template que não existe', () => {
    expect(getProcessorKeyFromConfig(config({}))).toBe('proc-teste');
    for (const fn of [getProcessorKeyFromConfig, mapConfigurationToProcessorParams]) {
      expect(() => fn(config({ templateKey: 'nao-existe' }))).toThrow("Template 'nao-existe' not found");
    }
  });
});
