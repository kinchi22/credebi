import path from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  root: path.resolve(import.meta.dirname, '..', '..', '..'),
  test: {
    name: 'mutation-load-failure-fixture',
    include: ['fixtures/mutation/load-failure/*.test.ts'],
    environment: 'node',
  },
});
