import { type ChildProcess, spawn, spawnSync } from 'node:child_process';
import {
  appendFileSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { classifySpecFiles, compareWithBase, compareWithBaseline } from '../run-advisory-specs';
import { type LivenessReport, specsIn } from '../verify-e2e-liveness';
import { REPO_ROOT } from '../run-command';

const COMMAND = path.join(REPO_ROOT, 'tools', 'run-advisory-specs.ts');

const sandbox = mkdtempSync(path.join(realpathSync(tmpdir()), 'advisory-specs-'));

afterAll(() => {
  rmSync(sandbox, { recursive: true, force: true });
});

const git = (cwd: string, ...args: string[]): string => {
  const result = spawnSync(
    'git',
    ['-c', 'user.name=gate', '-c', 'user.email=gate@example.invalid', '-c', 'init.defaultBranch=main', ...args],
    { cwd, encoding: 'utf8' },
  );
  expect(result.status, result.stderr).toBe(0);
  return result.stdout.trim();
};

const write = (repository: string, file: string, content: string): void => {
  mkdirSync(path.dirname(path.join(repository, file)), { recursive: true });
  writeFileSync(path.join(repository, file), content);
};

const commit = (repository: string, message: string): void => {
  git(repository, 'add', '--all');
  git(repository, 'commit', '--quiet', '--allow-empty', '-m', message);
};

let repositories = 0;
const newRepository = (): string => {
  repositories += 1;
  const repository = path.join(sandbox, `repo-${String(repositories)}`);
  mkdirSync(repository);
  git(repository, 'init', '--quiet');
  return repository;
};

const requirement = (name: string): string =>
  [
    `import { expect, test } from '@playwright/test';`,
    '',
    `test.describe('${name}', () => {`,
    ...Array.from({ length: 8 }, (_, line) => `  test('${name} holds ${String(line)}', () => { expect(${String(line)}).toBe(${String(line)}); });`),
    '});',
    '',
  ].join('\n');

const groupsOf = (repository: string, base = 'main'): unknown => {
  const comparison = compareWithBase(repository, base);
  return comparison.ok ? comparison.classification : comparison.problem;
};

describe('classifySpecFiles', () => {
  it('counts only spec files under e2e/, so helpers never decide a group', () => {
    expect(
      classifySpecFiles(
        ['e2e/kept.spec.ts', 'e2e/helper.ts', 'README.md'],
        ['e2e/kept.spec.ts', 'e2e/helper.ts', 'e2e/new-helper.ts', 'tools/new.test.ts', 'e2e/added.spec.ts'],
        [],
      ),
    ).toEqual({ existing: ['e2e/kept.spec.ts'], feature: ['e2e/added.spec.ts'], removed: [] });
  });

  it('treats a helper renamed into a spec file as an added spec', () => {
    expect(
      classifySpecFiles(['e2e/helper.ts'], ['e2e/helper.spec.ts'], [{ from: 'e2e/helper.ts', to: 'e2e/helper.spec.ts' }]),
    ).toEqual({ existing: [], feature: ['e2e/helper.spec.ts'], removed: [] });
  });

  it('lists a spec file renamed into a helper as removed', () => {
    expect(
      classifySpecFiles(['e2e/old.spec.ts'], ['e2e/old.ts'], [{ from: 'e2e/old.spec.ts', to: 'e2e/old.ts' }]),
    ).toEqual({ existing: [], feature: [], removed: ['e2e/old.spec.ts'] });
  });
});

type FixtureTest = readonly [title: string, status: string, project?: string];

const NOT_RUN = 'not run';

const reported = (status: string): { readonly status: string; readonly expectedStatus: string } =>
  status === NOT_RUN
    ? { status: 'skipped', expectedStatus: 'passed' }
    : { status, expectedStatus: status === 'skipped' ? 'skipped' : 'passed' };

const reportOf = (...tests: readonly FixtureTest[]): LivenessReport => ({
  config: { rootDir: '/fixture' },
  errors: [],
  suites: [
    {
      title: 'feature.spec.ts',
      specs: [],
      suites: [
        {
          title: 'the feature',
          specs: [...new Set(tests.map(([title]) => title))].map((title) => ({
            title,
            file: 'feature.spec.ts',
            line: 1,
            column: 1,
            tests: tests
              .filter(([name]) => name === title)
              .map(([, status, projectName]) => ({ ...reported(status), results: [], ...(projectName === undefined ? {} : { projectName }) })),
          })),
        },
      ],
    },
  ],
});

const reportFile = (name: string, content: unknown): string => {
  const file = path.join(sandbox, name);
  writeFileSync(file, typeof content === 'string' ? content : JSON.stringify(content));
  return file;
};

const groupOf = (lines: readonly string[], heading: string): readonly string[] => {
  const start = lines.findIndex((line) => line.startsWith(`${heading} (`));
  expect(start, `${heading} is listed`).toBeGreaterThanOrEqual(0);
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => !line.startsWith('  '));
  return [lines[start] ?? '', ...(end === -1 ? rest : rest.slice(0, end))];
};

describe('compareWithBaseline, against JSON report fixtures', () => {
  const baseline = reportFile(
    'baseline.json',
    reportOf(
      ['gains', 'unexpected'],
      ['loses', 'expected'],
      ['steady', 'expected'],
      ['stuck', 'unexpected'],
      ['skips', 'expected'],
      ['wakes', 'skipped'],
      ['wobbles', 'expected'],
      ['vanishes', 'expected'],
    ),
  );
  const run = reportOf(
    ['gains', 'expected'],
    ['loses', 'unexpected'],
    ['steady', 'expected'],
    ['stuck', 'unexpected'],
    ['skips', 'skipped'],
    ['wakes', 'unexpected'],
    ['wobbles', 'flaky'],
    ['fresh', 'expected'],
  );
  const lines = compareWithBaseline(baseline, run);
  const key = (title: string): string => `feature.spec.ts > the feature > ${title}`;

  it('lists a test that turned to passing with both states', () => {
    expect(groupOf(lines, 'Turned to passing')).toEqual([
      'Turned to passing (1):',
      `  ${key('gains')}: baseline failed, this run passed`,
    ]);
  });

  it('lists a test that went from passed to failed as turned to failing', () => {
    expect(groupOf(lines, 'Turned to failing')).toEqual([
      'Turned to failing (1):',
      `  ${key('loses')}: baseline passed, this run failed`,
    ]);
  });

  it('lists tests whose state held as unchanged, failing ones included', () => {
    expect(groupOf(lines, 'Unchanged')).toEqual([
      'Unchanged (2):',
      `  ${key('steady')}: baseline passed, this run passed`,
      `  ${key('stuck')}: baseline failed, this run failed`,
    ]);
  });

  it('lists every other change of state apart, a passed test now skipped included', () => {
    expect(groupOf(lines, 'Other change')).toEqual([
      'Other change (3):',
      `  ${key('skips')}: baseline passed, this run skipped`,
      `  ${key('wakes')}: baseline skipped, this run failed`,
      `  ${key('wobbles')}: baseline passed, this run flaky`,
    ]);
  });

  it('lists a test the baseline lacks as new, with its state on this run', () => {
    expect(groupOf(lines, 'New, absent from the baseline')).toEqual([
      'New, absent from the baseline (1):',
      `  ${key('fresh')}: baseline none, this run passed`,
    ]);
  });

  it('lists a test the run lacks as gone, with its state on the baseline', () => {
    expect(groupOf(lines, 'Gone, on the baseline and absent from this run')).toEqual([
      'Gone, on the baseline and absent from this run (1):',
      `  ${key('vanishes')}: baseline passed, this run none`,
    ]);
  });

  describe('with tests that did not run', () => {
    const unrunBaseline = reportFile(
      'unrun-baseline.json',
      reportOf(
        ['both', NOT_RUN],
        ['before only', NOT_RUN],
        ['now only', 'expected'],
        ['parked', 'skipped'],
        ['fine', 'expected'],
        ['broken', 'unexpected'],
      ),
    );
    const unrunRun = reportOf(
      ['both', NOT_RUN],
      ['before only', 'expected'],
      ['now only', NOT_RUN],
      ['parked', 'skipped'],
      ['fine', 'expected'],
      ['broken', 'unexpected'],
    );
    const unrunLines = compareWithBaseline(unrunBaseline, unrunRun);

    it('lists a test that did not run on either side as inconclusive, never as turned to passing or failing', () => {
      expect(groupOf(unrunLines, 'Inconclusive')).toEqual([
        'Inconclusive (3):',
        `  ${key('before only')}: baseline not run, this run passed`,
        `  ${key('both')}: baseline not run, this run not run`,
        `  ${key('now only')}: baseline passed, this run not run`,
      ]);
      expect(groupOf(unrunLines, 'Turned to passing')).toEqual(['Turned to passing (0):', '  none']);
      expect(groupOf(unrunLines, 'Turned to failing')).toEqual(['Turned to failing (0):', '  none']);
    });

    it('keeps a deliberately skipped test apart from one that did not run', () => {
      expect(groupOf(unrunLines, 'Unchanged')).toEqual([
        'Unchanged (3):',
        `  ${key('broken')}: baseline failed, this run failed`,
        `  ${key('fine')}: baseline passed, this run passed`,
        `  ${key('parked')}: baseline skipped, this run skipped`,
      ]);
    });

    it('says the baseline is incomplete when any of its tests did not run', () => {
      expect(unrunLines[0]).toBe(
        'Comparison with the baseline report, which is incomplete: 2 of its tests did not run, and are inconclusive where this run has them:',
      );
      expect(lines[0]).toBe('Comparison with the baseline report:');
    });

    it('does not call the baseline incomplete when only this run left tests unrun', () => {
      const complete = reportFile('complete-baseline.json', reportOf(['fine', 'expected'], ['now only', 'expected']));

      const result = compareWithBaseline(complete, unrunRun);

      expect(result[0]).toBe('Comparison with the baseline report:');
      expect(groupOf(result, 'Inconclusive')).toEqual([
        'Inconclusive (1):',
        `  ${key('now only')}: baseline passed, this run not run`,
      ]);
    });
  });

  describe('with a spec run in two projects', () => {
    const projectBaseline = reportFile(
      'projects-baseline.json',
      reportOf(
        ['builds', 'unexpected', 'chromium'],
        ['builds', 'unexpected', 'mobile-webkit'],
        ['regresses', 'unexpected', 'chromium'],
        ['regresses', 'expected', 'mobile-webkit'],
        ['dropped', 'expected', 'chromium'],
        ['dropped', 'expected', 'mobile-webkit'],
      ),
    );
    const projectRun = reportOf(
      ['builds', 'expected', 'chromium'],
      ['builds', 'unexpected', 'mobile-webkit'],
      ['regresses', 'unexpected', 'chromium'],
      ['regresses', 'unexpected', 'mobile-webkit'],
      ['dropped', 'expected', 'chromium'],
      ['added', 'expected', 'chromium'],
    );
    const projectLines = compareWithBaseline(projectBaseline, projectRun);

    it('compares each project on its own, so progress in one shows beside a failure in the other', () => {
      expect(groupOf(projectLines, 'Turned to passing')).toEqual([
        'Turned to passing (1):',
        `  ${key('builds')} [chromium]: baseline failed, this run passed`,
      ]);
      expect(groupOf(projectLines, 'Unchanged')).toEqual([
        'Unchanged (3):',
        `  ${key('builds')} [mobile-webkit]: baseline failed, this run failed`,
        `  ${key('dropped')} [chromium]: baseline passed, this run passed`,
        `  ${key('regresses')} [chromium]: baseline failed, this run failed`,
      ]);
    });

    it('lists a regression in one project as turned to failing', () => {
      expect(groupOf(projectLines, 'Turned to failing')).toEqual([
        'Turned to failing (1):',
        `  ${key('regresses')} [mobile-webkit]: baseline passed, this run failed`,
      ]);
    });

    it('lists a test present in one project only as new or gone', () => {
      expect(groupOf(projectLines, 'New, absent from the baseline')).toEqual([
        'New, absent from the baseline (1):',
        `  ${key('added')} [chromium]: baseline none, this run passed`,
      ]);
      expect(groupOf(projectLines, 'Gone, on the baseline and absent from this run')).toEqual([
        'Gone, on the baseline and absent from this run (1):',
        `  ${key('dropped')} [mobile-webkit]: baseline passed, this run none`,
      ]);
    });
  });

  it.each([
    ['is missing', path.join(sandbox, 'absent.json'), 'does not exist'],
    ['is not JSON', reportFile('garbled.json', '{ not json'), 'cannot be read as JSON'],
    ['is not a report', reportFile('other.json', { hello: 'world' }), 'is not a Playwright JSON report'],
    ['has an empty suite', reportFile('empty-suite.json', { suites: [{}] }), 'not those of a Playwright JSON report'],
    ['has a null suite', reportFile('null-suite.json', { suites: [null] }), 'not those of a Playwright JSON report'],
    [
      'has a spec with no tests',
      reportFile('no-tests.json', { suites: [{ specs: [{ title: 'x' }] }] }),
      'not those of a Playwright JSON report',
    ],
    [
      'has a malformed nested suite',
      reportFile('nested.json', { suites: [{ specs: [], suites: [{ specs: 'x' }] }] }),
      'not those of a Playwright JSON report',
    ],
  ])('reports a baseline that %s as no baseline and lists every test as new', (_name, file, reason) => {
    const result = compareWithBaseline(file, run);

    expect(result[0]).toMatch(/^No baseline: .*/);
    expect(result[0]).toContain(reason);
    expect(result.join('\n')).not.toContain('Turned to');
    expect(result.join('\n')).not.toContain('Unchanged');
    expect(groupOf(result, 'New, absent from the baseline')).toHaveLength(9);
  });
});

describe('compareWithBase, against real Git histories', () => {
  const repository = newRepository();

  beforeAll(() => {
    for (const name of ['kept', 'edited', 'renamed', 'removed', 'retired']) {
      write(repository, `e2e/${name}.spec.ts`, requirement(name));
    }
    write(repository, 'e2e/helper.ts', 'export const helper = 1;\n');
    commit(repository, 'inherited');
    git(repository, 'branch', 'milestone/x');

    git(repository, 'switch', '--quiet', 'milestone/x');
    write(repository, 'e2e/added.spec.ts', requirement('added'));
    appendFileSync(path.join(repository, 'e2e/edited.spec.ts'), `test('appended', () => {});\n`);
    write(repository, 'e2e/helper.ts', 'export const helper = 2;\n');
    write(repository, 'e2e/new-helper.ts', 'export const extracted = 1;\n');
    git(repository, 'mv', 'e2e/renamed.spec.ts', 'e2e/renamed-now.spec.ts');
    git(repository, 'rm', '--quiet', 'e2e/removed.spec.ts');
    commit(repository, 'milestone work');

    git(repository, 'switch', '--quiet', 'main');
    write(repository, 'e2e/on-main.spec.ts', requirement('on-main'));
    git(repository, 'rm', '--quiet', 'e2e/retired.spec.ts');
    commit(repository, 'main advances');
    git(repository, 'switch', '--quiet', 'milestone/x');
  });

  it('classifies additions as Feature specs, and edits and recognized renames as existing specs', () => {
    expect(groupsOf(repository)).toEqual({
      feature: ['e2e/added.spec.ts'],
      existing: ['e2e/edited.spec.ts', 'e2e/kept.spec.ts', 'e2e/renamed-now.spec.ts', 'e2e/retired.spec.ts'],
      removed: ['e2e/removed.spec.ts'],
    });
  });

  it('keeps the baseline the milestone inherited while main advances unmerged', () => {
    const before = groupsOf(repository);
    git(repository, 'switch', '--quiet', 'main');
    write(repository, 'e2e/later-on-main.spec.ts', requirement('later'));
    commit(repository, 'main advances again');
    git(repository, 'switch', '--quiet', 'milestone/x');

    expect(groupsOf(repository)).toEqual(before);
  });

  it('moves what main added into the existing specs once main is merged into the milestone', () => {
    git(repository, 'merge', '--quiet', '--no-edit', 'main');

    expect(groupsOf(repository)).toEqual({
      feature: ['e2e/added.spec.ts'],
      existing: [
        'e2e/edited.spec.ts',
        'e2e/kept.spec.ts',
        'e2e/later-on-main.spec.ts',
        'e2e/on-main.spec.ts',
        'e2e/renamed-now.spec.ts',
      ],
      removed: ['e2e/removed.spec.ts'],
    });
  });

  it('puts every current spec in the existing group when no spec file was added', () => {
    git(repository, 'switch', '--quiet', '--create', 'milestone/edits-only', 'main');
    appendFileSync(path.join(repository, 'e2e/kept.spec.ts'), `test('appended', () => {});\n`);
    commit(repository, 'edit only');

    expect(groupsOf(repository)).toEqual({
      feature: [],
      existing: [
        'e2e/edited.spec.ts',
        'e2e/kept.spec.ts',
        'e2e/later-on-main.spec.ts',
        'e2e/on-main.spec.ts',
        'e2e/removed.spec.ts',
        'e2e/renamed.spec.ts',
      ],
      removed: [],
    });
  });

  it('fails visibly when the base reference does not exist', () => {
    expect(groupsOf(repository, 'origin/main')).toContain('origin/main does not name a commit here');
  });

  it('fails visibly when the base shares no history with HEAD', () => {
    git(repository, 'switch', '--quiet', '--orphan', 'unrelated');
    write(repository, 'e2e/alone.spec.ts', requirement('alone'));
    commit(repository, 'unrelated');

    expect(groupsOf(repository)).toContain('main and HEAD have no merge-base');
  });

  it('fails visibly, naming the shallow clone, when the history is too short', () => {
    const clone = path.join(sandbox, 'shallow');
    git(sandbox, 'clone', '--quiet', '--depth', '1', '--branch', 'milestone/x', `file://${repository}`, clone);
    git(clone, 'fetch', '--quiet', '--depth', '1', 'origin', 'main:refs/remotes/origin/main');

    const problem = groupsOf(clone, 'origin/main');

    expect(problem).toContain('origin/main and HEAD have no merge-base');
    expect(problem).toContain('shallow');
  });

  it('fails visibly when Git cannot read the merge-base tree', () => {
    const broken = newRepository();
    write(broken, 'e2e/kept.spec.ts', requirement('kept'));
    commit(broken, 'inherited');
    const tree = git(broken, 'rev-parse', 'HEAD:e2e');
    git(broken, 'switch', '--quiet', '--create', 'milestone/x');
    write(broken, 'e2e/added.spec.ts', requirement('added'));
    commit(broken, 'added');
    unlinkSync(path.join(broken, '.git', 'objects', tree.slice(0, 2), tree.slice(2)));

    expect(groupsOf(broken)).toMatch(/^git ls-tree .* failed: /);
  });
});

type Run = { readonly status: number; readonly stdout: string; readonly stderr: string };

const advisoryEnvironment = (env: NodeJS.ProcessEnv): NodeJS.ProcessEnv => ({
  ...process.env,
  CI: undefined,
  E2E_LIVENESS: '1',
  E2E_BASE_URL: undefined,
  E2E_ADVISORY: undefined,
  PLAYWRIGHT_JSON_OUTPUT_NAME: undefined,
  PLAYWRIGHT_HTML_OUTPUT_DIR: undefined,
  GITHUB_ACTIONS: undefined,
  GITHUB_STEP_SUMMARY: undefined,
  ADVISORY_CHECK_SUMMARY: undefined,
  ...env,
});

const FIXTURE_CONFIG = 'playwright.advisory-fixture.config.ts';

const prepareFixture = (repository: string): void => {
  symlinkSync(path.join(REPO_ROOT, 'node_modules'), path.join(repository, 'node_modules'));
  write(repository, '.gitignore', 'node_modules\ntest-results/\nplaywright-report/\n');
  write(
    repository,
    FIXTURE_CONFIG,
    [
      `import { defineConfig } from '@playwright/test';`,
      `import base from ${JSON.stringify(path.join(REPO_ROOT, 'playwright.config.ts'))};`,
      '',
      `export default defineConfig({ ...base, testDir: './e2e', webServer: [] });`,
      '',
    ].join('\n'),
  );
};

const executedIn = (repository: string, group: string): readonly string[] =>
  specsIn(
    (JSON.parse(
      readFileSync(path.join(repository, 'test-results', `advisory-${group}`, 'report.json'), 'utf8'),
    ) as LivenessReport).suites,
  )
    .map((spec) => `${spec.file} ${spec.title} ${spec.tests.map((test) => `${test.status}x${String(test.results.length)}`).join()}`)
    .sort();

describe('run-advisory-specs.ts, run as CI runs it', () => {
  const repository = newRepository();
  const config = path.join(repository, FIXTURE_CONFIG);

  const run = (...args: string[]): Run => runIn({ CI: 'true' }, ...args);

  const runIn = (env: NodeJS.ProcessEnv, ...args: string[]): Run => {
    const result = spawnSync(process.execPath, [COMMAND, ...args], {
      cwd: repository,
      encoding: 'utf8',
      env: advisoryEnvironment(env),
    });
    return { status: result.status ?? -1, stdout: result.stdout, stderr: result.stderr };
  };

  const executed = (group: string): readonly string[] => executedIn(repository, group);

  beforeAll(() => {
    prepareFixture(repository);
    write(repository, 'e2e/helper.ts', `export const answer = (): number => 42;\n`);
    write(
      repository,
      'e2e/inherited.spec.ts',
      [
        `import { expect, test } from '@playwright/test';`,
        `import { answer } from './helper';`,
        '',
        `test('inherited answers', () => { expect(answer()).toBe(42); });`,
        `test('inherited gives up on an action after ten seconds', ({}, testInfo) => { expect(testInfo.project.use.actionTimeout).toBe(10000); });`,
        '',
      ].join('\n'),
    );
    commit(repository, 'inherited');

    git(repository, 'switch', '--quiet', '--create', 'milestone/x');
    write(repository, 'e2e/helper.ts', `export const answer = (): number => 40 + 2;\n`);
    appendFileSync(
      path.join(repository, 'e2e/inherited.spec.ts'),
      `test('inherited still answers', () => { expect(answer()).toBe(42); });\n`,
    );
    write(
      repository,
      'e2e/added.spec.ts',
      [
        `import { expect, test } from '@playwright/test';`,
        '',
        `test('added is built', () => { expect(1).toBe(1); });`,
        `test('added is not built yet', () => { expect('built').toBe('missing'); });`,
        '',
      ].join('\n'),
    );
    commit(repository, 'milestone work');
  });

  it('runs only the added spec files once each, and keeps their failure', () => {
    const result = run('feature', '--base', 'main', '--config', config);

    expect(result.status, result.stdout + result.stderr).toBe(1);
    expect(executed('feature')).toEqual([
      'added.spec.ts added is built expectedx1',
      'added.spec.ts added is not built yet unexpectedx1',
    ]);
    expect(result.stdout).toContain('Feature specs, spec files added since the merge-base (1):\n  e2e/added.spec.ts');
    expect(result.stderr).toContain('Feature specs: 1 passed, 1 failed, 0 flaky, 0 skipped, 0 not run, from 1 of 1 selected spec files.');
  });

  it('writes the comparison to the job summary when the runner provides one, and only then', () => {
    const summary = path.join(sandbox, 'job-summary.md');
    const missing = path.join(sandbox, 'absent.json');
    const quiet = run('feature', '--base', 'main', '--config', config, '--baseline', missing);
    expect(existsSync(summary)).toBe(false);

    const reported = runIn({ CI: 'true', GITHUB_STEP_SUMMARY: summary }, 'feature', '--base', 'main', '--config', config, '--baseline', missing);
    const written = readFileSync(summary, 'utf8');

    expect(reported.status).toBe(quiet.status);
    expect(written).toContain('### Feature specs');
    expect(written).toContain('No baseline:');
    expect(written).toContain('New, absent from the baseline (2):');
  });

  it('writes the same comparison to the check summary file when the workflow names one', () => {
    const jobSummary = path.join(sandbox, 'job-summary-same.md');
    const checkSummary = path.join(sandbox, 'check-summary.md');
    const missing = path.join(sandbox, 'absent.json');

    runIn({ CI: 'true', GITHUB_STEP_SUMMARY: jobSummary, ADVISORY_CHECK_SUMMARY: checkSummary }, 'feature', '--base', 'main', '--config', config, '--baseline', missing);

    expect(readFileSync(checkSummary, 'utf8')).toBe(readFileSync(jobSummary, 'utf8'));
    expect(readFileSync(checkSummary, 'utf8')).toContain('No baseline:');
  });

  it('adds the comparison with a baseline report and leaves the exit status alone', () => {
    const baseline = reportFile(
      'cli-baseline.json',
      JSON.parse(readFileSync(path.join(repository, 'test-results', 'advisory-feature', 'report.json'), 'utf8')),
    );
    const without = run('feature', '--base', 'main', '--config', config);
    const withBaseline = run('feature', '--base', 'main', '--config', config, '--baseline', baseline);
    const unreadable = run('feature', '--base', 'main', '--config', config, '--baseline', path.join(sandbox, 'absent.json'));

    expect(withBaseline.status).toBe(without.status);
    expect(unreadable.status).toBe(without.status);
    expect(without.stderr).not.toContain('baseline');
    expect(withBaseline.stderr).toContain('Unchanged (2):');
    expect(unreadable.stderr).toContain('No baseline:');
  });

  it('keeps the first failed attempt trace and the HTML report under the group', () => {
    const outputs = readdirSync(path.join(repository, 'test-results', 'advisory-feature'), { recursive: true }).map(String);
    expect(outputs.filter((file) => file.endsWith('trace.zip'))).toHaveLength(1);
    expect(existsSync(path.join(repository, 'playwright-report', 'advisory-feature', 'index.html'))).toBe(true);
  });

  it('writes the HTML report outside CI too, so the group can be read before CI runs it', () => {
    rmSync(path.join(repository, 'playwright-report'), { recursive: true, force: true });

    const result = runIn({}, 'feature', '--base', 'main', '--config', config);

    expect(result.status, result.stdout + result.stderr).toBe(1);
    expect(existsSync(path.join(repository, 'playwright-report', 'advisory-feature', 'index.html'))).toBe(true);
    expect(executed('feature')).toEqual([
      'added.spec.ts added is built expectedx1',
      'added.spec.ts added is not built yet unexpectedx1',
    ]);
  });

  it('runs the inherited spec files, edited ones included, against the current helpers', () => {
    const result = run('existing', '--base', 'main', '--config', config);

    expect(result.status, result.stdout + result.stderr).toBe(0);
    expect(executed('existing')).toEqual([
      'inherited.spec.ts inherited answers expectedx1',
      'inherited.spec.ts inherited gives up on an action after ten seconds expectedx1',
      'inherited.spec.ts inherited still answers expectedx1',
    ]);
    expect(result.stdout).toContain('Existing specs: 3 passed, 0 failed, 0 flaky, 0 skipped, 0 not run, from 1 of 1 selected spec files.');
    expect(existsSync(path.join(repository, 'playwright-report', 'advisory-existing', 'index.html'))).toBe(true);
    expect(existsSync(path.join(repository, 'playwright-report', 'advisory-feature', 'index.html'))).toBe(true);
    expect(executed('feature')).toHaveLength(2);
  });

  it('reports an empty group as skipped and never starts Playwright', () => {
    git(repository, 'switch', '--quiet', '--create', 'milestone/edits-only', 'main');
    appendFileSync(path.join(repository, 'e2e/inherited.spec.ts'), `test('appended', () => {});\n`);
    commit(repository, 'edit only');
    rmSync(path.join(repository, 'test-results'), { recursive: true, force: true });

    const result = run('feature', '--base', 'main', '--config', config);

    expect(result.status, result.stdout + result.stderr).toBe(0);
    expect(result.stdout).toContain('No feature specs to run, so Playwright was not started. Skipped.');
    expect(existsSync(path.join(repository, 'test-results'))).toBe(false);
  });

  it('fails without running anything when the base reference is missing', () => {
    const result = run('existing', '--config', config);

    expect(result.status).toBe(2);
    expect(result.stderr).toContain('Existing specs were not run: the comparison failed.');
    expect(result.stderr).toContain('origin/main does not name a commit here');
    expect(existsSync(path.join(repository, 'test-results'))).toBe(false);
  });

  it('fails when a selected spec file is missing from the working tree', () => {
    unlinkSync(path.join(repository, 'e2e/inherited.spec.ts'));
    const result = run('existing', '--base', 'main', '--config', config);
    git(repository, 'checkout', '--', 'e2e/inherited.spec.ts');

    expect(result.status).toBe(2);
    expect(result.stderr).toContain('the selection is unusable');
    expect(existsSync(path.join(repository, 'test-results'))).toBe(false);
  });

  it('reports a run that wrote no report as incomplete', () => {
    write(repository, 'broken.config.ts', `throw new Error('configuration cannot load');\n`);

    const result = run('existing', '--base', 'main', '--config', path.join(repository, 'broken.config.ts'));

    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('Existing specs are incomplete: Playwright wrote no report');
  });

  it('fails when the selected files never ran under the configuration given', () => {
    write(
      repository,
      'elsewhere.config.ts',
      [
        `import { defineConfig } from '@playwright/test';`,
        `import base from ${JSON.stringify(path.join(REPO_ROOT, 'playwright.config.ts'))};`,
        '',
        `export default defineConfig({ ...base, testDir: './elsewhere', webServer: [] });`,
        '',
      ].join('\n'),
    );
    write(repository, 'elsewhere/inherited.spec.ts', `import { test } from '@playwright/test';\ntest('elsewhere', () => {});\n`);

    const result = run('existing', '--base', 'main', '--config', path.join(repository, 'elsewhere.config.ts'));

    expect(result.status).toBe(1);
    expect(result.stderr).toContain('selected but never run: e2e/inherited.spec.ts');
    expect(result.stderr).toContain('run but never selected: e2e/../elsewhere/inherited.spec.ts');
  });

  it('rejects a group it does not know', () => {
    const result = run('everything');

    expect(result.status).toBe(2);
    expect(result.stderr).toContain('Usage: run-advisory-specs.ts <existing|feature>');
  });
});

describe('run-advisory-specs.ts, run in shards and aggregated as CI runs it', () => {
  const repository = newRepository();
  const config = path.join(repository, FIXTURE_CONFIG);
  const blobs = path.join(repository, 'blob-report');
  const merged = path.join(repository, 'merged-blobs');

  const run = (...args: string[]): Run => runIn({ CI: 'true' }, ...args);

  const runIn = (env: NodeJS.ProcessEnv, ...args: string[]): Run => {
    const result = spawnSync(process.execPath, [COMMAND, ...args], {
      cwd: repository,
      encoding: 'utf8',
      env: advisoryEnvironment(env),
    });
    return { status: result.status ?? -1, stdout: result.stdout, stderr: result.stderr };
  };

  const specFile = (name: string, failing: boolean): string =>
    [
      `import { expect, test } from '@playwright/test';`,
      '',
      ...Array.from({ length: failing ? 4 : 5 }, (_, index) => `test('${name} ${String(index)}', () => { expect(${String(index)}).toBe(${String(index)}); });`),
      ...(failing ? [`test('${name} breaks', () => { expect('built').toBe('missing'); });`] : []),
      '',
    ].join('\n');

  const collected = path.join(repository, 'collected-blobs');

  const shardRun = (index: number): Run => {
    const result = run('existing', '--base', 'main', '--config', config, '--shard', `${String(index)}/2`);
    const [blob] = readdirSync(blobs);
    mkdirSync(collected, { recursive: true });
    if (blob !== undefined) copyFileSync(path.join(blobs, blob), path.join(collected, blob));
    return result;
  };

  const shardBlob = (index: number): string => {
    const found = readdirSync(collected).find((file) => file.endsWith(`-${String(index)}.zip`));
    return path.join(collected, found ?? `missing-${String(index)}.zip`);
  };

  const aggregate = (directory = merged): Run => run('existing', '--base', 'main', '--config', config, '--blobs', directory);

  const gatherBlobs = (...indexes: number[]): void => {
    rmSync(merged, { recursive: true, force: true });
    mkdirSync(merged, { recursive: true });
    for (const index of indexes) copyFileSync(shardBlob(index), path.join(merged, path.basename(shardBlob(index))));
  };

  beforeAll(() => {
    prepareFixture(repository);
    write(repository, 'e2e/first.spec.ts', specFile('first', false));
    write(repository, 'e2e/second.spec.ts', specFile('second', true));
    commit(repository, 'inherited');
    git(repository, 'switch', '--quiet', '--create', 'milestone/y');
    write(repository, 'e2e/added.spec.ts', specFile('added', false));
    commit(repository, 'milestone work');
  });

  it('reports the same tally and failures from two shards and an aggregate as from the whole group, and leaves one merged report', () => {
    const whole = run('existing', '--base', 'main', '--config', config);
    const wholeReport = readFileSync(path.join(repository, 'test-results', 'advisory-existing', 'report.json'), 'utf8');
    rmSync(path.join(repository, 'test-results'), { recursive: true, force: true });
    rmSync(path.join(repository, 'playwright-report'), { recursive: true, force: true });

    const firstShard = shardRun(1);
    const secondShard = shardRun(2);
    gatherBlobs(1, 2);
    const result = aggregate();

    expect(whole.status).toBe(1);
    expect(firstShard.status, firstShard.stdout + firstShard.stderr).toBe(0);
    expect(secondShard.status, secondShard.stdout + secondShard.stderr).toBe(1);
    expect(result.status, result.stdout + result.stderr).toBe(1);
    expect(result.stderr).toContain('Existing specs: 9 passed, 1 failed, 0 flaky, 0 skipped, 0 not run, from 2 of 2 selected spec files.');
    expect(whole.stderr).toContain('Existing specs: 9 passed, 1 failed, 0 flaky, 0 skipped, 0 not run, from 2 of 2 selected spec files.');
    expect(executedIn(repository, 'existing')).toEqual(
      specsIn((JSON.parse(wholeReport) as LivenessReport).suites)
        .map((spec) => `${spec.file} ${spec.title} ${spec.tests.map((test) => `${test.status}x${String(test.results.length)}`).join()}`)
        .sort(),
    );
    expect(existsSync(path.join(repository, 'playwright-report', 'advisory-existing', 'index.html'))).toBe(true);
  });

  it('judges nothing in a shard run and leaves a blob report with Playwright status', () => {
    const result = shardRun(1);

    expect(result.status, result.stdout + result.stderr).toBe(0);
    expect(result.stdout).toContain('Nothing is judged here.');
    expect(result.stdout).not.toContain('selected spec files');
    expect(readdirSync(blobs)).toHaveLength(1);
    expect(readdirSync(blobs)[0]).toMatch(/^report-.*-1\.zip$/);
    expect(existsSync(path.join(repository, 'test-results', 'advisory-existing', 'report.json'))).toBe(false);
  });

  it('lists the specs of a missing shard as never run, keeps the failures that ran, and fails', () => {
    shardRun(1);
    shardRun(2);
    gatherBlobs(2);

    const result = aggregate();

    expect(result.status).toBe(1);
    expect(result.stderr).toContain('Existing specs: 4 passed, 1 failed, 0 flaky, 0 skipped, 0 not run, from 1 of 2 selected spec files.');
    expect(result.stderr).toContain('selected but never run: e2e/first.spec.ts');
    expect(result.stderr).toContain('Failed tests (1):\n  second.spec.ts > second breaks');
    expect(result.stderr).not.toContain('selected but never run: e2e/second.spec.ts');
  });

  it('fails as incomplete when there is no blob report', () => {
    rmSync(merged, { recursive: true, force: true });
    mkdirSync(merged);

    const result = aggregate();

    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('Existing specs are incomplete:');
    expect(result.stderr).toContain('holds no blob report');
  });

  it('fails as incomplete when the only blob report cannot be read', () => {
    rmSync(merged, { recursive: true, force: true });
    mkdirSync(merged);
    writeFileSync(path.join(merged, 'report-1.zip'), 'not a zip archive');

    const result = aggregate();

    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('Existing specs are incomplete: no blob report can be read: report-1.zip');
  });

  it('judges the readable shards and fails as incomplete, naming the blob it cannot read', () => {
    shardRun(1);
    shardRun(2);
    gatherBlobs(1, 2);
    writeFileSync(path.join(merged, 'report-corrupt.zip'), 'not a zip archive');

    const result = aggregate();

    expect(result.status).toBe(1);
    expect(result.stderr).toContain('Existing specs: 9 passed, 1 failed, 0 flaky, 0 skipped, 0 not run, from 2 of 2 selected spec files.');
    expect(result.stderr).toContain('unreadable blob report: report-corrupt.zip');
    expect(result.stderr).not.toContain('selected but never run');
    expect(result.stderr).toContain('Failed tests (1):\n  second.spec.ts > second breaks');
  });

  it('fails as incomplete when one readable shard sits beside an unreadable blob, and still lists its failure', () => {
    shardRun(2);
    gatherBlobs(2);
    writeFileSync(path.join(merged, 'report-corrupt.zip'), 'not a zip archive');

    const result = aggregate();

    expect(result.status).toBe(1);
    expect(result.stderr).toContain('unreadable blob report: report-corrupt.zip');
    expect(result.stderr).toContain('selected but never run: e2e/first.spec.ts');
    expect(result.stderr).toContain('Failed tests (1):\n  second.spec.ts > second breaks');
  });

  it('writes the aggregate to the job summary and the check summary file, and a shard run to neither', () => {
    shardRun(1);
    shardRun(2);
    gatherBlobs(1, 2);
    const jobSummary = path.join(sandbox, 'shard-job-summary.md');
    const checkSummary = path.join(sandbox, 'shard-check-summary.md');
    const env = { CI: 'true', GITHUB_STEP_SUMMARY: jobSummary, ADVISORY_CHECK_SUMMARY: checkSummary };

    runIn(env, 'existing', '--base', 'main', '--config', config, '--shard', '1/2');
    expect(existsSync(jobSummary)).toBe(false);
    expect(existsSync(checkSummary)).toBe(false);

    runIn(env, 'existing', '--base', 'main', '--config', config, '--blobs', merged);
    expect(readFileSync(jobSummary, 'utf8')).toContain('### Existing specs');
    expect(readFileSync(checkSummary, 'utf8')).toBe(readFileSync(jobSummary, 'utf8'));
  });

  it('refuses a shard or blob directory on the feature group', () => {
    const shard = run('feature', '--base', 'main', '--config', config, '--shard', '1/2');
    const aggregated = run('feature', '--base', 'main', '--config', config, '--blobs', merged);

    expect(shard.status).toBe(2);
    expect(shard.stderr).toContain('Feature specs are not sharded');
    expect(aggregated.status).toBe(2);
    expect(aggregated.stderr).toContain('Feature specs are not sharded');
  });

  it('refuses a shard that is not n/N, and a shard together with a blob directory', () => {
    const malformed = run('existing', '--base', 'main', '--config', config, '--shard', '3/2');
    const both = run('existing', '--base', 'main', '--config', config, '--shard', '1/2', '--blobs', merged);

    expect(malformed.status).toBe(2);
    expect(malformed.stderr).toContain('--shard must be n/N');
    expect(both.status).toBe(2);
    expect(both.stderr).toContain('cannot be combined');
  });
});

type Pending = { readonly finished: Promise<Run>; readonly alive: () => boolean; readonly stop: () => void };

describe('the two groups, run side by side as the CI legs run them', () => {
  const repository = newRepository();
  const config = path.join(repository, FIXTURE_CONFIG);
  const waiting = path.join(repository, 'waiting');
  const started: ChildProcess[] = [];

  const start = (group: string): Pending => {
    const child = spawn(process.execPath, [COMMAND, group, '--base', 'main', '--config', config], {
      cwd: repository,
      env: advisoryEnvironment({ CI: 'true' }),
    });
    started.push(child);
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk: Buffer) => { stdout += chunk.toString(); });
    child.stderr.on('data', (chunk: Buffer) => { stderr += chunk.toString(); });
    const finished = new Promise<Run>((resolve) => {
      child.on('close', (code) => { resolve({ status: code ?? -1, stdout, stderr }); });
    });
    return {
      finished,
      alive: () => child.exitCode === null && child.signalCode === null,
      stop: () => { child.kill('SIGTERM'); },
    };
  };

  const until = async (condition: () => boolean): Promise<void> => {
    const deadline = Date.now() + 60_000;
    while (!condition()) {
      if (Date.now() > deadline) throw new Error('the condition never held');
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  };

  const hanging = async (): Promise<Pending> => {
    rmSync(waiting, { force: true });
    const feature = start('feature');
    await until(() => existsSync(waiting));
    return feature;
  };

  const executed = (group: string): readonly string[] => executedIn(repository, group);

  beforeAll(() => {
    prepareFixture(repository);
    write(
      repository,
      'e2e/inherited.spec.ts',
      `import { expect, test } from '@playwright/test';\n\ntest('inherited holds', () => { expect(1).toBe(1); });\n`,
    );
    commit(repository, 'inherited');
    git(repository, 'switch', '--quiet', '--create', 'milestone/x');
    write(
      repository,
      'e2e/added.spec.ts',
      [
        `import { writeFileSync } from 'node:fs';`,
        `import { expect, test } from '@playwright/test';`,
        '',
        `test('added is not built yet', () => { expect('built').toBe('missing'); });`,
        `test('added waits for what never comes', async () => {`,
        `  test.setTimeout(8000);`,
        `  writeFileSync(${JSON.stringify(waiting)}, '');`,
        `  await new Promise(() => {});`,
        `});`,
        '',
      ].join('\n'),
    );
    commit(repository, 'milestone work');
  });

  afterAll(() => {
    for (const child of started) child.kill('SIGKILL');
  });

  it('reports the existing group while a failing, slow Feature group is still running', async () => {
    const feature = await hanging();

    const existing = await start('existing').finished;

    expect(feature.alive()).toBe(true);
    expect(existing.status, existing.stdout + existing.stderr).toBe(0);
    expect(existing.stdout).toContain('Existing specs: 1 passed, 0 failed, 0 flaky, 0 skipped, 0 not run, from 1 of 1 selected spec files.');
    expect(executed('existing')).toEqual(['inherited.spec.ts inherited holds expectedx1']);

    const failed = await feature.finished;

    expect(failed.status).toBe(1);
    expect(failed.stderr).toContain('Feature specs: 0 passed, 2 failed, 0 flaky, 0 skipped, 0 not run, from 1 of 1 selected spec files.');
    expect(executed('feature')).toEqual([
      'added.spec.ts added is not built yet unexpectedx1',
      'added.spec.ts added waits for what never comes unexpectedx1',
    ]);
    expect(executed('existing')).toEqual(['inherited.spec.ts inherited holds expectedx1']);
    expect(existsSync(path.join(repository, 'playwright-report', 'advisory-existing', 'index.html'))).toBe(true);
    expect(existsSync(path.join(repository, 'playwright-report', 'advisory-feature', 'index.html'))).toBe(true);
  });

  it('reports a Feature group stopped mid-run as incomplete, and the existing group still passes', async () => {
    const feature = await hanging();
    const existing = start('existing');
    feature.stop();

    const [stopped, passed] = await Promise.all([feature.finished, existing.finished]);

    expect(stopped.status).toBe(1);
    expect(stopped.stderr).toContain('Feature specs are incomplete: Playwright was stopped by SIGTERM before it wrote a report.');
    expect(stopped.stderr).not.toContain('Feature specs: ');
    expect(passed.status, passed.stdout + passed.stderr).toBe(0);
    expect(passed.stdout).toContain('Existing specs: 1 passed, 0 failed');
  });
});

describe('a Feature group that runs out of time, run as the CI leg runs it', () => {
  const repository = newRepository();
  const config = path.join(repository, 'playwright.advisory-timeout.config.ts');
  const jobSummary = path.join(sandbox, 'timeout-job-summary.md');
  const checkSummary = path.join(sandbox, 'timeout-check-summary.md');
  let run: Run;

  beforeAll(() => {
    prepareFixture(repository);
    write(repository, 'e2e/inherited.spec.ts', requirement('inherited'));
    commit(repository, 'inherited');
    git(repository, 'switch', '--quiet', '--create', 'milestone/z');
    write(
      repository,
      config.slice(repository.length + 1),
      [
        `import { defineConfig } from '@playwright/test';`,
        `import base from ${JSON.stringify(path.join(REPO_ROOT, 'playwright.config.ts'))};`,
        '',
        `export default defineConfig({ ...base, testDir: './e2e', webServer: [], workers: 1, fullyParallel: false, globalTimeout: 5000 });`,
        '',
      ].join('\n'),
    );
    write(
      repository,
      'e2e/added.spec.ts',
      [
        `import { expect, test } from '@playwright/test';`,
        '',
        `test.skip('parked on purpose', () => {});`,
        `test('added is built', () => { expect(1).toBe(1); });`,
        `test('added hangs', async () => {`,
        `  test.setTimeout(60000);`,
        `  await new Promise(() => {});`,
        `});`,
        `test('added comes after the hang', () => { expect(1).toBe(1); });`,
        `test('added comes last', () => { expect(1).toBe(1); });`,
        '',
      ].join('\n'),
    );
    commit(repository, 'milestone work');
    const result = spawnSync(process.execPath, [COMMAND, 'feature', '--base', 'main', '--config', config], {
      cwd: repository,
      encoding: 'utf8',
      env: advisoryEnvironment({ CI: 'true', GITHUB_STEP_SUMMARY: jobSummary, ADVISORY_CHECK_SUMMARY: checkSummary }),
    });
    run = { status: result.status ?? -1, stdout: result.stdout, stderr: result.stderr };
  }, 60_000);

  it('tallies the tests it never reached as not run, apart from the one skipped on purpose, and fails as incomplete', () => {
    expect(run.status, run.stdout + run.stderr).toBe(1);
    expect(run.stderr).toContain('Feature specs: 1 passed, 0 failed, 0 flaky, 1 skipped, 3 not run, from 1 of 1 selected spec files.');
    expect(run.stderr).toContain('Feature specs are incomplete:');
    expect(run.stderr).toContain('3 tests never ran or were interrupted when the run stopped');
    expect(run.stderr).toContain(
      'Not run tests (3):\n  added.spec.ts > added comes after the hang [chromium]\n  added.spec.ts > added comes last [chromium]\n  added.spec.ts > added hangs [chromium]',
    );
  });

  it('still writes the JSON report, the HTML report and both summaries', () => {
    const report = JSON.parse(
      readFileSync(path.join(repository, 'test-results', 'advisory-feature', 'report.json'), 'utf8'),
    ) as LivenessReport;

    expect(specsIn(report.suites)).toHaveLength(5);
    expect(existsSync(path.join(repository, 'playwright-report', 'advisory-feature', 'index.html'))).toBe(true);
    expect(readFileSync(jobSummary, 'utf8')).toContain('3 not run');
    expect(readFileSync(checkSummary, 'utf8')).toBe(readFileSync(jobSummary, 'utf8'));
  });

  it('reads the report it left as an incomplete baseline, with the unrun tests inconclusive', () => {
    const reportPath = path.join(repository, 'test-results', 'advisory-feature', 'report.json');
    const report = JSON.parse(readFileSync(reportPath, 'utf8')) as LivenessReport;

    const lines = compareWithBaseline(reportPath, report);

    expect(lines[0]).toBe(
      'Comparison with the baseline report, which is incomplete: 3 of its tests did not run, and are inconclusive where this run has them:',
    );
    expect(groupOf(lines, 'Inconclusive')[0]).toBe('Inconclusive (3):');
    expect(groupOf(lines, 'Turned to passing')).toEqual(['Turned to passing (0):', '  none']);
  });
});

describe('an existing-specs shard that runs out of time, judged by the aggregate', () => {
  const repository = newRepository();
  const config = path.join(repository, 'playwright.advisory-timeout.config.ts');
  const blobs = path.join(repository, 'blob-report');
  let shard: Run;
  let aggregate: Run;

  const runIn = (...args: string[]): Run => {
    const result = spawnSync(process.execPath, [COMMAND, ...args], {
      cwd: repository,
      encoding: 'utf8',
      env: advisoryEnvironment({ CI: 'true' }),
    });
    return { status: result.status ?? -1, stdout: result.stdout, stderr: result.stderr };
  };

  beforeAll(() => {
    prepareFixture(repository);
    write(
      repository,
      'playwright.advisory-timeout.config.ts',
      [
        `import { defineConfig } from '@playwright/test';`,
        `import base from ${JSON.stringify(path.join(REPO_ROOT, 'playwright.config.ts'))};`,
        '',
        `export default defineConfig({ ...base, testDir: './e2e', webServer: [], workers: 1, fullyParallel: false, globalTimeout: 5000 });`,
        '',
      ].join('\n'),
    );
    write(
      repository,
      'e2e/inherited.spec.ts',
      [
        `import { expect, test } from '@playwright/test';`,
        '',
        `test('inherited holds', () => { expect(1).toBe(1); });`,
        `test('inherited hangs', async () => { test.setTimeout(60000); await new Promise(() => {}); });`,
        `test.skip('inherited parked after the hang', () => {});`,
        `test.fixme('inherited deferred after the hang', () => {});`,
        `test('inherited comes after the hang', () => { expect(1).toBe(1); });`,
        '',
      ].join('\n'),
    );
    commit(repository, 'inherited');
    git(repository, 'switch', '--quiet', '--create', 'milestone/w');
    write(repository, 'e2e/added.spec.ts', requirement('added'));
    commit(repository, 'milestone work');
    shard = runIn('existing', '--base', 'main', '--config', config, '--shard', '1/1');
    aggregate = runIn('existing', '--base', 'main', '--config', config, '--blobs', blobs);
  }, 60_000);

  it('fails the aggregate as incomplete and counts the tests the shard never reached as not run', () => {
    expect(shard.status).not.toBe(0);
    expect(aggregate.status, aggregate.stdout + aggregate.stderr).toBe(1);
    expect(aggregate.stderr).toContain('Existing specs: 1 passed, 0 failed, 0 flaky, 2 skipped, 2 not run, from 1 of 1 selected spec files.');
    expect(aggregate.stderr).toContain('2 tests never ran or were interrupted when the run stopped');
    expect(aggregate.stderr).toContain(
      'Not run tests (2):\n  inherited.spec.ts > inherited comes after the hang [chromium]\n  inherited.spec.ts > inherited hangs [chromium]',
    );
  });
});
