import { spawnSync } from 'node:child_process';
import { isMilestone, SPEC_ROOT, TRUNK } from './check-pr-isolation.ts';
import { runGh } from './gh.ts';
import {
  findSpecCorrectionProblems,
  ownerApprovedHead,
  type Review,
} from './spec-correction.ts';
import { readStdinLines } from './stdin-lines.ts';

const need = (name: string): string => {
  const value = process.env[name];
  if (value === undefined || value === '') throw new Error(`${name} is not set`);
  return value;
};

const git = (...args: readonly string[]): string => {
  const result = spawnSync('git', [...args], { encoding: 'utf8', shell: false });
  if (result.status !== 0) {
    throw new Error(`git ${args.join(' ')} failed\n${result.stderr}`);
  }
  return result.stdout.trim();
};

function specsLanded(base: string): boolean {
  const mergeBase = git('merge-base', `origin/${TRUNK}`, `origin/${base}`);
  return git('diff', '--name-only', mergeBase, `origin/${base}`, '--', SPEC_ROOT) !== '';
}

function readReviews(repository: string, pull: string): readonly Review[] {
  const out = runGh(
    [
      'api',
      '--paginate',
      `repos/${repository}/pulls/${pull}/reviews`,
      '--jq',
      '.[] | {user: .user.login, state: .state, commit: .commit_id}',
    ],
    process.env,
  );
  return out === '' ? [] : out.split('\n').map((line) => JSON.parse(line) as Review);
}

if (import.meta.main) {
  try {
    const base = need('BASE_REF');
    const files = readStdinLines();
    const inScope =
      isMilestone(base) && files.some((file) => file.startsWith(SPEC_ROOT));

    const landed = inScope && specsLanded(base);
    const approved = landed
      ? ownerApprovedHead(
          readReviews(need('REPOSITORY'), need('PULL_NUMBER')),
          need('OWNER'),
          need('HEAD_SHA'),
        )
      : false;

    const problems = findSpecCorrectionProblems({
      base,
      files,
      specsLanded: landed,
      ownerApprovedHead: approved,
    });
    if (problems.length > 0) {
      console.error(problems.join('\n'));
      process.exit(1);
    }
    console.log(
      landed
        ? `${String(files.length)} changed files: a Spec correction, approved by the owner on its head`
        : `${String(files.length)} changed files: not a Spec correction`,
    );
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
