// @ts-check

/** @import { ConfigWithExtends } from "typescript-eslint" */
/** @import { ParserOptions } from "@typescript-eslint/parser"; */
import eslint from "@eslint/js";
import tsParser from "@typescript-eslint/parser";
import vitestPlugin from "@vitest/eslint-plugin";
import eslintConfigPrettier from "eslint-config-prettier/flat";
import importPlugin from "eslint-plugin-import";
import jestPlugin from "eslint-plugin-jest";
// @ts-expect-error -- No @types for eslint-plugin-json
import jsonPlugin from "eslint-plugin-json";
import nPlugin from "eslint-plugin-n";
import perfectionistPlugin from "eslint-plugin-perfectionist";
import sonarjsPlugin from "eslint-plugin-sonarjs";
import unicornPlugin from "eslint-plugin-unicorn";
import eslintConfig from "eslint/config";
import tseslint from "typescript-eslint";

import { todoFormatRule } from "./rules/todo-format.js";

const FILES_JS = "**/*.?([cm])js";
const FILES_SRC_EXTENSION = "?([cm])[jt]s?(x)";
const FILES_TS = "**/*.?([cm])ts";
const FILES_TSX = "**/*.?([cm])tsx";
const FILES_TEST = [
  `**/__tests__/**/*.${FILES_SRC_EXTENSION}`,
  `**/*.spec.${FILES_SRC_EXTENSION}`,
  `**/*.test.${FILES_SRC_EXTENSION}`,
];

/**
 * `@typescript-eslint` generally disables extended rules in favor of its own rules,
 * but in some cases we desire additional configuration.
 * @see https://typescript-eslint.io/rules?=extension#rules
 */
const TYPESCRIPT_ESLINT_EXTENSION_RULES = /** @type {const} */ ({
  /**
   * `no-redeclare` is not enabled, but this is not a `/recommended` rule since the TypeScript compiler
   * covers most uses of this rule. However, we want to forbid declaration merging.
   */
  "@typescript-eslint/no-redeclare": "error",
  /** Covered by tsconfig.json */
  "no-unused-private-class-members": "off",
});

const typescriptLanguageOptions = () => ({
  parser: tsParser,
  /** @type {ParserOptions} */
  parserOptions: {
    projectService: true,
    tsconfigRootDir: process.cwd(),
  },
});

/**
 * @typedef {NonNullable<NonNullable<ConfigWithExtends['languageOptions']>['parserOptions']>['ecmaVersion']} EcmaVersion
 */

/**
 * @param {EcmaVersion} [ecmaVersion]
 */
const javascriptConfig = (ecmaVersion = "latest") =>
  eslintConfig.defineConfig(eslint.configs.recommended, {
    files: [FILES_JS],
    languageOptions: {
      /** @type {ParserOptions} */
      parserOptions: {
        ecmaVersion,
      },
    },
  });

const getImportPluginFlatConfigs = () => {
  if (!importPlugin.flatConfigs) {
    throw new Error(
      "Unexpected value from eslint-plugin-import. You will need to upgrade the plugin.",
    );
  }

  return importPlugin.flatConfigs;
};

const importConfig = () =>
  eslintConfig.defineConfig(
    {
      extends: [getImportPluginFlatConfigs().recommended],
      rules: {
        "import/default": "off",
        "import/named": "off",
        "import/namespace": "off",
        "import/no-default-export": "error",
        "import/no-extraneous-dependencies": [
          "error",
          { devDependencies: [`eslint.config.${FILES_SRC_EXTENSION}`] },
        ],
        "import/prefer-default-export": "off",
      },
      settings: {
        "import/resolver": {
          typescript: {
            alwaysTryTypes: true,
            /**
             * Without an explicit `project`, the resolver caches a single tsconfig for the
             * entire process (keyed by whatever the CWD was on first resolution). In a
             * monorepo, running lint from the repo root (e.g. via pre-commit across
             * packages) causes every file to resolve imports/aliases against just one
             * package's tsconfig. Globbing for all tsconfigs makes the resolver pick the
             * nearest one per file instead.
             * @see https://github.com/import-js/eslint-import-resolver-typescript#project
             */
            noWarnOnMultipleProjects: true,
            project: ["**/tsconfig.json"],
          },
        },
      },
    },
    // Tools like ESLint and Vitest require default exports in their config files
    {
      files: [
        `*.config.${FILES_SRC_EXTENSION}`,
        `*.config.mjs`,
        `*.config.cjs`,
      ],
      rules: {
        "import/no-default-export": "off",
        "import/no-extraneous-dependencies": ["off"],
      },
    },
  );

const nPluginConfig = (allowModules = ["@jest/globals", "nock"]) =>
  eslintConfig.defineConfig({
    extends: [
      nPlugin.configs["flat/recommended"],
      nPlugin.configs["flat/mixed-esm-and-cjs"],
    ],
    rules: {
      "n/no-missing-import": "off",
      "n/no-unpublished-import": [
        "error",
        {
          allowModules,
        },
      ],
      "n/no-unsupported-features/es-syntax": "off",
    },
  });

const sonarJsConfig = () =>
  eslintConfig.defineConfig({
    extends: [sonarjsPlugin.configs.recommended],
    rules: {
      /** Some of our specs as written trigger on this rule even though they would error as written (e.g. `await findBy*` errors) */
      "sonarjs/assertions-in-tests": "off",
      // Noisy rule - we may have helpers/methods that we mark as @deprecated but aren't planning to remove in the near future. This rule also significantly adds to eslint running time, which slows down both local development and CI.
      "sonarjs/deprecation": "off",
      // This rule is not helpful in TypeScript files, and in JavaScript we often return different types from functions, so this is not a strictness level we want to enforce.
      "sonarjs/function-return-type": "off",
      // Performance issues with this rule, and TypeScript already catches the primary case (async constructors are a compile error)
      "sonarjs/no-async-constructor": "off",
      // Performance issues, inconsistent behavior, and primarily catches edge cases rather than common issues
      "sonarjs/no-dead-store": "off",
      /** This rule only triggers in our test suite, and is noisy. */
      "sonarjs/no-floating-point-equality": "off",
      // We may want to catch errors but not use the error object directly, just trigger error handling fallbacks within the catch block.
      "sonarjs/no-ignored-exceptions": "off",
      "sonarjs/no-nested-functions": ["warn", { threshold: 5 }],
      /** This rule is noisy when we want to specify a prop as optional with `?:`, since it reports on types that have an explicit `undefined` in the union. We may not control those underlying types, as in valid parameters for 3rd party API, and so those are false positives. */
      "sonarjs/no-redundant-optional": "off",
      "sonarjs/no-small-switch": "off",
      // Overlaps with @typescript-eslint/no-unused-vars
      "sonarjs/no-unused-vars": "off",
      /** Prefer @typescript-eslint for no-useless-* related type rules */
      "sonarjs/no-useless-intersection": "off",
      // Disabled: this tool is not used in our repositories
      "sonarjs/no-vue-class-component": "off",
      // Disabled: this tool is not used in our repositories
      "sonarjs/no-vue-mixins": "off",
      /** This rule is full of false positives, claiming a parameter typed `string` can be thrown for invoking .toLowerCase() if it is null or undefined. It conflicts with our typing. */
      "sonarjs/null-dereference": "off",
      /** This test is opinionated, and we do not need to write specs to such a uniform style */
      "sonarjs/parameterized-tests": "off",
      // Disabled: this tool is not used in our repositories
      "sonarjs/prefer-cypress-should": "off",
      // Disabled: this tool is not used in our repositories
      "sonarjs/prefer-native-axios-alternative": "off",
      // Disabled: this tool is not used in our repositories
      "sonarjs/prefer-native-jquery-alternative": "off",
      /** This rule is not fixable and we will be removing Lodash soon anyway. */
      "sonarjs/prefer-native-lodash-alternative": "off",
      // Overlaps with @typescript-eslint/prefer-nullish-coalescing
      "sonarjs/prefer-nullish-coalescing": "off",
      // Overlaps with @typescript-eslint/prefer-optional-chain
      "sonarjs/prefer-optional-chain": "off",
      // Useful for guarding against prop mutation in React, but too much of a lift as very rarely do we apply readonly/ReadonlyArray<T> to type definitions
      "sonarjs/prefer-read-only-props": "off",
      /** This rule errors on assertions that are already easy to read. It's unnecessary friction. */
      "sonarjs/prefer-specific-assertions": "off",
      // Noisy rule: if we wanted stricter linting of TODOs, we could use unicorn/expiring-todo-comments
      "sonarjs/todo-tag": "off",
      // A useful rule to consider for libraries to better document (and export) type definitions, but noisy in app usages (especially around redux type definitions)
      "sonarjs/use-type-alias": "off",
    },
  });

const unicornConfig = () =>
  eslintConfig.defineConfig({
    extends: [unicornPlugin.configs["flat/recommended"]],
    rules: {
      // Its extensive configuration options (dates, package versions, engine versions, etc.) depend on each repo's conventions, so it is better enabled and configured on a per-repo basis than in a base config.
      "unicorn/expiring-todo-comments": "off",
      // Mostly stylistic: enforces `x.length > 0` / `x.length === 0` over truthiness checks. The one runtime case it can guard against (similar to react/jsx-no-leaked-render), an `arr.length && <Foo />` expression rendering "0" in JSX, is not a concern for this config.
      "unicorn/explicit-length-check": "off",
      // Rewrites `.map(fn)` into `.map((x) => fn(x))` without improving readability; TypeScript already catches callback signature mismatches.
      "unicorn/no-array-callback-reference": "off",
      // Accounts for ~5% of total ESLint runtime with this config, and offers little value: code already targets modern browser APIs and no one imports legacy compat dependencies like `object-assign`.
      "unicorn/no-unnecessary-polyfills": "off",
      // Conflicts with exhaustive switches that list every case explicitly and land on an `assertNever` default. Keeping each case means extending the switched-on type raises a type error, signaling that the runtime logic needs updating.
      "unicorn/no-useless-switch-case": "off",
      // There are scenarios where we intentionally check against `window` directly (e.g. `typeof window === "undefined"` to detect SSR or non-browser environments), which `globalThis` does not express.
      "unicorn/prefer-global-this": "off",
      // Many files (e.g. tooling configs) still require CommonJS syntax, and maintaining globs that scope this rule to ESM files isn't worth it. In practice CommonJS isn't written in ESM files, so the rule adds little value; disabling it also avoids per-file eslint-disable comments in CommonJS files.
      "unicorn/prefer-module": "off",
    },
  });

const typescriptConfig = () =>
  eslintConfig.defineConfig({
    extends: [
      tseslint.configs.strictTypeChecked,
      getImportPluginFlatConfigs().typescript,
    ],
    files: [FILES_TS, FILES_TSX],
    languageOptions: typescriptLanguageOptions(),
    rules: {
      ...TYPESCRIPT_ESLINT_EXTENSION_RULES,
      /** Forbids `as` casting (that excludes `as const`) to prevent unsafe type casts */
      "@typescript-eslint/consistent-type-assertions": [
        "error",
        { assertionStyle: "never" },
      ],
      /**
       * {@link https://typescript-eslint.io/rules/consistent-type-imports | TypeScript ESLint: consistent-type-imports docs}
       */
      "@typescript-eslint/consistent-type-imports": [
        "error",
        {
          disallowTypeAnnotations: true,
          fixStyle: "inline-type-imports",
          prefer: "type-imports",
        },
      ],
      /** We do not need to force people to wrap `void`-return implicit arrow returns with braces just for a lint rule. TypeScript alone covers functionality, by the return type being `void`. */
      "@typescript-eslint/no-confusing-void-expression": "off",
      /** Included as part of `strict-type-checked`, but nothing we want to enforce. */
      "@typescript-eslint/no-deprecated": "off",
      /** Prefers `import type {}` syntax over `import { type }` if all imports are type-only */
      "@typescript-eslint/no-import-type-side-effects": "error",
      /** A relatively stylistic rule, downgraded to "off" to limit breaking changes in the update that includes `strict-type-checked`. */
      "@typescript-eslint/no-unnecessary-boolean-literal-compare": "off",
      /** This rule can help us identify syntax that is more defensive than the types suggest. Unfortunately, it may be protecting us from runtime errors where the type definitions are incorrect. As such, it is turned "off", as even "warn" auto-fixes source code. */
      "@typescript-eslint/no-unnecessary-condition": "off",
      /** There is readability benefit to passing in type arguments that match defaults. If defaults change, we may prefer the manual inspection of all the types changed, too. */
      "@typescript-eslint/no-unnecessary-type-arguments": "off",
      /** Errors on generic type parameters that are only used once, even though that helps with return type inference. */
      "@typescript-eslint/no-unnecessary-type-parameters": "off",
      /** We do not support or encourage enums, so we do not spend lint time on enum-specific rules. */
      "@typescript-eslint/no-unsafe-enum-assignment": "off",
      "@typescript-eslint/no-unsafe-enum-comparison": "off",
      "@typescript-eslint/no-unused-vars": [
        "error",
        {
          // Allow to name unused vars with _
          argsIgnorePattern: "^_",
        },
      ],
      "@typescript-eslint/restrict-template-expressions": [
        "error",
        {
          allowAny: false,
          allowBoolean: false,
          allowNever: false,
          allowNullish: false,
          /** Strict type-checked configuration doesn't allow number, but we often interpolate numbers for convenience */
          allowNumber: true,
          allowRegExp: false,
        },
      ],
      "@typescript-eslint/unbound-method": "error",
    },
  });

/**
 *
 * @param {object} options Configuration options
 * @param {boolean} options.typescript Whether to include typescript rules
 */
const jestTestConfig = (options) => {
  const typescriptRules = options.typescript
    ? /** @type {const} */ ({
        // this turns the original rule off *only* for test files, for jestPlugin compatibility
        "@typescript-eslint/unbound-method": "off",
        "jest/unbound-method": "error",
      })
    : {};
  return eslintConfig.defineConfig({
    extends: [jestPlugin.configs["flat/recommended"]],
    files: FILES_TEST,
    languageOptions: {
      globals: jestPlugin.environments.globals.globals,
      ...(options.typescript ? typescriptLanguageOptions() : {}),
    },
    plugins: { jest: jestPlugin },
    rules: {
      ...jestPlugin.configs["flat/recommended"].rules,
      ...typescriptRules,
      "jest/no-jest-import": "off",
    },
  });
};

/**
 * Creates Vitest-specific test configuration
 * @param {object} options Configuration options
 * @param {boolean} options.typescript Whether to include typescript rules
 */
const vitestTestConfig = (options) => {
  const typescriptRules = options.typescript
    ? /** @type {const} */ ({
        "@typescript-eslint/unbound-method": "off",
        "vitest/unbound-method": "error",
      })
    : {};
  return eslintConfig.defineConfig({
    extends: [vitestPlugin.configs.recommended],
    files: FILES_TEST,
    languageOptions: {
      globals: vitestPlugin.environments.env.globals,
      ...(options.typescript ? typescriptLanguageOptions() : {}),
    },
    plugins: { vitest: vitestPlugin },
    rules: {
      ...vitestPlugin.configs.recommended.rules,
      ...typescriptRules,
    },
  });
};

/**
 * Creates test configuration for the specified framework
 * @param {object} options Configuration options
 * @param {boolean} options.typescript Whether to include typescript rules
 * @param {"jest" | "vitest"} options.testFramework Test framework to use
 * @returns {ReturnType<typeof eslintConfig.defineConfig>} ESLint configuration for test files
 */
const testConfig = (options) => {
  const frameworkConfig =
    options.testFramework === "vitest"
      ? vitestTestConfig(options)
      : jestTestConfig(options);

  return eslintConfig.defineConfig(
    ...frameworkConfig,
    {
      files: FILES_TEST,
      rules: {
        "import/no-extraneous-dependencies": [
          "error",
          { devDependencies: FILES_TEST },
        ],
      },
    },
    ...(options.testFramework === "vitest"
      ? [
          {
            files: ["**/vitest.config.?([cm])[jt]s?(x)"],
            rules: /** @type {const} */ ({
              "import/no-default-export": "off",
              "import/no-extraneous-dependencies": "off",
            }),
          },
        ]
      : []),
  );
};

const openTuroPlugin = {
  meta: { name: "open-turo" },
  rules: { "todo-format": todoFormatRule },
};

/**
 * Registers the `open-turo` rules. They are off by default: each repo turns them on with its own options.
 * @returns {ReturnType<typeof eslintConfig.defineConfig>} ESLint configuration for the `open-turo` rules
 */
const openTuroConfig = () =>
  eslintConfig.defineConfig({
    plugins: { "open-turo": openTuroPlugin },
    rules: {
      "open-turo/todo-format": "off",
    },
  });

/**
 * Creates ignore patterns configuration
 * @param {string[]} ignores Additional patterns to ignore
 * @returns {ReturnType<typeof eslintConfig.defineConfig>} ESLint configuration with ignore patterns
 */
const ignoresConfig = (ignores = []) =>
  eslintConfig.defineConfig({
    ignores: ["**/.yalc", "**/dist", ...ignores],
  });

/**
 * Turo eslint configuration for typescript
 * @param {object} [options] - Eslint config options
 * @param {string[]} [options.allowModules] - List of modules to allow in the n/no-unpublished-import rule
 * @param {string[]} [options.ignores] - List of patterns to ignore
 * @param {boolean} [options.typescript] - Whether to include typescript rules
 * @param {EcmaVersion} [options.ecmaVersion] - The ECMAScript version to use
 * @param {"jest" | "vitest"} [options.testFramework] - Test framework to use (defaults to "jest")
 */
const config = function config(options = {}) {
  const useTypescript =
    options.typescript === undefined ? true : options.typescript;
  const testFramework = options.testFramework || "jest";

  if (testFramework !== "jest" && testFramework !== "vitest") {
    throw new Error(
      `Invalid testFramework option: "${testFramework}". Valid values are "jest" or "vitest".`,
    );
  }

  const defaultAllowModules =
    testFramework === "vitest" ? ["nock", "vitest"] : ["@jest/globals", "nock"];
  const allowModules = options.allowModules || defaultAllowModules;

  return eslintConfig.defineConfig(
    javascriptConfig(options.ecmaVersion),
    importConfig(),
    nPluginConfig(allowModules),
    perfectionistPlugin.configs["recommended-natural"],
    sonarJsConfig(),
    unicornConfig(),
    /**
     * Turns off the core and plugin rules that conflict with a formatter. Formatting itself is not
     * linted: run a formatter (oxfmt, or Prettier) on its own.
     */
    eslintConfigPrettier,
    jsonPlugin.configs["recommended"],
    useTypescript ? typescriptConfig() : {},
    testConfig({ testFramework, typescript: useTypescript }),
    openTuroConfig(),
    ignoresConfig(options.ignores),
  );
};

config.plugins = {
  eslint,
  import: importPlugin,
  jest: jestPlugin,
  n: nPlugin,
  "open-turo": openTuroPlugin,
  perfectionist: perfectionistPlugin,
  sonarjs: sonarjsPlugin,
  tseslint,
  unicorn: unicornPlugin,
  vitest: vitestPlugin,
};

// eslint-disable-next-line import/no-default-export -- package entry matches ESLint flat-config convention
export default config;
