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
    // takes no options; it is not an element's focus. motion.ts holds the presets.
    ignores: ['apps/web/src/sw/**', 'apps/web/src/ui/motion.ts'],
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
          // Five cards and the back link gave no answer to a press (M7-71).
          selector: "JSXOpeningElement[name.name='Link']",
          message: 'Use <PressableLink>, so that the link answers a press.',
        },
        {
          // The main button had drifted into two shapes and two colours at 40
          // places (L-123). The words of a filled, padded, bold box are a button's.
          selector:
            ':matches(Literal[value=/(^|\\s)py-(8|12|16)(\\s|$)/][value=/(^|\\s)font-semibold(\\s|$)/][value=/(^|\\s)(bg-sunk|bg-accent|bg-ink|bg-surface)(\\s|$)/], TemplateElement[value.raw=/(^|\\s)py-(8|12|16)(\\s|$)/][value.raw=/(^|\\s)font-semibold(\\s|$)/][value.raw=/(^|\\s)rounded-ctl(\\s|$)/])',
          message:
            'Use <Button> or buttonClass from src/ui/button.tsx; see "Buttons" in docs/design-system.md.',
        },
        {
          selector:
            'JSXOpeningElement[name.name=/^Pressable/] JSXAttribute[name.name="className"] :matches(Literal[value=/(^|\\s)bg-accent(\\s|$)/][value=/(^|\\s)text-accent-ink(\\s|$)/], TemplateElement[value.raw=/(^|\\s)bg-accent(\\s|$)/][value.raw=/(^|\\s)text-accent-ink(\\s|$)/])',
          message:
            'Use <Button kind="main"> from src/ui/button.tsx; see "Buttons" in docs/design-system.md.',
        },
        {
          // Tags had drifted into ten hand-written looks, some solid (M7-61). A
          // layer that lies over a photo is positioned and no tag.
          selector:
            ':matches(Literal[value=/(^|\\s)rounded-full(\\s|$)/][value=/(^|\\s)px-8(\\s|$)/][value=/(^|\\s)text-label(\\s|$)/][value!=/(^|\\s)absolute(\\s|$)/], TemplateElement[value.raw=/(^|\\s)rounded-full(\\s|$)/][value.raw=/(^|\\s)px-8(\\s|$)/][value.raw=/(^|\\s)text-label(\\s|$)/])',
          message: 'Use <Tag> from src/ui/tag.tsx; see "Tags" in docs/design-system.md.',
        },
        {
          // One set of motion presets, so everything moves alike (L-130).
          selector:
            'Property[key.name=/^(duration|stiffness|damping|mass|bounce|ease|bounceStiffness|bounceDamping)$/][value.type=/^(Literal|ArrayExpression)$/]',
          message: 'Use a preset from src/ui/motion.ts; see "Motion" in docs/design-system.md.',
        },
        {
          selector:
            ':matches(:not(TSLiteralType) > Literal[value=/(^|[\\s:])(transition(-[a-z]+)?|duration-\\S+|ease-\\S+)(\\s|$)/], JSXAttribute[name.name="className"] TemplateElement[value.raw=/(^|[\\s:])(transition(-[a-z]+)?|duration-\\S+|ease-\\S+)(\\s|$)/])',
          message:
            'Use `slide`, `fade-colors` or an `animate-*` token from globals.css; see "Motion" in docs/design-system.md.',
        },
        {
          // An installed app is resumed, not loaded anew, so a date kept in
          // state stays on the day the screen was opened.
          selector:
            "CallExpression[callee.name='useState'] CallExpression[callee.name='toLocalDate']:has(NewExpression[callee.name='Date'][arguments.length=0])",
          message: 'Read the date with useToday from src/i18n/use-today.ts.',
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
  {
    // The layers under the features (docs/architecture.md, "Repository layout"):
    // a feature may use them and never the other way round, so that they can be
    // read, tested and changed without the screens.
    files: ['apps/web/src/{api,auth,db,diagnostics,i18n,pwa,sync,ui}/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '(^@|\\.\\.)/(app|features)/',
              message: 'A feature imports this layer, not the other way round: pass it in instead.',
            },
          ],
        },
      ],
    },
  },
  prettier,
])
