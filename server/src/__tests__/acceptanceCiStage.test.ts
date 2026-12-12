/**
 * Guarda estrutural do estágio de aceitação (GOV-AUDITORIA-LACUNAS Sprint 2):
 * carrega `server/jest.config.js` e `.github/workflows/ci.yml` reais do disco para garantir:
 *   1. partição disjunta entre `unit`, `integration` e `acceptance` (sem execução duplicada);
 *   2. presença do job explícito `acceptance` no CI;
 *   3. acoplamento de `acceptance` em `server-coverage` (`COVERAGE_SHARDS: '8'` no `env:` do workflow) e no agregador `server`.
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
    // Fonte única: COVERAGE_SHARDS vive no `env:` do workflow (lido por coverage-gate.js e diff-coverage.mjs);
    // o job não pode redefini-lo, senão duas fontes divergem.
    expect(ciYaml).toMatch(/^env:\r?\n(?:[ ]{2}.*\r?\n)*?[ ]{2}COVERAGE_SHARDS:\s*'8'\s*$/m);
    expect(coverageJob).not.toMatch(/COVERAGE_SHARDS:/);

    const aggregatorJob = jobBlock('server');
    expect(aggregatorJob).toMatch(
      /^\s+needs:\s*\[changes,\s*server-static,\s*server-tests,\s*acceptance,\s*server-coverage,\s*sast\]\s*$/m,
    );
  });
});

describe('ci.yml só lê e o detector de escopo fica no agregador (fail-closed do #1559)', () => {
  it('não tem nenhum efeito de merge nem escrita: sem gh pr, GH_TOKEN, ": write" ou mutation de fila', () => {
    expect(ciYaml).not.toMatch(/gh pr/);
    expect(ciYaml).not.toContain('GH_TOKEN');
    expect(ciYaml).not.toMatch(/:\s*['"]?write\b/);
    expect(ciYaml).not.toContain('enqueuePullRequest');
    expect(ciYaml).not.toContain('enablePullRequestAutoMerge');
    expect(ciYaml).not.toMatch(/gh\s+pr\s+merge/);
    expect(ciYaml).toMatch(/^permissions:\r?\n\s+contents: read\s*$/m);
  });

  it('o agregador server depende de changes', () => {
    const needs = /^\s+needs:\s*\[([^\]]*)\]\s*$/m.exec(jobBlock('server'));
    expect(needs).not.toBeNull();
    expect(needs![1].split(',').map((x) => x.trim())).toContain('changes');
  });

  it.each(['skill-governance', 'governance-presence', 'scripts-tests', 'zinc-guard', 'infra-lint'])(
    'o job leve %s existe e não ganha if: nem needs: no nível do job',
    (name) => {
      const block = jobBlock(name);
      expect(block).not.toBe('');
      expect(block).not.toMatch(/^ {4}if:/m);
      expect(block).not.toMatch(/^ {4}needs:/m);
    },
  );
});
