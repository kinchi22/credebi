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

export type Classification = {
  readonly type: string | undefined;
  readonly kind: string | undefined;
  readonly priority: string | undefined;
};

export type GhDeps = {
  readonly env: GhEnv;
  readonly gh: GhRunner;
};

export type StatusDeps = GhDeps & {
  readonly sleep: (milliseconds: number) => void;
};

const POLL_INTERVAL_MS = 500;
const POLLS_AWAITING_AUTOMATION = 10;
const POLLS_CONFIRMING_HOLD = 11;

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
  Feature: ['kind', 'priority'],
  Bug: ['priority'],
  Task: [],
} as const;

const FIELD_LABELS = { kind: 'Kind', priority: 'Priority' } as const;

function requireReadyFields(issue: number, deps: GhDeps): void {
  const found = readClassification(issue, deps);
  if (found.type === undefined) {
    throw new Error(`#${String(issue)} cannot be Ready: Issue Type not set.`);
  }
  if (!isIssueTypeName(found.type)) {
    throw new Error(`#${String(issue)} cannot be Ready: Issue Type ${found.type} is not one of ${ISSUE_TYPE_NAMES.join(', ')}.`);
  }
  const needed: readonly (keyof typeof FIELD_LABELS)[] = READY_NEEDS[found.type];
  const missing = needed.filter((field) => found[field] === undefined).map((field) => FIELD_LABELS[field]);
  if (missing.length > 0) {
    throw new Error(`#${String(issue)} is a ${found.type} and cannot be Ready: ${missing.join(', ')} not set.`);
  }
}

function awaitAutomatedStatus(issue: number, deps: StatusDeps): void {
  for (let poll = 0; poll < POLLS_AWAITING_AUTOMATION; poll++) {
    if (readStatus(issue, deps) !== undefined) return;
    deps.sleep(POLL_INTERVAL_MS);
  }
}

function confirmStatusHolds(issue: number, status: StatusName, deps: StatusDeps): void {
  for (let poll = 0; poll < POLLS_CONFIRMING_HOLD; poll++) {
    if (poll > 0) deps.sleep(POLL_INTERVAL_MS);
    let found: string | undefined;
    try {
      found = readStatus(issue, deps);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      throw new Error(`#${String(issue)} was set to ${status}, but reading it back failed: ${reason}`, { cause: error });
    }
    if (found !== status) {
      throw new Error(
        `#${String(issue)} was set to ${status}, but the board shows ${found ?? 'no Status for it'}.`,
      );
    }
  }
}

export function setStatus(issue: number, status: StatusName, deps: StatusDeps): void {
  const env = boardEnv(deps.env);
  if (status === 'Ready') requireReadyFields(issue, deps);
  const hadStatus = readStatus(issue, deps) !== undefined;
  const url = `https://github.com/${PROJECT.owner}/${PROJECT.repository}/issues/${String(issue)}`;
  const item = deps.gh(
    ['project', 'item-add', PROJECT.number, '--owner', PROJECT.owner, '--url', url, '--format', 'json', '--jq', '.id'],
    env,
  );
  if (!hadStatus) awaitAutomatedStatus(issue, deps);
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
  confirmStatusHolds(issue, status, deps);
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
  };
}

export function formatClassification({ type, kind, priority }: Classification): string {
  return [
    `Type: ${type ?? 'not set'}`,
    `Kind: ${kind ?? 'not set'}`,
    `Priority: ${priority ?? 'not set'}`,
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

const sleepSignal = new Int32Array(new SharedArrayBuffer(4));

export const processGh: StatusDeps = {
  env: process.env,
  gh: runGh,
  sleep: (milliseconds) => {
    Atomics.wait(sleepSignal, 0, 0, milliseconds);
  },
};

function usage(): never {
  console.error(`Usage: node tools/tracker.ts status <issue>\n       node tools/tracker.ts set <issue> <${STATUS_NAMES.join(' | ')}>\n       node tools/tracker.ts show <issue>\n       node tools/tracker.ts set-type <issue> <${ISSUE_TYPE_NAMES.join(' | ')}>\n       node tools/tracker.ts set-kind <issue> <${KIND_NAMES.join(' | ')}>\n       node tools/tracker.ts set-priority <issue> <${PRIORITY_NAMES.join(' | ')}>`);
  return process.exit(2);
}

if (import.meta.main) {
  const [command, rawIssue, rawValue] = process.argv.slice(2);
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
    } else {
      usage();
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
