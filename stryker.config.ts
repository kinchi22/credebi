import type { Stryker } from '@stryker-mutator/core';

type StrykerOptions = ConstructorParameters<typeof Stryker>[0];

export const reportersFor = (isTerminal: boolean): readonly string[] => [
  ...(isTerminal ? ['progress'] : []),
  'html',
  'json',
];

export default {
  packageManager: 'pnpm',
  plugins: ['@stryker-mutator/vitest-runner'],
  testRunner: 'vitest',
  vitest: { configFile: 'vitest.config.ts' },
  mutate: [
    'packages/core/src/*/{domain,application}/**/*.ts',
    'packages/contracts/src/**/*.ts',
    'apps/web/server/**/*.ts',
    'packages/ui/src/**/*.ts',
    'apps/web/components/**/*.ts',
    '!apps/web/server/{container,context,trpc,root-router}.ts',
    '!apps/web/server/routers/**',
    '!apps/web/server/**/*-request.ts',
    '!apps/web/components/**/use-*.ts',
    '!apps/web/components/**/*-classes.ts',
    '!**/*.test.ts',
  ],
  coverageAnalysis: 'perTest',
  reporters: [...reportersFor(process.stdout.isTTY)],
  htmlReporter: { fileName: 'reports/mutation/index.html' },
  jsonReporter: { fileName: 'reports/mutation/mutation.json' },
  thresholds: { high: 95, low: 90, break: 90 },
  tempDirName: '.stryker-tmp',
} satisfies StrykerOptions;
