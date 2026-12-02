// @ts-check
// Luminaris my-app — fronteiras de camada (dependency-cruiser). Decisão: docs/adr/ADR-ARCH-BOUNDARIES.md.
// Gate = `npm run check:arch` (barra só violação NOVA: as existentes estão em
// .dependency-cruiser-known-violations.json, regenerado por `npm run check:arch:baseline`).
// Ponto cego: `fetch()` cru é global, não import — este gate NÃO o vê (contrato §3 fica com o ESLint).

const TEST = '(__tests__|\\.test\\.tsx?$|vitest\\.setup)';
// Hook = arquivo `use<Nome>.ts(x)`, em qualquer pasta (U10).
const HOOK = '(^|/)use[A-Z][^/]*\\.tsx?$';

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'U1-no-direct-api-client',
      severity: 'error',
      comment: 'Contrato §3: só lib/services/*.service.ts importa o apiClient; página, feature e componente nunca.',
      from: { path: '^(features|components|pages)/', pathNot: TEST },
      to: { path: '^lib/api/api-client\\.ts$' },
    },
    {
      name: 'U2-lib-not-ui',
      severity: 'error',
      comment: 'lib/ (services, hooks, utils, context) não depende de features/components/pages.',
      from: { path: '^lib/', pathNot: TEST },
      to: { path: '^(features|components|pages)/' },
    },
    {
      name: 'U3-components-not-features',
      severity: 'error',
      comment: 'components/ é compartilhado: não conhece feature nem página.',
      from: { path: '^components/', pathNot: TEST },
      to: { path: '^(features|pages)/' },
    },
    {
      name: 'U4-features-not-pages',
      severity: 'error',
      from: { path: '^features/', pathNot: TEST },
      to: { path: '^pages/' },
    },
    {
      name: 'U5-no-backend-import',
      severity: 'error',
      comment: 'Payload vem dos tipos do dtoShapeSnapshot (types/contracts); import do backend REJEITADO.',
      from: {},
      to: { path: '(^|/)server/' },
    },
    {
      name: 'U6-prod-not-test',
      severity: 'error',
      from: { pathNot: TEST },
      to: { path: TEST },
    },
    {
      name: 'U7-no-circular',
      severity: 'error',
      from: {},
      to: { circular: true },
    },
    {
      // U8 e U9 estão reservadas pelo ADR-MODULE-BOUNDARIES (components/ sem serviço de domínio; feature via index).
      name: 'U10-view-via-hook',
      severity: 'error',
      comment:
        'Contrato §3 (dono, 01/12/2026): em pages/ e features/, só hook (use<Nome>.ts/tsx) importa lib/services; ' +
        'página, View, componente e auxiliar recebem do hook. `import type` é livre.',
      // Lista, não alternância aninhada: o depcruise recusa a regex composta como insegura.
      from: { path: '^(pages|features)/', pathNot: [TEST, HOOK] },
      to: { path: '^lib/services/', dependencyTypesNot: ['type-only'] },
    },
  ],
  options: {
    doNotFollow: { path: ['node_modules'] },
    // node_modules em qualquer nível: no workspace npm o pacote içado resolve em ../node_modules, e pela junção do
    // depósito (scripts/worktree-deps.mjs) no caminho real, fora do my-app. Com '^node_modules/' o `next/dist/server/…`
    // caía na U5.
    exclude: { path: ['^\\.next/', '(^|/)node_modules/', '^public/'] },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.json' },
    enhancedResolveOptions: { extensions: ['.ts', '.tsx', '.js', '.jsx', '.json'] },
  },
};
