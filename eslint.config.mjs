import next from "eslint-config-next/core-web-vitals"
import ts from "eslint-config-next/typescript"

const config = [
  { ignores: [".next/**", "out/**", "node_modules/**", "public/**", ".venv/**", "data/raw/**", "ml/runs/**", "reference/**", "local-private/**", "components/ui/**", "hooks/**", "next-env.d.ts"] },
  ...next,
  ...ts,
  { rules: { "@typescript-eslint/no-unused-expressions": "off", "@typescript-eslint/no-unused-vars": ["warn", { varsIgnorePattern: "^_", argsIgnorePattern: "^_" }] } },
]
export default config
