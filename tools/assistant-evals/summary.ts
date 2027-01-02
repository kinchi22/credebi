import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Outcome, Verdict } from './report.ts';

export const REPORT_DIR = 'reports/assistant-evals';
export const RESULT_FILE = 'result.md';
export const OUTCOME_FILE = 'outcome.json';

const itemsLeft = (unread: number): string =>
  unread === 1 ? '1 item of the answers is' : `${String(unread)} items of the answers are`;

const MEANINGS: Readonly<Record<Verdict, (unread: number) => string>> = {
  pass: () => 'Passed: every measure holds and nothing is left to read.',
  fail: () => 'Failed: the result does not pass.',
  'not settled': (unread) =>
    `Not passed yet: ${itemsLeft(unread)} left to read. Settle them with \`pnpm evals:assistant --regrade\`.`,
};

const NO_RESULT = 'No result: the run broke before it wrote one. Read the log of the step that failed.';

function meaningOf({ verdict, stopped, unserved, unread }: Outcome): readonly string[] {
  if (stopped !== null) {
    return ['Stopped early: the run did not finish, so its result does not measure the Assistant.', '', stopped];
  }
  return [
    MEANINGS[verdict](unread),
    ...(unserved === 0 ? [] : ['', `${String(unserved)} runs got no answer from the service.`]),
  ];
}

function resultIn(directory: string): readonly string[] {
  const outcome = path.join(directory, OUTCOME_FILE);
  if (!existsSync(outcome)) return [NO_RESULT];
  const [head = ''] = readFileSync(path.join(directory, RESULT_FILE), 'utf8').split('\n### ');
  return [...meaningOf(JSON.parse(readFileSync(outcome, 'utf8')) as Outcome), '', head.trimEnd()];
}

export function summaryAt(directory: string, commit: string): string {
  return [...resultIn(directory), '', `Commit: \`${commit}\``, ''].join('\n');
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.stdout.write(summaryAt(REPORT_DIR, process.env['GITHUB_SHA'] ?? 'unknown'));
}
