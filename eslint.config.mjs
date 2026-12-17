import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Sobrescribir las exclusiones predeterminadas de eslint-config-next.
  globalIgnores([
    // Exclusiones predeterminadas de eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Informe de cobertura generado por `npm run test:coverage`
    "coverage/**",
  ]),
]);

export default eslintConfig;
