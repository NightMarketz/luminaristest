import { readdirSync, readFileSync } from 'fs';
import path from 'path';
import ts from 'typescript';

/**
 * BE-INCR-PAIS-NA-BORDA-F2 item 21 — lista FECHADA dos arquivos de produção que ainda escrevem `'BRL'` ou
 * `'America/Sao_Paulo'` à mão. Quem tem escopo lê `scope.baseCurrencyCode` / `scope.timeZone`; quem precisa de um
 * escopo pede ao `resolveAccountingScopeInternal`, o único lugar que os atribui.
 *
 * Arquivo novo com o literal reprova. Arquivo que perdeu o literal também reprova, para a lista só encolher.
 * Olha só literal de string inteiro (AST): comentário e frase que cita o valor não contam.
 */
const LITERAIS = new Set(['BRL', 'America/Sao_Paulo']);
const SRC = path.resolve(__dirname, '../../../..');
const PRESETS = 'features/dynamicTables/domain/presets/modules';

const PERMITIDOS: readonly string[] = [
  // O tipo do escopo e quem o monta.
  'features/platform/models/AccountingScope.ts',
  'features/platform/models/resolveAccountingScopeInternal.ts',
  // Lista de moedas do CRM e o que a espelha na borda HTTP.
  'features/crm/models/currencies.ts',
  'features/crm/dtos/CrmReportDto.ts',
  'features/crm/services/CrmReportService.ts',
  'features/users/dtos/UserDto.ts',
  // Presets de DynamicTable: dado que o usuário edita.
  `${PRESETS}/core/LeadProposalsModule.ts`,
  `${PRESETS}/core/LeadsModule.ts`,
  `${PRESETS}/crm/OpportunitiesModule.ts`,
  `${PRESETS}/finance/ExpensesModule.ts`,
  `${PRESETS}/finance/SalesItemsMixed.ts`,
  `${PRESETS}/finance/SalesModule.ts`,
  // PTAX e agenda: a instância brasileira.
  'features/fx/models/ptax.ts',
  'features/scheduling/paises/br/models/timeZone.ts',
  // Sem escopo contábil no ponto de uso: padrão de exibição, cota ou relógio próprio.
  'features/analytics/domain/dynamic/templates/MultiTableCalculationTemplate.ts',
  'features/analytics/domain/kpis/cost/CostKpiProcessor.ts',
  'features/analytics/domain/kpis/cost/ProductCostKpiProcessor.ts',
  'features/legalParameters/models/hoje.ts',
  'features/teammates/services/LlmBudgetService.ts',
  'lib/mpReleaseReport.ts',
  // Texto de aviso em reais sobre limite de lei brasileira (Lei 11.638/2007).
  'features/accounting/services/CompanyFiscalProfileService.ts',
];

function arquivosDeProducao(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.isDirectory()) return ['__tests__', '__fixtures__', 'test'].includes(e.name) ? [] : arquivosDeProducao(path.join(dir, e.name));
    return e.name.endsWith('.ts') && !/\.(test|spec|d)\.ts$/.test(e.name) ? [path.join(dir, e.name)] : [];
  });
}

function temLiteral(codigo: string): boolean {
  const visita = (no: ts.Node): boolean =>
    (ts.isStringLiteralLike(no) && LITERAIS.has(no.text)) || (ts.forEachChild(no, visita) ?? false);
  return visita(ts.createSourceFile('x.ts', codigo, ts.ScriptTarget.Latest));
}

describe('literais de moeda e fuso (PAIS-NA-BORDA F2 item 21)', () => {
  it('o detector pega literal de string e de tipo, e ignora comentário e frase', () => {
    expect(temLiteral("const a = { currency: 'BRL' };")).toBe(true);
    expect(temLiteral('type T = "America/Sao_Paulo";')).toBe(true);
    expect(temLiteral('f(`America/Sao_Paulo`);')).toBe(true);
    expect(temLiteral("// 'BRL'\nconst a = 'valor em BRL';")).toBe(false);
  });

  it('só os arquivos da lista escrevem o literal, e todos os da lista ainda o escrevem', () => {
    const achados = arquivosDeProducao(SRC)
      .filter((f) => temLiteral(readFileSync(f, 'utf8')))
      .map((f) => path.relative(SRC, f).split(path.sep).join('/'));
    expect(achados.sort()).toEqual([...PERMITIDOS].sort());
  });
});
