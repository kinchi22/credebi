import { defineConfig } from 'vitest/config';

export default defineConfig({
  ssr: { resolve: { conditions: ['react-server', 'module', 'node'] } },
  test: {
    name: 'integration',
    include: ['packages/*/src/**/*.integration.test.ts'],
    globalSetup: ['tools/integration/postgres-container.ts'],
    environment: 'node',
    server: { deps: { inline: ['server-only'] } },
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 180_000,
    passWithNoTests: false,
  },
});
