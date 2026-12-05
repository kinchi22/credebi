import { defineConfig } from 'vitest/config';

const shared = {
  environment: 'node',
  fileParallelism: false,
  testTimeout: 30_000,
  hookTimeout: 180_000,
} as const;

export default defineConfig({
  test: {
    globalSetup: ['tools/integration/postgres-container.ts'],
    passWithNoTests: false,
    projects: [
      {
        test: {
          ...shared,
          name: 'integration',
          include: ['packages/*/src/**/*.integration.test.ts', 'tools/*.integration.test.ts'],
          exclude: ['packages/seeder/**'],
        },
      },
      {
        ssr: { resolve: { conditions: ['react-server', 'module', 'node'] } },
        test: {
          ...shared,
          name: 'integration-seeder',
          sequence: { groupOrder: 1 },
          include: ['packages/seeder/src/**/*.integration.test.ts'],
          server: { deps: { inline: ['server-only'] } },
        },
      },
    ],
  },
});
