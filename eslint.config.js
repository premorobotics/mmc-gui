import js from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";
import json from "@eslint/json";
import css from "@eslint/css";
import { defineConfig, globalIgnores } from "eslint/config";
import eslintConfigPrettier from "eslint-config-prettier";
import checkFile from "eslint-plugin-check-file";

export default defineConfig([
  {
    files: ["**/*.{js,mjs,cjs,ts,mts,cts}"],
    plugins: { js },
    extends: ["js/recommended"],
  },
  {
    files: ["**/*.{js,mjs,cjs,ts,mts,cts}"],
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
  },
  tseslint.configs.recommended,
  {
    files: ["**/*.json"],
    plugins: { json },
    language: "json/json",
    extends: ["json/recommended"],
  },
  {
    files: ["**/*.jsonc"],
    plugins: { json },
    language: "json/jsonc",
    extends: ["json/recommended"],
  },
  {
    files: ["**/*.json5"],
    plugins: { json },
    language: "json/json5",
    extends: ["json/recommended"],
  },
  {
    files: ["**/*.css"],
    plugins: { css },
    language: "css/css",
    extends: ["css/recommended"],
  },
  {
    rules: {
      "@typescript-eslint/ban-ts-comment": "off",
    },
  },
  {
    // All files and folders in src/ use kebab-case (see CONTRIBUTING.md).
    files: ["src/**/*.{js,ts,tsx}"],
    plugins: { "check-file": checkFile },
    rules: {
      "check-file/filename-naming-convention": [
        "error",
        { "src/**/*.{js,ts,tsx}": "KEBAB_CASE" },
        { ignoreMiddleExtensions: true },
      ],
      "check-file/folder-naming-convention": [
        "error",
        { "src/**/": "KEBAB_CASE" },
      ],
    },
  },
  {
    // All files and folders in src/ use kebab-case (see CONTRIBUTING.md).
    files: ["src/**/*.{ts,tsx}"],
    plugins: { "check-file": checkFile },
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      "@typescript-eslint/no-restricted-imports": [
        "error",
          {
            paths: [
              { name: "lucide-solid", message: "Use @tabler/icons-solidjs for icons. Lucide solid is only used in park-ui" },
            ],
            patterns: [
              { regex: "^\\.\\./\\.\\./", message: "Use the ~/ alias instead of ../../" },
            ],
          },
      ],
      "@typescript-eslint/no-floating-promises": "error"
    },
  },
  globalIgnores([
    "dist",
    "src-tauri",
    "src/components/ui",
    "styled-system",
    "src/proto",
  ]),
  eslintConfigPrettier,
]);
