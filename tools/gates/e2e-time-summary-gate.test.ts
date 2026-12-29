import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { summarizeTestTime } from '../e2e-time-summary';
import { bin, REPO_ROOT } from '../run-command';
import type { ReportSuite } from '../verify-e2e-liveness';

type FixtureTest = { readonly file: string; readonly attempts: readonly number[] };

const suiteOf = (...tests: readonly FixtureTest[]): readonly ReportSuite[] => [
  {
    title: 'file',
    specs: [],
    suites: [
      {
        title: 'described',
        specs: tests.map(({ file, attempts }, index) => ({
          title: `test ${String(index)}`,
          file,
          line: index + 1,
          column: 1,
          tests: [{ status: 'expected', results: attempts.map((duration) => ({ status: 'passed', errors: [], duration })) }],
        })),
      },
    ],
  },
];

const rowsUnder = (summary: string, header: string): readonly string[] => {
  const lines = summary.split('\n');
  const start = lines.indexOf(header);
  expect(start, `${header} is listed`).toBeGreaterThanOrEqual(0);
  const rows = lines.slice(start + 2);
  return rows.slice(0, rows.indexOf(''));
};

const SHARD_HEADER = '| Shard | Tests | Test time |';
const FILE_HEADER = '| Spec file | Tests | Test time |';

describe('the E2E test time summary', () => {
  const shards = [
    { shard: 2, suites: suiteOf({ file: 'b.spec.ts', attempts: [4000, 5000] }, { file: 'a.spec.ts', attempts: [1500] }) },
    { shard: 1, suites: suiteOf({ file: 'a.spec.ts', attempts: [2000] }, { file: 'c.spec.ts', attempts: [] }) },
  ];

  it('lists each shard in order with its test count and the time of every attempt, marking the slowest', () => {
    expect(rowsUnder(summarizeTestTime(shards), SHARD_HEADER)).toEqual([
      '| 1 | 2 | 2.0 s |',
      '| 2 | 2 | 10.5 s, **slowest** |',
    ]);
  });

  it('lists spec files by time across shards, slowest first', () => {
    expect(rowsUnder(summarizeTestTime(shards), FILE_HEADER)).toEqual([
      '| `b.spec.ts` | 1 | 9.0 s |',
      '| `a.spec.ts` | 2 | 3.5 s |',
      '| `c.spec.ts` | 1 | 0.0 s |',
    ]);
  });

  it('keeps the ten slowest spec files only', () => {
    const files = Array.from({ length: 12 }, (_, index) => ({ file: `f${String(index)}.spec.ts`, attempts: [(index + 1) * 1000] }));
    const rows = rowsUnder(summarizeTestTime([{ shard: 1, suites: suiteOf(...files) }]), FILE_HEADER);

    expect(rows).toHaveLength(10);
    expect(rows[0]).toBe('| `f11.spec.ts` | 1 | 12.0 s |');
    expect(rows[9]).toBe('| `f2.spec.ts` | 1 | 3.0 s |');
  });

  it('says that no shard reported when there is no report', () => {
    const summary = summarizeTestTime([]);

    expect(summary).toContain('No shard reported.');
    expect(summary).not.toContain(SHARD_HEADER);
  });
});

const COMMAND = path.join(REPO_ROOT, 'tools', 'e2e-time-summary.ts');

const sandbox = mkdtempSync(path.join(realpathSync(tmpdir()), 'e2e-time-summary-'));

afterAll(() => {
  rmSync(sandbox, { recursive: true, force: true });
});

const write = (name: string, content: string): void => {
  writeFileSync(path.join(sandbox, name), content);
};

const environment = (env: NodeJS.ProcessEnv): NodeJS.ProcessEnv => ({
  ...process.env,
  CI: undefined,
  GITHUB_ACTIONS: undefined,
  GITHUB_STEP_SUMMARY: undefined,
  ADVISORY_CHECK_SUMMARY: undefined,
  PLAYWRIGHT_JSON_OUTPUT_NAME: undefined,
  ...env,
});

describe('e2e-time-summary.ts, run over the blob reports of shards', () => {
  const blobs = path.join(sandbox, 'collected');

  const summarize = (directory: string) => {
    const summaryFile = path.join(sandbox, 'step-summary.md');
    rmSync(summaryFile, { force: true });
    const result = spawnSync(process.execPath, [COMMAND, directory], {
      cwd: sandbox,
      encoding: 'utf8',
      env: environment({ GITHUB_STEP_SUMMARY: summaryFile }),
    });
    return { status: result.status, stderr: result.stderr, summary: readFileSync(summaryFile, 'utf8') };
  };

  it('appends the time of each shard that reported to the step summary and names with its reason each blob it leaves out', () => {
    symlinkSync(path.join(REPO_ROOT, 'node_modules'), path.join(sandbox, 'node_modules'));
    mkdirSync(path.join(sandbox, 'e2e'));
    mkdirSync(blobs);
    write('package.json', '{ "type": "module" }\n');
    write('playwright.config.ts', "export default { testDir: './e2e', fullyParallel: true };\n");
    write(
      'e2e/timed.spec.ts',
      "import { test } from '@playwright/test';\n\ntest('first', () => {});\ntest('second', () => {});\n",
    );
    const shard = spawnSync(bin('playwright'), ['test', '--reporter', 'blob', '--shard', '2/2'], {
      cwd: sandbox,
      encoding: 'utf8',
      env: environment({}),
    });
    expect(shard.status, shard.stdout + shard.stderr).toBe(0);
    for (const file of readdirSync(path.join(sandbox, 'blob-report'))) {
      copyFileSync(path.join(sandbox, 'blob-report', file), path.join(blobs, file.replace('report-', 'report-890ef5e-')));
    }
    writeFileSync(path.join(blobs, 'report-1.zip'), 'not a zip');
    writeFileSync(path.join(blobs, 'report.zip'), 'not a zip');

    const result = summarize(blobs);

    expect(result.status, result.stderr).toBe(0);
    expect(rowsUnder(result.summary, SHARD_HEADER)).toEqual([expect.stringMatching(/^\| 2 \| 1 \| \d+\.\d s, \*\*slowest\*\* \|$/)]);
    expect(rowsUnder(result.summary, FILE_HEADER)).toEqual([expect.stringMatching(/^\| `timed\.spec\.ts` \| 1 \| /)]);
    expect(result.summary).toMatch(/^Unreadable blob report: report-1\.zip \(exit status [1-9].*\)$/m);
    expect(result.summary).toContain('Blob report left out: report.zip (its name carries no shard number)');
  });

  it('says that no shard reported when the directory is missing', () => {
    const result = summarize(path.join(sandbox, 'absent'));

    expect(result.status, result.stderr).toBe(0);
    expect(result.summary).toContain('No shard reported.');
  });
});
