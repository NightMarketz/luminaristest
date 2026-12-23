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
    },
  },
  {
    // next.config.js é CommonJS: o require é o formato do arquivo.
    files: ["next.config.js"],
    rules: { "@typescript-eslint/no-require-imports": "off" },
  },
];

export default eslintConfig;
