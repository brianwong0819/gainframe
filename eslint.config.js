import js from '@eslint/js'
import nextVitals from 'eslint-config-next/core-web-vitals'
import prettier from 'eslint-config-prettier/flat'
import { defineConfig, globalIgnores } from 'eslint/config'
import tseslint from 'typescript-eslint'

const webFiles = ['apps/web/**/*.{js,jsx,mjs,ts,tsx}']

export default defineConfig([
  globalIgnores([
    '**/node_modules/',
    '**/.next/',
    '**/out/',
    '**/out-sync/',
    '**/out-app/',
    '**/dist/',
    '**/coverage/',
    '**/next-env.d.ts',
    'docs/design/',
    // CloudFront Functions scripts: a different runtime, tested by apps/web/src/app/routes.test.ts.
    'infra/**/*.js',
  ]),
  {
    linterOptions: { reportUnusedDisableDirectives: 'error' },
  },
  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  tseslint.configs.stylisticTypeChecked,
  {
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      // TypeScript (with checkJs) already reports undefined names; the core rule misreports Node globals.
      'no-undef': 'off',
      'no-console': 'error',
      '@typescript-eslint/consistent-type-imports': 'error',
      // A new value in a union (such as a set kind) must be handled in every switch over it.
      '@typescript-eslint/switch-exhaustiveness-check': [
        'error',
        { allowDefaultCaseForExhaustiveSwitch: false, considerDefaultExhaustiveForUnions: false },
      ],
      '@typescript-eslint/ban-ts-comment': [
        'error',
        { 'ts-expect-error': true, 'ts-ignore': true },
      ],
    },
  },
  {
    // A file past this owns more than one thing: split it by what each part owns.
    ignores: [
      '**/*.test.{ts,tsx}',
      'apps/web/e2e/**',
      // Data tables, and the list of what packages/shared exports.
      'packages/shared/src/built-in-exercise{s,-cues}.ts',
      'packages/shared/src/food-table/*-curation.ts',
      'packages/shared/src/index.ts',
    ],
    rules: {
      'max-lines': ['error', { max: 500, skipBlankLines: true, skipComments: true }],
    },
  },
  {
    // Application code logs through apps/api/src/log.ts or apps/web/src/diagnostics.
    files: ['apps/**', 'packages/**'],
    ignores: ['apps/api/src/log.ts'],
    rules: {
      'no-restricted-properties': [
        'error',
        { object: 'process', property: 'stdout', message: 'Log through apps/api/src/log.ts.' },
        { object: 'process', property: 'stderr', message: 'Log through apps/api/src/log.ts.' },
      ],
    },
  },
  ...nextVitals.map((config) => ({ ...config, files: webFiles })),
  {
    files: webFiles,
    // The service worker's `WindowClient.focus()` brings a window forward and
    // takes no options; it is not an element's focus.
    ignores: ['apps/web/src/sw/**'],
    settings: { next: { rootDir: 'apps/web/' } },
    rules: {
      // WebKit scrolls a focused element into view, which jumps a sheet that is
      // still animating in (L-020).
      'no-restricted-syntax': [
        'error',
        {
          selector:
            "CallExpression[callee.property.name='focus']:not(:has(Property[key.name='preventScroll']))",
          message: 'Call focus({ preventScroll: true }); see L-020 in docs/archive/lessons.md.',
        },
        {
          // iOS shows a picture of the page left while the user swipes back, with
          // the tapped control still pressed unless the page waits for it (L-118).
          selector: "CallExpression[callee.object.name='router'][callee.property.name='push']",
          message: 'Open the page with useOpenPage; see L-118 in docs/LESSONS.md.',
        },
        {
          // A new function on each render resubscribes the query, whose result
          // renders again: a read loop that never stops (L-069).
          selector:
            "CallExpression[callee.name='useLiveQuery'] > :matches(ArrowFunctionExpression, FunctionExpression)",
          message:
            'Pass useLiveQuery a module-level or memoised function; see L-069 in docs/archive/lessons.md.',
        },
      ],
    },
  },
  prettier,
])
