import { runGh, type GhEnv, type GhRunner } from './gh.ts';

const PROJECT = {
  number: '2',
  owner: 'kinchi22',
  repository: 'credebi',
} as const;

const STATUS_FIELD = 'PVTSSF_lAHOAPo8ps4Bj5BZzhirtAQ';
const PROJECT_ID = 'PVT_kwHOAPo8ps4Bj5BZ';

const STATUS_OPTIONS = {
  Backlog: 'f75ad846',
  Ready: '412e474e',
  'In Progress': '47fc9ee4',
  'In Review': '02ce40ea',
  Done: '98236657',
} as const;

export type StatusName = keyof typeof STATUS_OPTIONS;

export const STATUS_NAMES = Object.keys(STATUS_OPTIONS) as readonly StatusName[];

const ISSUE_TYPES = {
  Task: 'IT_kwDOAPo8ps4EzDuY',
  Bug: 'IT_kwDOAPo8ps4EzDuZ',
  Feature: 'IT_kwDOAPo8ps4EzDua',
} as const;

export type IssueTypeName = keyof typeof ISSUE_TYPES;

export const ISSUE_TYPE_NAMES = Object.keys(ISSUE_TYPES) as readonly IssueTypeName[];

const KIND_FIELD = 'IFSS_kgDOAwkTYg';

const KIND_OPTIONS = {
  Agent: 'IFSSO_kgDOBVC-mw',
  Capability: 'IFSSO_kgDOBVC-nA',
  Improvement: 'IFSSO_kgDOBVC-nQ',
  Infra: 'IFSSO_kgDOBVC-ng',
  Polish: 'IFSSO_kgDOBVC-nw',
} as const;

export type KindName = keyof typeof KIND_OPTIONS;

export const KIND_NAMES = Object.keys(KIND_OPTIONS) as readonly KindName[];

export type Classification = {
  readonly type: string | undefined;
  readonly kind: string | undefined;
};

export type GhDeps = {
  readonly env: GhEnv;
  readonly gh: GhRunner;
};

export function isStatusName(value: string): value is StatusName {
  return Object.hasOwn(STATUS_OPTIONS, value);
}

export function isIssueTypeName(value: string): value is IssueTypeName {
  return Object.hasOwn(ISSUE_TYPES, value);
}

export function isKindName(value: string): value is KindName {
  return Object.hasOwn(KIND_OPTIONS, value);
}

function boardEnv(env: GhEnv): GhEnv {
  const token = env['BOARD_TOKEN'];
  if (token === undefined || token === '') {
    throw new Error('BOARD_TOKEN is not set. Board operations need a personal access token with the project and read:org scopes.');
  }
  const { GITHUB_TOKEN: _dropped, ...rest } = env;
  return { ...rest, GH_TOKEN: token };
}

export function readStatus(issue: number, deps: GhDeps): string | undefined {
  const env = boardEnv(deps.env);
  const name = deps.gh(
    [
      'api',
      'graphql',
      '-F',
      `number=${String(issue)}`,
      '-f',
      `query=query($number: Int!) { repository(owner: "${PROJECT.owner}", name: "${PROJECT.repository}") { issue(number: $number) { projectItems(first: 20) { nodes { project { number } fieldValueByName(name: "Status") { ... on ProjectV2ItemFieldSingleSelectValue { name } } } } } } }`,
      '--jq',
      `.data.repository.issue.projectItems.nodes[] | select(.project.number == ${PROJECT.number}) | .fieldValueByName.name // empty`,
    ],
    env,
  );
  return name === '' ? undefined : name;
}

export function setStatus(issue: number, status: StatusName, deps: GhDeps): void {
  const env = boardEnv(deps.env);
  const url = `https://github.com/${PROJECT.owner}/${PROJECT.repository}/issues/${String(issue)}`;
  const item = deps.gh(
    ['project', 'item-add', PROJECT.number, '--owner', PROJECT.owner, '--url', url, '--format', 'json', '--jq', '.id'],
    env,
  );
  deps.gh(
    [
      'project',
      'item-edit',
      '--project-id',
      PROJECT_ID,
      '--id',
      item,
      '--field-id',
      STATUS_FIELD,
      '--single-select-option-id',
      STATUS_OPTIONS[status],
    ],
    env,
  );
}

function issueNodeId(issue: number, deps: GhDeps): string {
  return deps.gh(
    [
      'api',
      'graphql',
      '-F',
      `number=${String(issue)}`,
      '-f',
      `query=query($number: Int!) { repository(owner: "${PROJECT.owner}", name: "${PROJECT.repository}") { issue(number: $number) { id } } }`,
      '--jq',
      '.data.repository.issue.id',
    ],
    deps.env,
  );
}

type ClassificationAnswer = {
  readonly data: {
    readonly repository: {
      readonly issue: {
        readonly issueType: { readonly name: string } | null;
        readonly issueFieldValues: {
          readonly nodes: readonly ({
            readonly name?: string;
            readonly field?: { readonly id?: string };
          } | null)[];
        };
      };
    };
  };
};

export function readClassification(issue: number, deps: GhDeps): Classification {
  const answer = deps.gh(
    [
      'api',
      'graphql',
      '-F',
      `number=${String(issue)}`,
      '-f',
      `query=query($number: Int!) { repository(owner: "${PROJECT.owner}", name: "${PROJECT.repository}") { issue(number: $number) { issueType { name } issueFieldValues(first: 20) { nodes { ... on IssueFieldSingleSelectValue { name field { ... on IssueFieldSingleSelect { id } } } } } } } }`,
    ],
    deps.env,
  );
  const found = (JSON.parse(answer) as ClassificationAnswer).data.repository.issue;
  const kind = found.issueFieldValues.nodes.find((node) => node?.field?.id === KIND_FIELD);
  return { type: found.issueType?.name, kind: kind?.name };
}

export function formatClassification({ type, kind }: Classification): string {
  return `Type: ${type ?? 'not set'}\nKind: ${kind ?? 'not set'}`;
}

function mutateIssue(issue: number, mutation: (id: string) => string, deps: GhDeps): void {
  const id = issueNodeId(issue, deps);
  deps.gh(['api', 'graphql', '-f', `query=${mutation('$id')}`, '-f', `id=${id}`], deps.env);
}

export function setType(issue: number, type: string, deps: GhDeps): void {
  if (!isIssueTypeName(type)) {
    throw new Error(`"${type}" is not an issue type. Use one of: ${ISSUE_TYPE_NAMES.join(', ')}.`);
  }
  mutateIssue(
    issue,
    (id) => `mutation($id: ID!) { updateIssueIssueType(input: {issueId: ${id}, issueTypeId: "${ISSUE_TYPES[type]}"}) { issue { id } } }`,
    deps,
  );
}

export function setKind(issue: number, kind: string, deps: GhDeps): void {
  if (!isKindName(kind)) {
    throw new Error(`"${kind}" is not a Kind. Use one of: ${KIND_NAMES.join(', ')}.`);
  }
  mutateIssue(
    issue,
    (id) =>
      `mutation($id: ID!) { setIssueFieldValue(input: {issueId: ${id}, issueFields: [{fieldId: "${KIND_FIELD}", singleSelectOptionId: "${KIND_OPTIONS[kind]}"}]}) { issue { id } } }`,
    deps,
  );
}

export type MigrationReport = {
  readonly migrated: readonly number[];
  readonly skipped: number;
  readonly problems: readonly { readonly issue: number; readonly reason: string }[];
};

type ListedIssue = { readonly number: number; readonly labels: readonly { readonly name: string }[] };

function labelsWithPrefix(issue: ListedIssue, prefix: string): readonly string[] {
  return issue.labels.map((label) => label.name).filter((name) => name.startsWith(prefix));
}

function pick<T extends string>(
  labels: readonly string[],
  prefix: string,
  isName: (value: string) => value is T,
  capitalise: boolean,
): { readonly value: T } | { readonly problem: string } {
  if (labels.length === 0) return { problem: `no ${prefix}* label` };
  if (labels.length > 1) return { problem: `${String(labels.length)} ${prefix}* labels: ${labels.join(', ')}` };
  const raw = (labels[0] ?? '').slice(prefix.length);
  const name = capitalise ? raw.charAt(0).toUpperCase() + raw.slice(1) : raw;
  return isName(name) ? { value: name } : { problem: `${prefix}${raw} names no option` };
}

export function migrateLabels(deps: GhDeps): MigrationReport {
  const listed = deps.gh(
    ['issue', 'list', '--repo', `${PROJECT.owner}/${PROJECT.repository}`, '--state', 'all', '--limit', '5000', '--json', 'number,labels'],
    deps.env,
  );
  const issues = (JSON.parse(listed) as readonly ListedIssue[]).toSorted((a, b) => a.number - b.number);
  const migrated: number[] = [];
  const problems: { issue: number; reason: string }[] = [];
  let skipped = 0;
  for (const issue of issues) {
    const current = readClassification(issue.number, deps);
    const typeFromLabel = current.type === undefined ? pick(labelsWithPrefix(issue, 'type:'), 'type:', isIssueTypeName, true) : undefined;
    const type = current.type ?? (typeFromLabel !== undefined && 'value' in typeFromLabel ? typeFromLabel.value : undefined);
    const kindFromLabel = type === 'Feature' && current.kind === undefined ? pick(labelsWithPrefix(issue, 'kind:'), 'kind:', isKindName, true) : undefined;
    const found = [typeFromLabel, kindFromLabel].flatMap((choice) => (choice !== undefined && 'problem' in choice ? [choice.problem] : []));
    if (found.length > 0) {
      problems.push({ issue: issue.number, reason: found.join('; ') });
      continue;
    }
    if (typeFromLabel === undefined && kindFromLabel === undefined) {
      skipped += 1;
      continue;
    }
    if (typeFromLabel !== undefined && 'value' in typeFromLabel) setType(issue.number, typeFromLabel.value, deps);
    if (kindFromLabel !== undefined && 'value' in kindFromLabel) setKind(issue.number, kindFromLabel.value, deps);
    migrated.push(issue.number);
  }
  return { migrated, skipped, problems };
}

export function formatMigration({ migrated, skipped, problems }: MigrationReport): string {
  return [
    `Migrated ${String(migrated.length)}: ${migrated.map((n) => `#${String(n)}`).join(' ') || 'none'}`,
    `Skipped ${String(skipped)} already migrated.`,
    `Reported ${String(problems.length)}${problems.length === 0 ? '' : ':'}`,
    ...problems.map(({ issue, reason }) => `#${String(issue)}: ${reason}`),
  ].join('\n');
}

export const processGh: GhDeps = { env: process.env, gh: runGh };

function usage(): never {
  console.error(`Usage: node tools/tracker.ts status <issue>\n       node tools/tracker.ts set <issue> <${STATUS_NAMES.join(' | ')}>\n       node tools/tracker.ts show <issue>\n       node tools/tracker.ts set-type <issue> <${ISSUE_TYPE_NAMES.join(' | ')}>\n       node tools/tracker.ts set-kind <issue> <${KIND_NAMES.join(' | ')}>\n       node tools/tracker.ts migrate-labels`);
  return process.exit(2);
}

if (import.meta.main) {
  const [command, rawIssue, rawValue] = process.argv.slice(2);
  if (command === 'migrate-labels' && rawIssue === undefined) {
    try {
      console.log(formatMigration(migrateLabels(processGh)));
    } catch (error) {
      console.error(error instanceof Error ? error.message : String(error));
      process.exit(1);
    }
    process.exit(0);
  }
  const issue = Number(rawIssue);
  if (!Number.isInteger(issue) || issue <= 0) usage();
  try {
    if (command === 'status' && rawValue === undefined) {
      console.log(readStatus(issue, processGh) ?? 'not on the board');
    } else if (command === 'set' && rawValue !== undefined && isStatusName(rawValue)) {
      setStatus(issue, rawValue, processGh);
      console.log(`#${String(issue)} is ${rawValue}.`);
    } else if (command === 'show' && rawValue === undefined) {
      console.log(formatClassification(readClassification(issue, processGh)));
    } else if (command === 'set-type' && rawValue !== undefined) {
      setType(issue, rawValue, processGh);
      console.log(`#${String(issue)} is a ${rawValue}.`);
    } else if (command === 'set-kind' && rawValue !== undefined) {
      setKind(issue, rawValue, processGh);
      console.log(`#${String(issue)} is ${rawValue}.`);
    } else {
      usage();
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
