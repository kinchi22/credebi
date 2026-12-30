import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import globals from 'globals';
import { repoPlugin } from './plugin.mjs';

export function createBaseConfig({ tsconfigRootDir, tokens }) {
  return [
    js.configs.recommended,

    ...tseslint.configs.strictTypeChecked.map((config) => ({
      ...config,
      files: ['**/*.{ts,tsx,mts,cts}'],
    })),

    {
      name: 'repo/ts-language-options',
      files: ['**/*.{ts,tsx,mts,cts}'],
      languageOptions: {
        parserOptions: {
          projectService: true,
          tsconfigRootDir,
        },
        globals: { ...globals.node },
      },
      rules: {
        '@typescript-eslint/no-explicit-any': 'error',
        '@typescript-eslint/consistent-type-imports': [
          'error',
          { prefer: 'type-imports', fixStyle: 'inline-type-imports' },
        ],
        '@typescript-eslint/explicit-module-boundary-types': 'error',
        '@typescript-eslint/no-unused-vars': [
          'error',
          { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
        ],
      },
    },

    {
      name: 'repo/english-only',
      files: ['**/*'],
      ignores: [
        'apps/web/messages/ko.ts',
        'apps/web/messages/ja.ts',
        'packages/seeder/src/vocabulary-ko.ts',
        'packages/seeder/src/vocabulary-ja.ts',
        'tools/assistant-evals/cases.ts',
        'tools/assistant-evals/charts.ts',
        'tools/assistant-evals/phrases.ts',
        'tools/assistant-evals/grading.test.ts',
      ],
      plugins: { repo: repoPlugin },
      rules: {
        'repo/no-non-ascii': 'error',
      },
    },

    {
      name: 'repo/no-comments',
      files: ['**/*'],
      plugins: { repo: repoPlugin },
      rules: {
        'repo/no-comments': 'error',
      },
    },

    {
      name: 'repo/token-colors',
      files: ['apps/web/**/*.{ts,tsx}', 'packages/ui/**/*.{ts,tsx}'],
      ignores: [
        'packages/ui/src/tokens.ts',
        'packages/ui/src/tokens.test.ts',
        'packages/ui/src/contrast.test.ts',
      ],
      plugins: { repo: repoPlugin },
      rules: {
        'repo/no-raw-color': [
          'error',
          { colors: tokens.colors, textSizes: tokens.textSizes, shadows: tokens.shadows },
        ],
      },
    },

    {
      name: 'repo/token-shapes',
      files: ['apps/web/**/*.{ts,tsx}', 'packages/ui/**/*.{ts,tsx}'],
      plugins: { repo: repoPlugin },
      rules: {
        'repo/no-raw-shape': ['error', { radii: tokens.radii }],
      },
    },

    {
      name: 'repo/plain-js',
      files: ['**/*.{js,mjs,cjs}'],
      languageOptions: {
        globals: { ...globals.node },
      },
      rules: { ...tseslint.configs.disableTypeChecked.rules },
    },
  ];
}
