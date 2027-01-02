import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { renderReport } from './report.ts';
import { REPORT_DIR, summaryOf } from './summary.ts';

const { report } = renderReport(
  {
    model: 'claude-haiku-5-5',
    planned: 540,
    runs: [],
    tokens: { input: 1000, output: 100 },
    spentUsd: 0.25,
    stopped: 'The next call could have taken the spending over the cap.',
  },
  [],
);

const withVerdict = (verdict: string): string => report.replace('**FAIL**', `**${verdict}**`);

describe('the summary of a run', () => {
  it('shows the verdict, why it stopped, the measures and the cost, and no item', () => {
    const summary = summaryOf(report, 'abc123');

    expect(summary).toContain('**FAIL**. 0 of 540 runs.');
    expect(summary).toContain('**Stopped early:**');
    expect(summary).toContain('| Measure | Passes at | Result | |');
    expect(summary).toContain('Spent $0.2500');
    expect(summary).toContain('abc123');
    expect(summary).not.toContain('###');
  });

  it.each([
    ['PASS', 'Passed'],
    ['FAIL', 'Failed: the run worked'],
    ['NOT SETTLED', 'Not settled yet: the run worked'],
  ])('says what a verdict of %s means', (verdict, meaning) => {
    expect(summaryOf(withVerdict(verdict), 'abc123')).toContain(meaning);
  });

  it.each([
    ['no result', null],
    ['a result with no verdict', '## Assistant evals'],
  ])('says the run broke when there is %s', (_, written) => {
    const summary = summaryOf(written, 'abc123');

    expect(summary).toContain('The run broke');
    expect(summary).not.toContain('Not settled');
  });

  const printed = (write: boolean): string => {
    const directory = mkdtempSync(path.join(tmpdir(), 'assistant-evals-summary-'));
    if (write) {
      mkdirSync(path.join(directory, REPORT_DIR), { recursive: true });
      writeFileSync(path.join(directory, REPORT_DIR, 'result.md'), report);
    }
    const script = path.resolve(import.meta.dirname, 'summary.ts');
    const ran = spawnSync(process.execPath, [script], {
      cwd: directory,
      encoding: 'utf8',
      env: { GITHUB_SHA: 'abc123' },
    });
    expect(ran.status).toBe(0);
    return ran.stdout;
  };

  it('is printed from the stored result, with no key', () => {
    expect(printed(true)).toContain('Failed: the run worked');
    expect(printed(false)).toContain('The run broke');
  });
});
