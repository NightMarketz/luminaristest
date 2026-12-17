import nextCoreWebVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

// eslint-config-next 16 exporta flat config; FlatCompat (eslintrc legado) deixou de funcionar (#1627).
const eslintConfig = [
  ...nextCoreWebVitals,
  ...nextTypescript,
  {
    // mesmo escopo do plugin react-hooks no preset next (sem `files`, a regra vale em .cjs e quebra o ESLint)
    files: ["**/*.{js,jsx,mjs,ts,tsx,mts,cts}"],
    rules: {
      "@typescript-eslint/no-unused-vars": "warn",
      "@typescript-eslint/no-explicit-any": "warn",
      "@typescript-eslint/no-empty-object-type": "warn",
      "@typescript-eslint/no-empty-interface": "warn",
      "react-hooks/exhaustive-deps": "warn",
      // Regras novas do eslint-plugin-react-hooks 7 (vêm no eslint-config-next 16, PR #1627): acusam código
      // existente (em `eslint .`: set-state-in-effect 161, refs 13, purity 2, immutability 1).
      // Desligadas só no lint de dev para o bump não exigir reescrita de código de aplicação; o lint:gate
      // (eslint.gate.config.mjs) não muda. Registradas na caixa de lacunas.
      "react-hooks/set-state-in-effect": "off",
      "react-hooks/refs": "off",
      "react-hooks/purity": "off",
      "react-hooks/immutability": "off",
    },
  },
];

export default eslintConfig;
