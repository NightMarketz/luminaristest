import { dirname } from "path";
import { fileURLToPath } from "url";
import { FlatCompat } from "@eslint/eslintrc";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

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
];

export default eslintConfig;
