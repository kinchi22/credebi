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

const PRIORITY_FIELD = 'IFSS_kgDOAwkRRQ';

const PRIORITY_OPTIONS = {
  P0: 'IFSSO_kgDOBVC66A',
  P1: 'IFSSO_kgDOBVC66Q',
  P2: 'IFSSO_kgDOBVC66g',
  P3: 'IFSSO_kgDOBVC66w',
} as const;

export type PriorityName = keyof typeof PRIORITY_OPTIONS;

export const PRIORITY_NAMES = Object.keys(PRIORITY_OPTIONS) as readonly PriorityName[];

const EFFORT_FIELD = 'IFSS_kgDOAwkRSA';

const EFFORT_OPTIONS = {
  Low: 'IFSSO_kgDOBVC67g',
  Medium: 'IFSSO_kgDOBVC67Q',
  High: 'IFSSO_kgDOBVC67A',
} as const;

export type EffortName = keyof typeof EFFORT_OPTIONS;

export const EFFORT_NAMES = Object.keys(EFFORT_OPTIONS) as readonly EffortName[];

export type Classification = {
  readonly type: string | undefined;
  readonly kind: string | undefined;
  readonly priority: string | undefined;
  readonly effort: string | undefined;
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

export function isPriorityName(value: string): value is PriorityName {
  return Object.hasOwn(PRIORITY_OPTIONS, value);
}

export function isEffortName(value: string): value is EffortName {
  return Object.hasOwn(EFFORT_OPTIONS, value);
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

const READY_NEEDS = {
  Feature: ['kind', 'priority', 'effort'],
  Bug: ['priority'],
  Task: [],
} as const;

const FIELD_LABELS = { kind: 'Kind', priority: 'Priority', effort: 'Effort' } as const;

function requireReadyFields(issue: number, deps: GhDeps): void {
  const found = readClassification(issue, deps);
  if (found.type === undefined) {
    throw new Error(`#${String(issue)} cannot be Ready: Issue Type not set.`);
  }
  if (!Object.hasOwn(READY_NEEDS, found.type)) {
    throw new Error(`#${String(issue)} cannot be Ready: Issue Type ${found.type} is not one of ${ISSUE_TYPE_NAMES.join(', ')}.`);
  }
  const needed: readonly (keyof typeof FIELD_LABELS)[] = READY_NEEDS[found.type as IssueTypeName];
  const missing = needed.filter((field) => found[field] === undefined).map((field) => FIELD_LABELS[field]);
  if (missing.length > 0) {
    throw new Error(`#${String(issue)} is a ${found.type} and cannot be Ready: ${missing.join(', ')} not set.`);
  }
}

export function setStatus(issue: number, status: StatusName, deps: GhDeps): void {
  const env = boardEnv(deps.env);
  if (status === 'Ready') requireReadyFields(issue, deps);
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
  const valueOf = (field: string): string | undefined =>
    found.issueFieldValues.nodes.find((node) => node?.field?.id === field)?.name;
  return {
    type: found.issueType?.name,
    kind: valueOf(KIND_FIELD),
    priority: valueOf(PRIORITY_FIELD),
    effort: valueOf(EFFORT_FIELD),
  };
}

export function formatClassification({ type, kind, priority, effort }: Classification): string {
  return [
    `Type: ${type ?? 'not set'}`,
    `Kind: ${kind ?? 'not set'}`,
    `Priority: ${priority ?? 'not set'}`,
    `Effort: ${effort ?? 'not set'}`,
  ].join('\n');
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

function setField(issue: number, field: string, option: string, deps: GhDeps): void {
  mutateIssue(
    issue,
    (id) =>
      `mutation($id: ID!) { setIssueFieldValue(input: {issueId: ${id}, issueFields: [{fieldId: "${field}", singleSelectOptionId: "${option}"}]}) { issue { id } } }`,
    deps,
  );
}

export function setKind(issue: number, kind: string, deps: GhDeps): void {
  if (!isKindName(kind)) {
    throw new Error(`"${kind}" is not a Kind. Use one of: ${KIND_NAMES.join(', ')}.`);
  }
  setField(issue, KIND_FIELD, KIND_OPTIONS[kind], deps);
}

export function setPriority(issue: number, priority: string, deps: GhDeps): void {
  if (!isPriorityName(priority)) {
    throw new Error(`"${priority}" is not a Priority. Use one of: ${PRIORITY_NAMES.join(', ')}.`);
  }
  setField(issue, PRIORITY_FIELD, PRIORITY_OPTIONS[priority], deps);
}

export function setEffort(issue: number, effort: string, deps: GhDeps): void {
  if (!isEffortName(effort)) {
    throw new Error(`"${effort}" is not an Effort. Use one of: ${EFFORT_NAMES.join(', ')}.`);
  }
  setField(issue, EFFORT_FIELD, EFFORT_OPTIONS[effort], deps);
}

export type MigrationReport = {
  readonly migrated: readonly number[];
  readonly skipped: number;
  readonly problems: readonly { readonly issue: number; readonly reason: string }[];
};

type ListedIssue = { readonly number: number; readonly labels: readonly { readonly name: string }[] };

type Choice<T> = { readonly value: T; readonly problem?: undefined } | { readonly value?: undefined; readonly problem: string };

function fromLabel<T extends string>(issue: ListedIssue, prefix: string, isName: (value: string) => value is T): Choice<T> {
  const labels = issue.labels.map((label) => label.name).filter((name) => name.startsWith(prefix));
  if (labels.length === 0) return { problem: `no ${prefix}* label` };
  if (labels.length > 1) return { problem: `${String(labels.length)} ${prefix}* labels: ${labels.join(', ')}` };
  const raw = (labels[0] ?? '').slice(prefix.length);
  const name = raw.charAt(0).toUpperCase() + raw.slice(1);
  return isName(name) ? { value: name } : { problem: `${prefix}${raw} names no option` };
}

type Plan = { readonly type: IssueTypeName | undefined; readonly kind: KindName | undefined; readonly problems: readonly string[] };

function plan<T extends string>(current: string | undefined, label: Choice<T>, field: string): { readonly set?: T; readonly problems: readonly string[] } {
  if (current === undefined) return label.problem === undefined ? { set: label.value, problems: [] } : { problems: [label.problem] };
  if (label.value !== undefined && label.value !== current) return { problems: [`${field} ${current} disagrees with its label ${label.value}`] };
  return { problems: [] };
}

function planIssue(issue: ListedIssue, current: Classification): Plan {
  const type = plan(current.type, fromLabel(issue, 'type:', isIssueTypeName), 'Type');
  const isFeature = (current.type ?? type.set) === 'Feature';
  const kind = isFeature ? plan(current.kind, fromLabel(issue, 'kind:', isKindName), 'Kind') : { problems: [] };
  return { type: type.set, kind: 'set' in kind ? kind.set : undefined, problems: [...type.problems, ...kind.problems] };
}

export function migrateLabels(deps: GhDeps, log: (line: string) => void = () => undefined): MigrationReport {
  const listed = deps.gh(
    ['issue', 'list', '--repo', `${PROJECT.owner}/${PROJECT.repository}`, '--state', 'all', '--limit', '5000', '--json', 'number,labels'],
    deps.env,
  );
  const issues = (JSON.parse(listed) as readonly ListedIssue[]).toSorted((a, b) => a.number - b.number);
  const migrated: number[] = [];
  const problems: { issue: number; reason: string }[] = [];
  let skipped = 0;
  for (const issue of issues) {
    const { type, kind, problems: found } = planIssue(issue, readClassification(issue.number, deps));
    if (found.length > 0) {
      const reason = found.join('; ');
      problems.push({ issue: issue.number, reason });
      log(`#${String(issue.number)} reported: ${reason}`);
    } else if (type === undefined && kind === undefined) {
      skipped += 1;
    } else {
      if (type !== undefined) setType(issue.number, type, deps);
      if (kind !== undefined) setKind(issue.number, kind, deps);
      migrated.push(issue.number);
      log(`#${String(issue.number)} migrated: ${[type, kind].filter((value) => value !== undefined).join(', ')}`);
    }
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
  console.error(`Usage: node tools/tracker.ts status <issue>\n       node tools/tracker.ts set <issue> <${STATUS_NAMES.join(' | ')}>\n       node tools/tracker.ts show <issue>\n       node tools/tracker.ts set-type <issue> <${ISSUE_TYPE_NAMES.join(' | ')}>\n       node tools/tracker.ts set-kind <issue> <${KIND_NAMES.join(' | ')}>\n       node tools/tracker.ts set-priority <issue> <${PRIORITY_NAMES.join(' | ')}>\n       node tools/tracker.ts set-effort <issue> <${EFFORT_NAMES.join(' | ')}>\n       node tools/tracker.ts migrate-labels`);
  return process.exit(2);
}

if (import.meta.main) {
  const [command, rawIssue, rawValue] = process.argv.slice(2);
  if (command === 'migrate-labels' && rawIssue === undefined) {
    try {
      console.log(formatMigration(migrateLabels(processGh, console.log)));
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
    } else if (command === 'set-priority' && rawValue !== undefined) {
      setPriority(issue, rawValue, processGh);
      console.log(`#${String(issue)} is ${rawValue}.`);
    } else if (command === 'set-effort' && rawValue !== undefined) {
      setEffort(issue, rawValue, processGh);
      console.log(`#${String(issue)} has ${rawValue} effort.`);
    } else {
      usage();
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
