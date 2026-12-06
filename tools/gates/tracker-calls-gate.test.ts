import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  TRACKER_CALLS_ALLOWED_IN,
  TRACKER_RULE_SENTENCE,
  findTrackerCallProblems,
  ISSUE_TRACKER_GUIDE,
} from './tracker-calls';
import type { DocFile } from './agents-shape';
import { REPO_ROOT, runGate } from './run-gate';

const file = (filePath: string, content: string): DocFile => ({ path: filePath, content });

const guide = file(ISSUE_TRACKER_GUIDE, TRACKER_RULE_SENTENCE);

const scan = (...files: readonly DocFile[]): readonly string[] =>
  findTrackerCallProblems([guide, ...files]);

const trackedTextFiles = (): readonly DocFile[] => {
  const run = runGate('git', ['ls-files', '-z'], REPO_ROOT);
  expect(run.status, `git ls-files must succeed\n${run.stderr}`).toBe(0);

  return run.stdout
    .split('\0')
    .filter((name) => name !== '')
    .map((name) => file(name, readFileSync(path.join(REPO_ROOT, name), 'utf8')));
};

describe('the tracker calls', () => {
  it.each([
    ['gh project', 'run: gh project item-list'],
    ['gh project', 'gh   project item-list'],
    ['projectV2', 'query { projectV2(number: 2) }'],
    ['projectItems', 'node { projectItems(first: 1) }'],
    ['issueType', 'query { issue { issueType { name } } }'],
    ['issueType', 'mutation { updateIssueIssueType(input: {}) }'],
    ['issueField', 'issueFieldValues(first: 5)'],
    ['issueField', 'mutation { setIssueFieldValue(input: {}) }'],
    ['gh issue --type', 'gh issue create --type Task --title x'],
    ['gh issue --type', 'gh issue edit 7 --type=Feature'],
    ['gh issue --type', 'gh  issue  create --title x --type Bug'],
    ["'--type'", "run('gh', ['issue', 'create', '--type', 'Task'])"],
    ['"--type"', 'run("gh", ["issue", "edit", "7", "--type=Bug"])'],
    ['-f type=', 'gh api -X PATCH repos/o/r/issues/7 -f type=Task'],
    ['-f type=', 'gh api repos/o/r/issues/7 -F type=Task'],
    ['-f type=', 'gh api repos/o/r/issues --raw-field type=Task'],
    ['-f type=', 'gh api repos/o/r/issues --field=type=Task'],
    ["'project',", "execFile('gh', ['project', 'list'])"],
    ['"project",', 'exec("gh", ["project", "list"])'],
  ])('reports %s outside the allowed places, naming the file', (name, content) => {
    const problems = scan(file('scripts/other.ts', content));

    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('scripts/other.ts');
    expect(problems[0]).toContain(`'${name}'`);
  });

  it.each([
    ['gh project', 'GH PROJECT'],
    ['gh project', 'Gh Project'],
    ['projectV2', 'PROJECTV2'],
    ['projectV2', 'ProjectV2ItemFieldSingleSelectValue'],
    ['projectItems', 'PROJECTITEMS'],
    ['projectItems', 'ProjectItems'],
    ['issueType', 'ISSUETYPE'],
    ['issueType', 'IssueTypeId'],
    ['issueField', 'ISSUEFIELD'],
    ['issueField', 'IssueFieldSingleSelect'],
    ["'project',", "['PROJECT', 'x']"],
    ["'project',", "['Project',"],
    ['"project",', '["PROJECT",'],
    ['"project",', '["Project",'],
  ])('reports %s in the form %s', (name, content) => {
    const problems = scan(file('a.ts', content));

    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain(`'${name}'`);
  });

  it('skips a file that is not text', () => {
    expect(
      scan(file('logo.png', 'gh project\0projectV2')),
    ).toEqual([]);
  });

  it('reports a scan holding only files that are not text as broken', () => {
    expect(findTrackerCallProblems([file('logo.png', '\0gh project')])[0]).toContain(
      'scan is broken',
    );
  });

  it('reports the rule sentence missing when the guide is not in the file list', () => {
    const problems = findTrackerCallProblems([file('a.ts', 'ok')]);

    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain(TRACKER_RULE_SENTENCE);
    expect(problems[0]).toContain('was not found');
  });

  it.each([
    'use --type to filter, or the type of the issue',
    'gh issue list --label type:task',
    'gh issue create --label type:task --title x',
    'gh api repos/o/r/issues/7 -f title=x',
    'node tools/tracker.ts set-type 7 Task',
    'tsc --type-check, a --typeahead flag',
  ])('does not report ordinary text %j', (content) => {
    expect(scan(file('a.md', content))).toEqual([]);
  });

  it('does not report the words issue type or issue field written as prose', () => {
    expect(scan(file('a.md', 'the issue type and the issue field'))).toEqual([]);
  });

  it('does not report a word that merely contains project', () => {
    expect(scan(file('a.ts', 'the project, a projection'))).toEqual([]);
  });

  it.each(TRACKER_CALLS_ALLOWED_IN)('does not report %s', (allowed) => {
    expect(
      scan(file(allowed, "gh project projectV2 projectItems issueType issueField 'project',")),
    ).toEqual([]);
  });

  it('passes the guide holding only the rule sentence, wrapped at any width', () => {
    const wrapped = TRACKER_RULE_SENTENCE.replaceAll(' ', '\n');

    expect(findTrackerCallProblems([file(ISSUE_TRACKER_GUIDE, `intro\n\n${wrapped}\n`)])).toEqual(
      [],
    );
  });

  it('reports a project command elsewhere in the guide', () => {
    const problems = findTrackerCallProblems([
      file(ISSUE_TRACKER_GUIDE, `${TRACKER_RULE_SENTENCE}\n\ngh project item-list\n`),
    ]);

    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain(ISSUE_TRACKER_GUIDE);
    expect(problems[0]).toContain("'gh project'");
  });

  it('reports a guide without the rule sentence, naming the sentence', () => {
    const problems = findTrackerCallProblems([file(ISSUE_TRACKER_GUIDE, 'nothing here\n')]);

    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain(TRACKER_RULE_SENTENCE);
  });

  it('reports an empty file list as a broken scan', () => {
    const problems = findTrackerCallProblems([]);

    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('scan is broken');
  });

  it('passes the repository as it stands', () => {
    const files = trackedTextFiles();

    expect(files.length).toBeGreaterThan(0);
    expect(findTrackerCallProblems(files)).toEqual([]);
  });
});
