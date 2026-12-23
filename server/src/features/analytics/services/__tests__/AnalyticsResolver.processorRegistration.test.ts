/**
 * L-20261128-061244-2306 — os processadores de KPI e os dinâmicos se registram pelos imports de efeito colateral do
 * `AnalyticsResolver`. Importar só o resolver tem de deixar no registro tudo o que os dois módulos registram.
 */
// Factory e AnalyticsService ficam de fora: o registro tem de vir das linhas de import do resolver.
jest.mock('@/lib/factory', () => ({ getFactory: jest.fn() }));
jest.mock('../AnalyticsService', () => ({ analyticsService: {} }));

/** Chaves registradas depois de importar `modulePath` num registro novo. */
function registeredAfterImporting(modulePath: string): string[] {
  let keys: string[] = [];
  jest.isolateModules(() => {
    require(modulePath);
    keys = (require('../../domain/core') as typeof import('../../domain/core')).getRegisteredProcessors();
  });
  return keys;
}

describe('AnalyticsResolver — registro dos processadores por import', () => {
  const fromResolver = registeredAfterImporting('../AnalyticsResolver');

  it.each(['../../domain/kpis', '../../domain/dynamic'])('registra tudo o que %s registra', (modulePath) => {
    const expected = registeredAfterImporting(modulePath);
    expect(expected.length).toBeGreaterThan(0);
    expect(fromResolver).toEqual(expect.arrayContaining(expected));
  });
});
