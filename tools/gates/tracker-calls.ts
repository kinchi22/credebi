import type { DocFile } from './agents-shape';

export const TRACKER_CALLS_ALLOWED_IN: readonly string[] = [
  'tools/tracker.ts',
  'tools/gates/tracker-gate.test.ts',
  'tools/gates/dependency-audit-gate.test.ts',
  'tools/gates/tracker-calls.ts',
  'tools/gates/tracker-calls-gate.test.ts',
];

export const ISSUE_TRACKER_GUIDE = 'docs/agents/issue-tracker.md';

export const TRACKER_RULE_SENTENCE =
  'Nothing but the tracker tool runs a `gh project` command, queries `projectV2`, requests `projectItems`, or reads or writes an `issueType` or an `issueField`.';

const TRACKER_PATTERNS: readonly (readonly [name: string, pattern: RegExp])[] = [
  ['gh project', /gh\s+project/i],
  ['projectV2', /projectV2/i],
  ['projectItems', /projectItems/i],
  ['issueType', /issueType/i],
  ['issueField', /issueField/i],
  ['gh issue --type', /gh\s+issue\s+(?:create|edit)[^\n]*--type\b/i],
  ["'--type'", /'--type(?:=[^']*)?'/i],
  ['"--type"', /"--type(?:=[^"]*)?"/i],
  ['-f type=', /(?:-[fF]|--(?:raw-)?field)[\s=]+['"]?type=/i],
  ['\'project\',', /'project',/i],
  ['"project",', /"project",/i],
];

const missingSentence = (reason: string): string =>
  `${ISSUE_TRACKER_GUIDE}: needs the rule sentence '${TRACKER_RULE_SENTENCE}', which the tracker ` +
  `calls gate pins (${reason})`;

const collapse = (text: string): string => text.replaceAll(/\s+/g, ' ');

const patternsIn = (content: string): readonly string[] =>
  TRACKER_PATTERNS.flatMap(([name, pattern]) => (pattern.test(content) ? [name] : []));

const isText = (file: DocFile): boolean => !file.content.includes('\0');

export function findTrackerCallProblems(allFiles: readonly DocFile[]): readonly string[] {
  const files = allFiles.filter(isText);
  if (files.length === 0) {
    return [
      'no tracked file was found, so nothing was compared. The scan is broken, not the ' +
        'repository empty.',
    ];
  }

  const problems: string[] = [];

  if (!files.some((file) => file.path === ISSUE_TRACKER_GUIDE)) {
    problems.push(missingSentence(`${ISSUE_TRACKER_GUIDE} was not found`));
  }

  for (const file of files) {
    if (TRACKER_CALLS_ALLOWED_IN.includes(file.path)) continue;

    let content = file.content;
    if (file.path === ISSUE_TRACKER_GUIDE) {
      const collapsed = collapse(file.content);
      if (!collapsed.includes(TRACKER_RULE_SENTENCE)) {
        problems.push(missingSentence(`${file.path} does not hold it`));
      }
      content = collapsed.replace(TRACKER_RULE_SENTENCE, '');
    }

    for (const name of patternsIn(content)) {
      problems.push(
        `${file.path}: contains '${name}', and only the tracker tool may call the board`,
      );
    }
  }

  return problems;
}
