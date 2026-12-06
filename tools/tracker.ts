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

export function readClassification(issue: number, deps: GhDeps): Classification {
  const answer = deps.gh(
    [
      'api',
      'graphql',
      '-F',
      `number=${String(issue)}`,
      '-f',
      `query=query($number: Int!) { repository(owner: "${PROJECT.owner}", name: "${PROJECT.repository}") { issue(number: $number) { issueType { name } issueFieldValues(first: 20) { nodes { ... on IssueFieldSingleSelectValue { name field { ... on IssueFieldSingleSelect { name } } } } } } } }`,
      '--jq',
      '.data.repository.issue | {type: .issueType.name, kind: ([.issueFieldValues.nodes[] | select(.field.name == "Kind") | .name] | first)}',
    ],
    deps.env,
  );
  const parsed = JSON.parse(answer) as { readonly type: string | null; readonly kind: string | null };
  return { type: parsed.type ?? undefined, kind: parsed.kind ?? undefined };
}

export function setType(issue: number, type: string, deps: GhDeps): void {
  if (!isIssueTypeName(type)) {
    throw new Error(`"${type}" is not an issue type. Use one of: ${ISSUE_TYPE_NAMES.join(', ')}.`);
  }
  const id = issueNodeId(issue, deps);
  deps.gh(
    [
      'api',
      'graphql',
      '-f',
      `query=mutation($id: ID!) { updateIssueIssueType(input: {issueId: $id, issueTypeId: "${ISSUE_TYPES[type]}"}) { issue { id } } }`,
      '-f',
      `id=${id}`,
    ],
    deps.env,
  );
}

export function setKind(issue: number, kind: string, deps: GhDeps): void {
  if (!isKindName(kind)) {
    throw new Error(`"${kind}" is not a Kind. Use one of: ${KIND_NAMES.join(', ')}.`);
  }
  const id = issueNodeId(issue, deps);
  deps.gh(
    [
      'api',
      'graphql',
      '-f',
      `query=mutation($id: ID!) { setIssueFieldValue(input: {issueId: $id, issueFields: [{fieldId: "${KIND_FIELD}", singleSelectOptionId: "${KIND_OPTIONS[kind]}"}]}) { issue { id } } }`,
      '-f',
      `id=${id}`,
    ],
    deps.env,
  );
}

export const processGh: GhDeps = { env: process.env, gh: runGh };

function usage(): never {
  console.error(`Usage: node tools/tracker.ts status <issue>\n       node tools/tracker.ts set <issue> <${STATUS_NAMES.join(' | ')}>\n       node tools/tracker.ts show <issue>\n       node tools/tracker.ts set-type <issue> <${ISSUE_TYPE_NAMES.join(' | ')}>\n       node tools/tracker.ts set-kind <issue> <${KIND_NAMES.join(' | ')}>`);
  return process.exit(2);
}

if (import.meta.main) {
  const [command, rawIssue, rawStatus] = process.argv.slice(2);
  const issue = Number(rawIssue);
  if (!Number.isInteger(issue) || issue <= 0) usage();
  try {
    if (command === 'status' && rawStatus === undefined) {
      console.log(readStatus(issue, processGh) ?? 'not on the board');
    } else if (command === 'set' && rawStatus !== undefined && isStatusName(rawStatus)) {
      setStatus(issue, rawStatus, processGh);
      console.log(`#${String(issue)} is ${rawStatus}.`);
    } else if (command === 'show' && rawStatus === undefined) {
      const { type, kind } = readClassification(issue, processGh);
      console.log(`Type: ${type ?? 'not set'}\nKind: ${kind ?? 'not set'}`);
    } else if (command === 'set-type' && rawStatus !== undefined) {
      setType(issue, rawStatus, processGh);
      console.log(`#${String(issue)} is a ${rawStatus}.`);
    } else if (command === 'set-kind' && rawStatus !== undefined) {
      setKind(issue, rawStatus, processGh);
      console.log(`#${String(issue)} is ${rawStatus}.`);
    } else {
      usage();
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
