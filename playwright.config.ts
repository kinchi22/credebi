import { defineConfig, devices, type PlaywrightTestConfig } from '@playwright/test';
import { PHONE } from './e2e/viewport.ts';
import { positiveIntegerFromEnv } from './tools/positive-integer-env.ts';

const DEFAULT_LIVENESS_EXPECT_TIMEOUT = 2000;
const CI_WORKERS = 2;
const ADVISORY_ACTION_TIMEOUT = 10_000;
const ADVISORY_GLOBAL_TIMEOUT = 15 * 60_000;
const STRICT_GLOBAL_TIMEOUT = 28 * 60_000;
const SERVER_KEEP_ALIVE_TIMEOUT = STRICT_GLOBAL_TIMEOUT + 2 * 60_000;

const externalUrl = process.env['E2E_BASE_URL'];
const baseURL = externalUrl ?? 'http://127.0.0.1:3000';
const isCI = process.env['CI'] === 'true' || process.env['CI'] === '1';
const isLiveness = process.env['E2E_LIVENESS'] === '1';
const isAdvisory = process.env['E2E_ADVISORY'] === '1';
const isAdvisoryShard = isAdvisory && process.env['E2E_ADVISORY_SHARD'] === '1';
const isAdvisoryLeg = isAdvisoryShard || (isAdvisory && isCI);
const isStrictCI = isCI && !isAdvisory && !isLiveness;

const isCIRunOfThisBuild = isCI && !isLiveness && externalUrl === undefined;

const isGateRun = isCIRunOfThisBuild && !isAdvisory;

const livenessExpectTimeout = isLiveness
  ? (positiveIntegerFromEnv(process.env, 'E2E_LIVENESS_EXPECT_TIMEOUT') ??
    DEFAULT_LIVENESS_EXPECT_TIMEOUT)
  : undefined;

const bypassSecret = process.env['VERCEL_AUTOMATION_BYPASS_SECRET'] ?? '';
const protectionBypass: Pick<NonNullable<PlaywrightTestConfig['use']>, 'extraHTTPHeaders'> =
  bypassSecret === ''
    ? {}
    : { extraHTTPHeaders: { 'x-vercel-protection-bypass': bypassSecret } };

const localServer: Pick<PlaywrightTestConfig, 'webServer'> =
  externalUrl === undefined
    ? {
        webServer: {
          command: `pnpm --filter @repo/web start --keepAliveTimeout ${String(SERVER_KEEP_ALIVE_TIMEOUT)}`,
          url: baseURL,
          reuseExistingServer: !isCI,
          timeout: 120_000,
        },
      }
    : {};

export default defineConfig({
  testDir: './e2e',
  captureGitInfo: { diff: false },
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI && !isAdvisory ? 2 : 0,
  ...(isCIRunOfThisBuild ? { workers: CI_WORKERS } : {}),
  maxFailures: isStrictCI ? 10 : 0,
  globalTimeout:
    isStrictCI || isAdvisoryShard
      ? STRICT_GLOBAL_TIMEOUT
      : isAdvisoryLeg
        ? ADVISORY_GLOBAL_TIMEOUT
        : 0,
  reporter: [
    ...(isCI ? [['github']] as const : [['list']] as const),
    ...(isStrictCI || isAdvisoryShard
      ? ([['blob']] as const)
      : isCI || isAdvisory
        ? ([['html', { open: 'never' }]] as const)
        : []),
    ...(isAdvisory && !isAdvisoryShard ? ([['json']] as const) : []),
  ],
  ...(livenessExpectTimeout === undefined ? {} : { expect: { timeout: livenessExpectTimeout } }),
  use: {
    baseURL,
    ...(isLiveness
      ? { actionTimeout: 1000 }
      : isAdvisory
        ? { actionTimeout: ADVISORY_ACTION_TIMEOUT }
        : {}),
    trace: isAdvisory
      ? 'retain-on-first-failure'
      : isGateRun
        ? { mode: 'retain-on-failure-and-retries', snapshots: false, screenshots: false }
        : 'on-first-retry',
    ...protectionBypass,
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    {
      name: 'mobile-webkit',
      grep: /@webkit/,
      use: { ...devices['iPhone 14'], viewport: PHONE },
    },
  ],
  ...localServer,
});
