/**
 * Guarda estrutural do estágio de aceitação (GOV-AUDITORIA-LACUNAS Sprint 2):
 * carrega `server/jest.config.js` e `.github/workflows/ci.yml` reais do disco para garantir:
 *   1. partição disjunta entre `unit`, `integration` e `acceptance` (sem execução duplicada);
 *   2. presença do job explícito `acceptance` no CI;
 *   3. acoplamento de `acceptance` em `server-coverage` (`COVERAGE_SHARDS: '8'`) e no agregador `server`.
 */
import { readFileSync } from 'fs';
import path from 'path';

interface JestProjectConfig {
  displayName: string;
  testMatch: string[];
  testPathIgnorePatterns: string[];
}

// eslint-disable-next-line @typescript-eslint/no-require-imports
const jestConfig = require('../../jest.config.js') as { projects: JestProjectConfig[] };
const ciYaml = readFileSync(path.resolve(__dirname, '../../../.github/workflows/ci.yml'), 'utf8');

function jobBlock(name: string): string {
  const lines = ciYaml.split(/\r?\n/);
  const start = lines.findIndex((l) => l === `  ${name}:`);
  if (start === -1) return '';
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((l) => l.trim() !== '' && !/^\s*#/.test(l) && l.search(/\S/) <= 2);
  return rest.slice(0, end === -1 ? rest.length : end).join('\n');
}

describe('estágio explícito de aceitação (Jest + CI)', () => {
  const unit = jestConfig.projects.find((p) => p.displayName === 'unit');
  const integration = jestConfig.projects.find((p) => p.displayName === 'integration');
  const acceptance = jestConfig.projects.find((p) => p.displayName === 'acceptance');

  it('jest.config.js declara os 3 projetos (unit, integration, acceptance) com partição disjunta', () => {
    expect(unit).toBeDefined();
    expect(integration).toBeDefined();
    expect(acceptance).toBeDefined();

    expect(acceptance!.testMatch).toEqual(
      expect.arrayContaining([
        '**/__tests__/**/*.acceptance.test.ts',
        '**/__tests__/**/*.e2e.integration.test.ts',
      ]),
    );

    const sampleAcceptance = '/repo/server/src/features/x/__tests__/flow.acceptance.test.ts';
    const sampleE2e = '/repo/server/src/__tests__/pacoteValidade.e2e.integration.test.ts';
    const sampleIntegration = '/repo/server/src/controllers/__tests__/foo.integration.test.ts';

    const ignoredBy = (proj: JestProjectConfig, target: string) =>
      proj.testPathIgnorePatterns.some((pat) => new RegExp(pat).test(target));

    expect(ignoredBy(unit!, sampleAcceptance)).toBe(true);
    expect(ignoredBy(unit!, sampleE2e)).toBe(true);
    expect(ignoredBy(integration!, sampleAcceptance)).toBe(true);
    expect(ignoredBy(integration!, sampleE2e)).toBe(true);
    expect(ignoredBy(integration!, sampleIntegration)).toBe(false);
    expect(ignoredBy(acceptance!, sampleAcceptance)).toBe(false);
    expect(ignoredBy(acceptance!, sampleE2e)).toBe(false);
  });

  it('ci.yml possui job acceptance separado, envia coverage-acceptance e soma 8 shards no server-coverage', () => {
    const acceptanceJob = jobBlock('acceptance');
    expect(acceptanceJob).toContain('name: Server – acceptance tests');
    expect(acceptanceJob).toContain('npx jest --selectProjects acceptance --runInBand --detectOpenHandles');
    expect(acceptanceJob).toContain('name: coverage-acceptance');

    const serverTestsJob = jobBlock('server-tests');
    const matrixShards = (serverTestsJob.match(/^\s+- \{ project: (unit|integration), shard:/gm) ?? []).length;
    expect(matrixShards).toBe(7);

    const coverageJob = jobBlock('server-coverage');
    expect(coverageJob).toMatch(/^\s+needs:\s*\[server-tests,\s*acceptance\]\s*$/m);
    expect(coverageJob).toMatch(/^\s+COVERAGE_SHARDS:\s*'8'\s*$/m);

    const aggregatorJob = jobBlock('server');
    expect(aggregatorJob).toMatch(
      /^\s+needs:\s*\[doc-only,\s*server-static,\s*server-tests,\s*acceptance,\s*server-coverage,\s*sast\]\s*$/m,
    );
  });
});

describe('faixa protegida do fast-track doc-only (ci.yml)', () => {
  const blocked = new RegExp(ciYaml.match(/BLOCKED_RE='([^']+)'/)![1]!);

  it.each([
    'AGENTS.md',
    'server/AGENTS.md',
    'REVIEW.md',
    'governance/regra.md',
    'docs/operating-manual/FILA-DE-PR-DOCS.md',
    'docs/observability/ALERTAS.md',
  ])('%s não entra em auto-merge', (file) => {
    expect(blocked.test(file)).toBe(true);
  });

  it('documento comum continua elegível, e arquivo que não é .md nunca é', () => {
    expect(blocked.test('docs/plano/nos/EXEMPLO.md')).toBe(false);
    expect(ciYaml).toContain('[ -z "${NON_DOC}${NON_MD}${BLOCKED}${REMOVED}" ]');
  });
});
