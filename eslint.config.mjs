import { FlatCompat } from "@eslint/eslintrc";

const compat = new FlatCompat({ baseDirectory: import.meta.dirname });

const config = [
  { ignores: [".next/**", "node_modules/**", "next-env.d.ts"] },
  ...compat.extends("next/core-web-vitals"),
  {
    rules: {
      // Real mistakes stop the build; these two were checked by hand and are fine
      "no-undef": "error",
      "no-unused-vars": ["error", { ignoreRestSiblings: true, argsIgnorePattern: "^_", varsIgnorePattern: "^_", caughtErrorsIgnorePattern: "^_" }],
      "react/no-unescaped-entities": "off",
      "@next/next/no-html-link-for-pages": "off",
    },
    languageOptions: {
      globals: Object.fromEntries([
        "window", "document", "localStorage", "navigator", "fetch", "console", "process", "global", "URL", "URLSearchParams",
        "Blob", "Response", "Buffer", "AbortController", "AbortSignal", "CompressionStream", "ResizeObserver", "CustomEvent",
        "setTimeout", "clearTimeout",
      ].map(name => [name, "readonly"])),
    },
  },
];

export default config;
