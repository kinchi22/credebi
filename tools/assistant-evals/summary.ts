import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const REPORT_DIR = 'reports/assistant-evals';

const MEANINGS: Readonly<Record<string, string>> = {
  PASS: 'Passed: every measure holds and nothing is left to read.',
  FAIL: 'Failed: the run worked, and its result does not pass.',
  'NOT SETTLED':
    'Not settled yet: the run worked, and answers are left to read. Settle them with `pnpm evals:assistant --regrade`.',
};

const BROKE = 'The run broke: it wrote no result. Read the log of the step that failed.';

export function summaryOf(report: string | null, commit: string): string {
  const [head = ''] = (report ?? '').split('\n### ');
  const verdict = /^\*\*(PASS|FAIL|NOT SETTLED)\*\*\./mu.exec(head)?.[1];
  const meaning = verdict === undefined ? undefined : MEANINGS[verdict];
  return [
    ...(meaning === undefined ? [BROKE] : [meaning, '', head.trimEnd()]),
    '',
    `Commit: \`${commit}\``,
    '',
  ].join('\n');
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const file = path.join(REPORT_DIR, 'result.md');
  const report = existsSync(file) ? readFileSync(file, 'utf8') : null;
  process.stdout.write(summaryOf(report, process.env['GITHUB_SHA'] ?? 'unknown'));
}
