import { dirname } from "path";
import { fileURLToPath } from "url";
import { FlatCompat } from "@eslint/eslintrc";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

/** Regra que aponta todo no que casa com um dos seletores. */
const proibir = (message, ...seletores) => ({
  meta: { type: "problem", schema: [] },
  create: (context) => Object.fromEntries(seletores.map((s) => [s, (node) => context.report({ node, message })])),
});

const REGRAS_DE_EFEITO = {
  rules: {
    "sem-date-now": proibir(
      "Date.now() so em lib/clock.ts: peca o instante ao relogio, para o teste poder fixa-lo.",
      "MemberExpression[object.name='Date'][property.name='now']",
    ),
    "env-fora-de-config": proibir(
      "process.env so em lib/config/: leia a variavel la e importe o valor.",
      "MemberExpression[object.name='process'][property.name='env']",
    ),
    "fetch-fora-de-adapter": proibir(
      "fetch so nos adapters (lib/api/ e lib/services/): tela e hook pedem o dado a um service.",
      "CallExpression[callee.name='fetch']",
      "CallExpression[callee.object.name=/^(window|globalThis|self)$/][callee.property.name='fetch']",
    ),
  },
};

const eslintConfig = [
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    rules: {
      "@typescript-eslint/no-unused-vars": "warn",
      "@typescript-eslint/no-explicit-any": "warn",
      "@typescript-eslint/no-empty-object-type": "warn",
      "@typescript-eslint/no-empty-interface": "warn",
      "react-hooks/exhaustive-deps": "warn",
    },
  },
  // Linha deterministica, fase E-2 (D-2026-12-02-LINHA-DETERMINISTICA, E3). "warn" porque quem bloqueia e o ratchet,
  // que compara as violacoes de cada arquivo com o baseline da regra. Limite medido: P95 das funcoes tocadas nos
  // ultimos 30 PRs mergeados (04/12/2026).
  {
    files: ["{pages,features,components,lib,types}/**/*.{ts,tsx,js,jsx}"],
    ignores: ["**/__tests__/**", "**/*.test.{ts,tsx,js,jsx}"],
    rules: { complexity: ["warn", 16] },
  },
  // Linha deterministica, fase E-2: tres fronteiras de efeito, cada uma com o lugar onde o efeito e permitido.
  ...[
    ["sem-date-now", ["lib/clock.ts"]],
    ["env-fora-de-config", ["lib/config/**"]],
    ["fetch-fora-de-adapter", ["lib/api/**", "lib/services/**"]],
  ].map(([regra, permitido]) => ({
    files: ["{pages,features,components,lib,types}/**/*.{ts,tsx,js,jsx}"],
    ignores: ["**/__tests__/**", "**/*.test.{ts,tsx,js,jsx}", ...permitido],
    plugins: { luminaris: REGRAS_DE_EFEITO },
    rules: { [`luminaris/${regra}`]: "warn" },
  })),
];

export default eslintConfig;
