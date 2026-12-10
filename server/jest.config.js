/** @type {import('jest').Config} */

// @swc/jest só transpila (sem type-check), como o ts-jest com isolatedModules fazia — mas em Rust, o que
// importa no Stryker: cada worker reciclado (maxTestRunnerReuse) re-transpila tudo. O type-check dos testes
// continua sendo o passo `tsc --noEmit -p tsconfig.test.json` do CI — NÃO remova aquele passo.
// @swc/core fixo em 1.16.2: a partir de 1.16.12 o addon nativo recusa carregar quando um ancestral do
// cache (%LOCALAPPDATA%\swc) concede escrita a um SID de AppContainer — caso desta máquina (14/10).
// Alias (@/…) e afins resolvem pelo moduleNameMapper abaixo, não pelo `paths` do tsconfig.
const swc = (syntax) => [
    '@swc/jest',
    {
        jsc: { parser: { syntax }, target: 'es2020' },
        module: { type: 'commonjs' },
        sourceMaps: 'inline',
    },
];

// Shared config for both projects. Tests are split by Jest "projects":
//   - unit:        fast, no DB. Everything except *.integration.test.ts and *.acceptance.test.ts.
//   - integration: hits the real SQLite test DB. Run --runInBand so files never race on the file.
//   - acceptance:  end-to-end HTTP + real SQLite acceptance scenarios (*.acceptance.test.ts, *.e2e.integration.test.ts).
// Convention: name any test that touches the DB / HTTP stack `*.integration.test.ts` (or `*.acceptance.test.ts` for DoR acceptance criteria).
const base = {
    testEnvironment: 'node',
    setupFiles: ['<rootDir>/test/jest.setupEnv.ts'],
    moduleNameMapper: {
        '^@/(.*)$': '<rootDir>/src/$1',
        '^@server/(.*)$': '<rootDir>/src/$1',
        '^@test/(.*)$': '<rootDir>/test/$1',
        '^generated/(.*)$': '<rootDir>/generated/$1',
        // ESM-only package pulled in at import time by lib/pdf.ts (ReceiptService); no test renders
        // a PDF, so stub the module instead of transforming the whole puppeteer tree.
        '^puppeteer$': '<rootDir>/test/mocks/puppeteer.ts',
    },
    transform: {
        '^.+\\.tsx?$': swc('typescript'),
        // ESM-only deps (uuid v13) ship no CJS build; swc down-compiles them.
        '^.+\\.jsx?$': swc('ecmascript'),
    },
    // Default ignores all of node_modules; the negative lookahead lets the ESM deps above through.
    transformIgnorePatterns: ['/node_modules/(?!(uuid|@qdrant/js-client-rest)/)'],
};

// Suíte inteira só no CI ou com FULL_SUITE=1 (dono, 03/11: "isso pesa o pc demais"); regra em scripts/test-scope-guard.cjs.
require('../scripts/test-scope-guard.cjs').guardFullSuite('jest');

module.exports = {
    // Sem teto, o jest abre núcleos−1 workers (15 nesta máquina, ~700 MB cada): duas sessões testando juntas
    // esgotam 31 GB e travam o PC (medido 29/10). 25% = 4 workers aqui; no CI (2–4 núcleos) dá 1. Integração já é --runInBand.
    maxWorkers: '25%',
    projects: [
        {
            ...base,
            displayName: 'unit',
            // BE-INCR-LEGAL-PARAMS PR-2 (L-8): cache de parâmetros legais aquecido pela semente (o boot o aquece pelo banco).
            setupFiles: [...base.setupFiles, '<rootDir>/test/jest.legalParamsCache.ts'],
            testMatch: [
                '**/__tests__/**/*.spec.ts',
                '**/__tests__/**/*.test.ts',
            ],
            testPathIgnorePatterns: [
                '/node_modules/',
                '/legacy_kpis/',
                '\\.integration\\.test\\.ts$',
                '\\.acceptance\\.test\\.ts$',
            ],
        },
        {
            ...base,
            displayName: 'integration',
            testMatch: ['**/__tests__/**/*.integration.test.ts'],
            // Banco-modelo aquecido uma vez, fora do beforeAll de 5 s do 1º arquivo do shard (GAP-MAP Nível 4).
            globalSetup: '<rootDir>/test/jest.integrationGlobalSetup.ts',
            setupFilesAfterEnv: ['<rootDir>/test/jest.integrationTeardown.ts', '<rootDir>/test/jest.integrationLegalParams.ts'],
            testPathIgnorePatterns: [
                '/node_modules/',
                '/legacy_kpis/',
                '\\.e2e\\.integration\\.test\\.ts$',
                '\\.acceptance\\.test\\.ts$',
            ],
        },
        {
            ...base,
            displayName: 'acceptance',
            testMatch: [
                '**/__tests__/**/*.acceptance.test.ts',
                '**/__tests__/**/*.e2e.integration.test.ts',
            ],
            globalSetup: '<rootDir>/test/jest.integrationGlobalSetup.ts',
            setupFilesAfterEnv: ['<rootDir>/test/jest.integrationTeardown.ts', '<rootDir>/test/jest.integrationLegalParams.ts'],
            testPathIgnorePatterns: ['/node_modules/', '/legacy_kpis/'],
        },
    ],

    // Coverage (collected across both projects when run with --coverage).
    collectCoverageFrom: [
        'src/**/*.ts',
        '!src/**/*.d.ts',
        '!src/**/__tests__/**',
        '!src/server.ts',
        '!src/app.ts',
        '!src/scripts/**',
        '!src/types/**',
    ],
    coverageDirectory: '<rootDir>/coverage',
    coverageReporters: ['text-summary', 'lcov'],

    // Ratchet floor: set just below the current measured baseline (2026-06-26: 43.8% stmts /
    // 29.0% branches / 38.5% funcs / 44.7% lines — after the feature test rollout Stages 1-5).
    // It only FAILS the run if coverage REGRESSES below the floor. Raise these numbers as more
    // coverage lands (dynamicTables, pipelines) so the gain never silently slips.
    coverageThreshold: {
        global: {
            statements: 50,
            branches: 36,
            functions: 46,
            lines: 51,
        },
    },
};
