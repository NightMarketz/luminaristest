// @ts-check
// Luminaris my-app — fronteiras de camada (dependency-cruiser). Decisão: docs/adr/ADR-ARCH-BOUNDARIES.md.
// Gate = `npm run check:arch` (barra só violação NOVA: as existentes estão em
// .dependency-cruiser-known-violations.json, regenerado por `npm run check:arch:baseline`).
// Ponto cego: `fetch()` cru é global, não import — este gate NÃO o vê (contrato §3 fica com o ESLint).

const TEST = '(__tests__|\\.test\\.tsx?$|vitest\\.setup)';
// Hook = arquivo `use<Nome>.ts(x)`, em qualquer pasta (U10).
const HOOK = '(^|/)use[A-Z][^/]*\\.tsx?$';
// Carregador de servidor = `features/<módulo>/ssr/<nome>.ssr.ts`: pasta E sufixo, os dois (U10, U11).
// A pasta não se chama `server/`: a U5 barra todo caminho com esse segmento.
const SSR_LOADER = '^features/[^/]+/ssr/[^/]+\\.ssr\\.ts$';
// Provedor de contexto = `lib/context/<Nome>Context.tsx`: pasta E sufixo, sem subpasta (U10).
const CONTEXT_PROVIDER = '^lib/context/[^/]+Context\\.tsx$';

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
    // ---- fronteira entre features — ADR-MODULE-BOUNDARIES §10 (ligadas em 24/11/2026, PR-2 do BRIEF) ----
    {
      name: 'U8-components-no-domain-service',
      severity: 'error',
      comment:
        'components/ é só o visual: recebe dado e ação por props ou contexto, não chama lib/services/. A lógica ' +
        '(container) mora em features/<x>/ (BRIEF MODULE-BOUNDARIES §7.2).',
      from: { path: '^components/', pathNot: TEST },
      to: { path: '^lib/services/' },
    },
    {
      name: 'U9-cross-feature-via-public',
      severity: 'error',
      comment: 'Import de outra feature só por features/<x>/public/.',
      from: { path: '^features/([^/]+)/', pathNot: TEST },
      to: { path: '^features/[^/]+/', pathNot: ['^features/$1/', '^features/[^/]+/public/'] },
    },
    {
      name: 'U10-view-via-hook',
      severity: 'error',
      comment:
        'Contrato §3 (dono, 01/12/2026): em pages/, features/ e lib/ (fora de lib/services), só hook ' +
        '(use<Nome>.ts/tsx) e provedor de contexto (lib/context/<Nome>Context.tsx) importam lib/services; ' +
        'página, View, componente e auxiliar recebem do hook. `import type` é livre. ' +
        'Emenda 02/12/2026: o carregador de servidor (features/<módulo>/ssr/<nome>.ssr.ts) também importa. ' +
        'Emenda 02/12/2026 (F-VH-9): a regra cobra também lib/.',
      // Lista, não alternância aninhada: o depcruise recusa a regex composta como insegura.
      from: { path: '^(pages|features|lib)/', pathNot: [TEST, HOOK, SSR_LOADER, '^lib/services/', CONTEXT_PROVIDER] },
      to: { path: '^lib/services/', dependencyTypesNot: ['type-only'] },
    },
    {
      name: 'U11-ssr-loader-so-da-pagina',
      severity: 'error',
      comment:
        'Contrato §3 (emenda 02/12/2026): o carregador de servidor só é importado por pages/ (onde o ' +
        'getServerSideProps o chama), por outro carregador e por teste; hook, View, componente e lib/ não. ' +
        '`import type` é livre. O gate não vê se a chamada está dentro do getServerSideProps.',
      from: { pathNot: ['^pages/', TEST, SSR_LOADER] },
      to: { path: SSR_LOADER, dependencyTypesNot: ['type-only'] },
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
