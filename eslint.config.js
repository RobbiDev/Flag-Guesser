import js from "@eslint/js";
import tseslint from "typescript-eslint";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";

// modules may only be imported through their index.ts. this blocks things like
// "../economy/state" or "@/modules/economy/tick" from outside the economy folder.
const noDeepModuleImports = {
  "no-restricted-imports": [
    "error",
    {
      patterns: [
        {
          regex: "modules/[a-z0-9_-]+/(?!ui$).+",
          message: "import other modules only through src/modules/<name>/index.ts (or its ui/ entry for panels)",
        },
        {
          regex: "^\\.\\./(\\.\\./)*(?!modules/|src/)[a-z0-9_-]+/((state|orders|tick|api|events|data|model)(/.*)?|ui/.+)$",
          message: "import other modules only through their index.ts",
        },
      ],
    },
  ],
};

// sim code must never touch the dom, the clock or Math.random
const simPurity = {
  "no-restricted-globals": ["error", "window", "document", "localStorage", "performance"],
  "no-restricted-properties": [
    "error",
    { object: "Math", property: "random", message: "use the seeded rng from the tick context" },
    { object: "Date", property: "now", message: "the sim has its own clock" },
  ],
};

export default tseslint.config(
  { ignores: ["dist", "node_modules", "public", "scripts", "reference"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["**/*.{ts,tsx}"],
    languageOptions: { globals: { ...globals.browser } },
    plugins: { "react-hooks": reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_" }],
    },
  },
  { files: ["tools/**/*.mjs"], languageOptions: { globals: { ...globals.node } } },
  {
    files: ["src/modules/**/*.{ts,tsx}", "src/render/**/*.ts", "src/ui/**/*.{ts,tsx}", "tests/**/*.ts"],
    rules: noDeepModuleImports,
  },
  {
    files: ["src/core/**/*.ts", "src/modules/**/*.ts", "src/scenarios/**/*.ts"],
    ignores: ["src/modules/**/ui/**"],
    rules: simPurity,
  },
);
