import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { collectInventory, readEvidence } from '../union-e2e-liveness';
import {
  compareTests,
  findUnionProblems,
  livenessWorkers,
  runAgainstEmptyPage,
  shardOptionsFromEnv,
} from '../verify-e2e-liveness';
import { REPO_ROOT } from '../run-command';

const FIXTURE_CONFIG = path.join(REPO_ROOT, 'fixtures/e2e-liveness/playwright.config.ts');

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('the E2E liveness command with Chromium', () => {
  it('rejects a spec that passes against the empty page', async () => {
    vi.stubEnv('E2E_LIVENESS_FIXTURE', 'no-assertions.spec.ts');

    const run = await runAgainstEmptyPage(REPO_ROOT, FIXTURE_CONFIG);

    expect(run.problems).toHaveLength(1);
    expect(run.problems[0]).toContain('passed against an empty page');
  });

  it('rejects a browser launch failure before the spec runs', async () => {
    vi.stubEnv('E2E_LIVENESS_FIXTURE', 'browser-failure.spec.ts');

    const run = await runAgainstEmptyPage(REPO_ROOT, FIXTURE_CONFIG);

    expect(run.problems).toEqual(expect.arrayContaining([
      expect.stringContaining('failed outside the spec'),
      expect.stringContaining('browserType.launch'),
      'the empty page was never requested, so the specs did not run against it.',
    ]));
  });

  it('runs the worker count it is given and still rejects a spec that passes', async () => {
    vi.stubEnv('E2E_LIVENESS_FIXTURE', 'no-assertions.spec.ts');
    vi.stubEnv('E2E_LIVENESS_WORKERS', '1');

    const run = await runAgainstEmptyPage(REPO_ROOT, FIXTURE_CONFIG);

    expect(run.report?.config.workers).toBe(1);
    expect(run.problems).toHaveLength(1);
  });

  it('proves liveness across two shards and judges their union', async () => {
    vi.stubEnv('E2E_LIVENESS_FIXTURE', 'failing-*.spec.ts');
    const directory = mkdtempSync(path.join(tmpdir(), 'e2e-liveness-evidence-'));

    try {
      const runs = [];
      for (const shard of [{ index: 1, total: 2 }, { index: 2, total: 2 }]) {
        runs.push(
          await runAgainstEmptyPage(REPO_ROOT, FIXTURE_CONFIG, {
            shard,
            evidenceFile: path.join(directory, `shard-${String(shard.index)}.json`),
          }),
        );
      }

      expect(runs.map((run) => run.problems)).toEqual([[], []]);
      const inventory = collectInventory(REPO_ROOT, ['--config', FIXTURE_CONFIG]).suites;
      expect(findUnionProblems(inventory, readEvidence(directory), 2)).toEqual([]);
      expect(findUnionProblems(inventory, readEvidence(directory), 3)).toEqual([
        'expected evidence from 3 shards, found 2.',
      ]);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it('writes evidence when a shard fails', async () => {
    vi.stubEnv('E2E_LIVENESS_FIXTURE', 'browser-failure.spec.ts');
    const directory = mkdtempSync(path.join(tmpdir(), 'e2e-liveness-evidence-'));
    const evidenceFile = path.join(directory, 'shard-1.json');

    try {
      const run = await runAgainstEmptyPage(REPO_ROOT, FIXTURE_CONFIG, { shard: { index: 1, total: 1 }, evidenceFile });

      expect(run.problems).not.toEqual([]);
      expect(JSON.parse(readFileSync(evidenceFile, 'utf8'))).toMatchObject({ requests: 0 });
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it('fetches nothing from origin when run as on a pull request', async () => {
    const directory = mkdtempSync(path.join(tmpdir(), 'e2e-liveness-git-'));
    const log = path.join(directory, 'git.log');
    const event = path.join(directory, 'event.json');
    writeFileSync(path.join(directory, 'git'), `#!/bin/sh\necho "$*" >> '${log}'\nexit 0\n`);
    chmodSync(path.join(directory, 'git'), 0o755);
    writeFileSync(
      event,
      JSON.stringify({ pull_request: { title: 'title', number: 1, base: { sha: 'abc123' } } }),
    );
    vi.stubEnv('E2E_LIVENESS_FIXTURE', 'no-assertions.spec.ts');
    vi.stubEnv('PATH', `${directory}${path.delimiter}${process.env['PATH'] ?? ''}`);
    vi.stubEnv('GITHUB_ACTIONS', 'true');
    vi.stubEnv('GITHUB_EVENT_PATH', event);

    try {
      const run = await runAgainstEmptyPage(REPO_ROOT, FIXTURE_CONFIG);

      expect(run.report).toBeDefined();
      const commands = existsSync(log) ? readFileSync(log, 'utf8').split('\n') : [];
      expect(commands.some((command) => command.startsWith('log '))).toBe(true);
      expect(commands.filter((command) => command.startsWith('fetch'))).toEqual([]);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it('runs every collected app spec against the empty page', { timeout: 0 }, async () => {
    vi.stubEnv('PLAYWRIGHT_JSON_OUTPUT_NAME', undefined);
    const collected = collectInventory(REPO_ROOT);
    const options = shardOptionsFromEnv(process.env);

    const run = await runAgainstEmptyPage(REPO_ROOT, undefined, options);

    expect(run.problems).toEqual([]);
    expect(run.report?.config.workers).toBe(livenessWorkers(process.env));
    const comparison = compareTests(collected.suites, run.report?.suites ?? []);
    expect(comparison.extra).toEqual([]);
    if (options.shard === undefined) expect(comparison.missing).toEqual([]);
  });
});
