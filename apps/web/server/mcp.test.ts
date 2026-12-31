import {
  domainError,
  err,
  ok,
  type AccountGroupId,
  type AccountId,
  type ConnectionId,
  type DomainError,
  type EntryId,
  type Money,
  type Result,
  type Scope,
  type UserId,
} from '@repo/contracts';
import {
  type AccessGrant,
  type AssetsAndLiabilities,
  type AuthContext,
  type ChartNode,
  type Entry,
  type EntryDraft,
  type IncomeStatement,
  type LogFields,
  type Logger,
} from '@repo/core';
import { type BudgetReport } from '@repo/core/budget';
import { SEARCH_LIMIT, type PostAnswer, type PostOptions } from '@repo/core/entries';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  accessTokenVerifier,
  authContextOf,
  discoveryResponse,
  serveMcp,
  type McpDependencies,
} from './mcp';

const MCP_PATH = '/mcp';

const PROTECTED_RESOURCE_PATH = '/.well-known/oauth-protected-resource/mcp';

const AUTHORIZATION_SERVER_PATH = '/.well-known/oauth-authorization-server';

const ORIGIN = 'https://books.example';

const PROTOCOL_VERSION = '2026-07-28';

const USER_ID = '01920000-0000-7000-8000-000000000001' as UserId;

const CLIENT_ID = 'https://client.example/client.json';

const CONNECTION_ID = '01920000-0000-7000-8000-0000000000e1' as ConnectionId;

const UNAVAILABLE = domainError('DEPENDENCY_UNAVAILABLE', 'The database is down.');

const CASH: Extract<ChartNode, { kind: 'account' }> = {
  kind: 'account',
  account: {
    id: '01920000-0000-7000-8000-0000000000a1' as AccountId,
    accountType: 'asset',
    groupId: null,
    name: 'Cash',
    description: 'Notes and coins',
    position: 0,
    activeFrom: '2026-01-01',
    activeUntil: null,
    fixed: false,
  },
};

const CARDS: Extract<ChartNode, { kind: 'group' }> = {
  kind: 'group',
  group: {
    id: '01920000-0000-7000-8000-0000000000b1' as AccountGroupId,
    accountType: 'liability',
    name: 'Cards',
    description: null,
    position: 1,
    collapsed: false,
  },
  accounts: [
    {
      id: '01920000-0000-7000-8000-0000000000a2' as AccountId,
      accountType: 'liability',
      groupId: '01920000-0000-7000-8000-0000000000b1' as AccountGroupId,
      name: 'Credit card',
      description: null,
      position: 0,
      activeFrom: '2026-01-01',
      activeUntil: '2026-12-31',
      fixed: false,
    },
  ],
};

const CASH_ID = '01920000-0000-7000-8000-0000000000a1' as AccountId;

const FOOD_ID = '01920000-0000-7000-8000-0000000000a3' as AccountId;

const GROUP_ID = '01920000-0000-7000-8000-0000000000b1' as AccountGroupId;

const won = (amount: number): Money => amount as Money;

function entryOn(day: number): Entry {
  const entryDate = new Date(Date.UTC(2026, 0, day)).toISOString().slice(0, 10);
  return {
    id: `01920000-0000-7000-8000-${String(day).padStart(12, '0')}` as EntryId,
    entryDate,
    title: 'Lunch',
    memo: `Noodles on ${entryDate}`,
    lines: [
      { account: FOOD_ID, accountName: 'Food', side: 'debit', amount: won(9000) },
      { account: CASH_ID, accountName: 'Cash', side: 'credit', amount: won(9000) },
    ],
    total: won(9000),
    createdAt: new Date(`${entryDate}T03:04:05.678Z`),
    enteredAt: new Date(`${entryDate}T03:04:05.678Z`),
  };
}

const entriesNewestFirst = (count: number): readonly Entry[] =>
  Array.from({ length: count }, (_, index) => entryOn(count - index));

const sectionOf = (total: number, collapsed = true) => ({
  total: won(total),
  rows: [
    {
      kind: 'group' as const,
      group: GROUP_ID,
      name: 'Cash and deposits',
      total: won(total),
      collapsed,
      accounts: [{ kind: 'account' as const, account: CASH_ID, name: 'Cash', total: won(total) }],
    },
  ],
});

const toolSectionOf = (total: number) => ({
  total,
  rows: [
    {
      kind: 'group',
      group: GROUP_ID,
      name: 'Cash and deposits',
      total,
      accounts: [{ kind: 'account', account: CASH_ID, name: 'Cash', total }],
    },
  ],
});

const ASSETS_AND_LIABILITIES: Result<AssetsAndLiabilities, DomainError> = ok({
  assets: sectionOf(87500),
  liabilities: { total: won(0), rows: [] },
  netWorth: won(87500),
});

const LIVING_ID = '01920000-0000-7000-8000-0000000000b2' as AccountGroupId;

const BUDGET_REPORT: BudgetReport = {
  revenue: {
    budget: 0 as Money,
    actual: 0 as Money,
    fixed: { budget: 0 as Money, actual: 0 as Money },
    variable: { budget: 0 as Money, actual: 0 as Money },
    rows: [],
  },
  expense: {
    budget: 30000 as Money,
    actual: 12500 as Money,
    fixed: { budget: 20000 as Money, actual: 10000 as Money },
    variable: { budget: 10000 as Money, actual: 2500 as Money },
    rows: [
      {
        kind: 'group',
        group: LIVING_ID,
        name: 'Living',
        collapsed: true,
        budget: 20000 as Money,
        actual: 10000 as Money,
        accounts: [
          { kind: 'account', account: FOOD_ID, name: 'Food', fixed: true, budget: 20000 as Money, actual: 10000 as Money },
        ],
      },
      { kind: 'account', account: CASH_ID, name: 'Rent', fixed: false, budget: 10000 as Money, actual: 2500 as Money },
    ],
  },
  netIncome: { budget: -30000 as Money, actual: -12500 as Money },
  unbudgetedMonths: ['2026-06'],
};

const INCOME_STATEMENT: Result<IncomeStatement, DomainError> = ok({
  revenue: {
    total: won(0),
    fixed: won(0),
    variable: won(0),
    rows: [
      {
        kind: 'group',
        group: GROUP_ID,
        name: 'Cash and deposits',
        collapsed: false,
        total: won(0),
        accounts: [{ kind: 'account', account: CASH_ID, name: 'Cash', total: won(0), fixed: true }],
      },
    ],
  },
  expense: {
    total: won(12500),
    fixed: won(10000),
    variable: won(2500),
    rows: [{ kind: 'account', account: FOOD_ID, name: 'Food', total: won(12500), fixed: true }],
  },
  netIncome: won(-12500),
});

const grantFor = (scopes: readonly Scope[]): AccessGrant => ({
  auth: { userId: USER_ID, scopes },
  clientId: CLIENT_ID,
  expiresAt: new Date(Date.now() + 3_600_000),
});

const GRANTS: Readonly<Record<string, AccessGrant>> = {
  reader: grantFor(['read']),
  writer: grantFor(['write']),
  both: grantFor(['read', 'write']),
  connected: { ...grantFor(['write']), auth: { userId: USER_ID, scopes: ['write'], connectionId: CONNECTION_ID } },
};

type Fakes = McpDependencies & {
  readonly logged: LogFields[];
  readonly warned: LogFields[];
  readonly warnings: string[];
  readonly informed: LogFields[];
  readonly charted: AuthContext[];
  readonly asked: { readonly auth: AuthContext; readonly query: unknown }[];
  readonly drafts: {
    readonly auth: AuthContext;
    readonly draft: EntryDraft;
    readonly options: PostOptions | undefined;
  }[];
  readonly corrected: { readonly auth: AuthContext; readonly id: string; readonly draft: EntryDraft }[];
  readonly deleted: { readonly auth: AuthContext; readonly id: string }[];
  readonly budgeted: { readonly auth: AuthContext; readonly input: unknown }[];
};

function fakes({
  chart = ok([CASH, CARDS]),
  found = ok([]),
  assetsAndLiabilities = ASSETS_AND_LIABILITIES,
  statement = INCOME_STATEMENT,
  budgetReport = ok(BUDGET_REPORT),
  posting,
  deletion = ok(undefined),
  correction,
  budgeting = ok(undefined),
  resolved,
}: {
  readonly chart?: Result<readonly ChartNode[], DomainError>;
  readonly found?: Result<readonly Entry[], DomainError>;
  readonly assetsAndLiabilities?: Result<AssetsAndLiabilities, DomainError>;
  readonly statement?: Result<IncomeStatement, DomainError>;
  readonly budgetReport?: Result<BudgetReport, DomainError>;
  readonly posting?: Result<PostAnswer, DomainError>;
  readonly deletion?: Result<void, DomainError>;
  readonly correction?: Result<Entry, DomainError>;
  readonly budgeting?: Result<void, DomainError>;
  readonly resolved?: Result<AccessGrant | undefined, DomainError>;
} = {}): Fakes {
  const charted: AuthContext[] = [];
  const asked: { auth: AuthContext; query: unknown }[] = [];
  const drafts: { auth: AuthContext; draft: EntryDraft; options: PostOptions | undefined }[] = [];
  const deleted: { auth: AuthContext; id: string }[] = [];
  const corrected: { auth: AuthContext; id: string; draft: EntryDraft }[] = [];
  const budgeted: { auth: AuthContext; input: unknown }[] = [];
  const logged: LogFields[] = [];
  const warned: LogFields[] = [];
  const warnings: string[] = [];
  const informed: LogFields[] = [];
  return {
    logged,
    logger: {
      error: (fields) => {
        logged.push(fields);
      },
      warn: (fields, message) => {
        warned.push(fields);
        warnings.push(message);
      },
      info: (fields) => {
        informed.push(fields);
      },
    },
    warned,
    warnings,
    informed,
    charted,
    deleted,
    corrected,
    budgeted,
    asked,
    drafts,
    resolveAccessToken: (token) => Promise.resolve(resolved ?? ok(GRANTS[token])),
    getChart: (auth) => {
      charted.push(auth);
      return Promise.resolve(chart);
    },
    searchEntries: (auth, criteria, limit) => {
      asked.push({ auth, query: criteria });
      return Promise.resolve(found.ok ? ok(found.value.slice(0, limit)) : found);
    },
    getAssetsAndLiabilities: (auth, day) => {
      asked.push({ auth, query: day });
      return Promise.resolve(assetsAndLiabilities);
    },
    getIncomeStatement: (auth, range) => {
      asked.push({ auth, query: range });
      return Promise.resolve(statement);
    },
    getBudgetReport: (auth, range) => {
      asked.push({ auth, query: range });
      return Promise.resolve(budgetReport);
    },
    editEntry: (auth, id, draft) => {
      corrected.push({ auth, id, draft });
      return Promise.resolve(correction ?? ok(entryOn(corrected.length + 20)));
    },
    deleteEntry: (auth, id) => {
      deleted.push({ auth, id });
      return Promise.resolve(deletion);
    },
    setBudgets: (auth, input) => {
      budgeted.push({ auth, input });
      return Promise.resolve(budgeting);
    },
    postEntry: (auth, draft, options) => {
      drafts.push({ auth, draft, options });
      return Promise.resolve(posting ?? ok({ outcome: 'posted', entry: entryOn(drafts.length) }));
    },
  };
}

const serving = (dependencies: McpDependencies = fakes()) => serveMcp(() => dependencies);

const get = (path: string, origin = ORIGIN): Request => new Request(`${origin}${path}`);

async function documentAt(path: string, origin = ORIGIN): Promise<Record<string, unknown>> {
  const response = discoveryResponse(get(path, origin));
  expect(response.status).toBe(200);
  return (await response.json()) as Record<string, unknown>;
}

function mcpCall(
  token: string | undefined,
  method: string,
  params: Readonly<Record<string, unknown>> = {},
  signal?: AbortSignal,
): Request {
  return new Request(`${ORIGIN}${MCP_PATH}`, {
    method: 'POST',
    ...(signal === undefined ? {} : { signal }),
    headers: {
      ...(token === undefined ? {} : { authorization: `Bearer ${token}` }),
      accept: 'application/json, text/event-stream',
      'content-type': 'application/json',
      'mcp-protocol-version': PROTOCOL_VERSION,
      'mcp-method': method,
      ...(typeof params['name'] === 'string' ? { 'mcp-name': params['name'] } : {}),
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method,
      params: {
        ...params,
        _meta: {
          'io.modelcontextprotocol/protocolVersion': PROTOCOL_VERSION,
          'io.modelcontextprotocol/clientCapabilities': {},
          'io.modelcontextprotocol/clientInfo': { name: 'unit', version: '1.0.0' },
        },
      },
    }),
  });
}

describe('discoveryResponse', () => {
  it('names the MCP URL as the resource, this origin as its authorization server, and both scopes', async () => {
    expect(await documentAt(PROTECTED_RESOURCE_PATH)).toEqual({
      resource: `${ORIGIN}/mcp`,
      authorization_servers: [ORIGIN],
      scopes_supported: ['read', 'write'],
    });
  });

  it('describes this origin as an authorization server with S256, no client secret, CIMD, iss and no registration', async () => {
    expect(await documentAt(AUTHORIZATION_SERVER_PATH)).toEqual({
      issuer: ORIGIN,
      authorization_endpoint: `${ORIGIN}/oauth/authorize`,
      token_endpoint: `${ORIGIN}/oauth/token`,
      response_types_supported: ['code'],
      grant_types_supported: ['authorization_code', 'refresh_token'],
      code_challenge_methods_supported: ['S256'],
      token_endpoint_auth_methods_supported: ['none'],
      client_id_metadata_document_supported: true,
      authorization_response_iss_parameter_supported: true,
      scopes_supported: ['read', 'write'],
    });
  });

  it('takes every URL from the origin the request reached', async () => {
    const origin = 'https://preview.example';

    expect(await documentAt(PROTECTED_RESOURCE_PATH, origin)).toMatchObject({
      resource: `${origin}/mcp`,
      authorization_servers: [origin],
    });
    expect(await documentAt(AUTHORIZATION_SERVER_PATH, origin)).toMatchObject({
      issuer: origin,
      authorization_endpoint: `${origin}/oauth/authorize`,
      token_endpoint: `${origin}/oauth/token`,
    });
  });

  it('takes the origin from the host the request was forwarded for, as a proxy in front of the server names it', async () => {
    const request = new Request(`http://localhost:3000${AUTHORIZATION_SERVER_PATH}`, {
      headers: { 'x-forwarded-host': 'books.example', 'x-forwarded-proto': 'https' },
    });

    expect(await discoveryResponse(request).json()).toMatchObject({ issuer: 'https://books.example' });
  });

  it('takes the origin from the Host header when nothing forwarded the request', async () => {
    const request = new Request(`http://localhost:3000${AUTHORIZATION_SERVER_PATH}`, {
      headers: { host: '127.0.0.1:3000' },
    });

    expect(await discoveryResponse(request).json()).toMatchObject({ issuer: 'http://127.0.0.1:3000' });
  });


  it('answers 404 for a path that is neither document', () => {
    expect(discoveryResponse(get('/.well-known/openid-configuration')).status).toBe(404);
  });
});

async function resultOf(response: Response): Promise<Record<string, unknown>> {
  expect(response.status).toBe(200);
  const { result } = (await response.json()) as { result: Record<string, unknown> };
  return result;
}

async function toolNames(token: string, dependencies?: McpDependencies): Promise<string[]> {
  const result = await resultOf(await serving(dependencies)(mcpCall(token, 'tools/list')));
  return (result['tools'] as { name: string }[]).map(({ name }) => name);
}

const callTool = (
  token: string,
  name: string,
  dependencies?: McpDependencies,
  args: Readonly<Record<string, unknown>> = {},
  signal?: AbortSignal,
) => serving(dependencies)(mcpCall(token, 'tools/call', { name, arguments: args }, signal));

const READ_TOOLS = [
  'list_accounts',
  'search_entries',
  'get_assets_and_liabilities',
  'get_income_statement',
  'get_budget',
];

const WRITE_TOOLS = ['create_entry', 'correct_entry', 'delete_entry', 'set_budgets'];

const READ_CALLS: readonly (readonly [string, Readonly<Record<string, unknown>>])[] = [
  ['list_accounts', {}],
  ['search_entries', {}],
  ['get_assets_and_liabilities', { date: '2026-09-16' }],
  ['get_income_statement', { from: '2026-09-01', to: '2026-09-30' }],
  ['get_budget', { month: '2026-09' }],
];

const COFFEE = {
  entryDate: '2026-09-15',
  title: 'Coffee',
  memo: 'With a friend',
  lines: [
    { account: FOOD_ID, side: 'debit', amount: 4500 },
    { account: CASH_ID, side: 'credit', amount: 4500 },
  ],
} as const;

const postedEntry = (entry: Entry) => ({
  id: entry.id,
  entryDate: entry.entryDate,
  title: entry.title,
  memo: entry.memo,
  lines: entry.lines.map(({ account, accountName, side, amount }) => ({ account, accountName, side, amount })),
  total: entry.total,
  createdAt: entry.createdAt.toISOString(),
});

describe('serveMcp', () => {
  it.each([
    ['no Access token', undefined],
    ['a token that is not live', 'not-a-live-token'],
  ])('answers a call with %s with a challenge naming the protected resource metadata', async (_, token) => {
    const response = await serving()(mcpCall(token, 'tools/list'));

    expect(response.status).toBe(401);
    expect(response.headers.get('www-authenticate')).toMatch(
      new RegExp(`^Bearer .*resource_metadata="${ORIGIN}${PROTECTED_RESOURCE_PATH}"`),
    );
  });

  it('names the protected resource metadata at the host the request was forwarded for', async () => {
    const request = new Request(`http://localhost:3000${MCP_PATH}`, {
      method: 'POST',
      headers: { 'x-forwarded-host': 'books.example', 'x-forwarded-proto': 'https' },
    });

    const response = await serving()(request);

    expect(response.headers.get('www-authenticate')).toContain(
      `resource_metadata="https://books.example${PROTECTED_RESOURCE_PATH}"`,
    );
  });

  it('answers 500 when the Access token cannot be looked up', async () => {
    const response = await serving(fakes({ resolved: err(UNAVAILABLE) }))(mcpCall('reader', 'tools/list'));

    expect(response.status).toBe(500);
    expect(await response.json()).toMatchObject({ error: 'server_error' });
  });

  it('names itself to a client discovering it', async () => {
    const response = await serving()(mcpCall('reader', 'server/discover'));

    const { result } = (await response.json()) as {
      result: { _meta: Record<string, { name: string; version: string }> };
    };
    expect(result._meta['io.modelcontextprotocol/serverInfo']).toEqual({
      name: 'credebi',
      version: expect.stringMatching(/^\d+\.\d+\.\d+$/) as unknown,
    });
  });

  it('lists the reading tools alone to a Connection with read alone', async () => {
    expect(await toolNames('reader')).toEqual(READ_TOOLS);
  });

  it('lists the writing tools alone to a Connection with write alone', async () => {
    expect(await toolNames('writer')).toEqual(WRITE_TOOLS);
  });

  it('lists the reading and writing tools to a Connection with both', async () => {
    expect(await toolNames('both')).toEqual([...READ_TOOLS, ...WRITE_TOOLS]);
  });

  it('describes create_entry as a tool that adds, never destroys, repeats safely only with a Request key, and the arguments it takes', async () => {
    const result = await resultOf(await serving()(mcpCall('writer', 'tools/list')));

    const [listed] = result['tools'] as {
      name: string;
      description: string;
      inputSchema: { properties?: object; required?: string[] };
      annotations: Record<string, unknown>;
    }[];
    expect(listed?.name).toBe('create_entry');
    expect(listed?.description).toMatch(/Posts an Entry/);
    expect(JSON.stringify(listed)).toMatch(/minor units, greater than zero/i);
    expect(listed?.description).toMatch(/debits must equal the credits/);
    expect(listed?.description).toMatch(/active on entryDate/);
    expect(listed?.description).toMatch(/requestKey/);
    expect(listed?.description).toMatch(/CONFLICT/);
    expect(listed?.annotations).toEqual({
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    });
    expect(Object.keys(listed?.inputSchema.properties ?? {})).toEqual([
      'entryDate',
      'title',
      'memo',
      'lines',
      'requestKey',
    ]);
    expect(listed?.inputSchema.required).toEqual(['entryDate', 'lines']);
  });

  it.each([
    ['list_accounts', /Chart of accounts/, []],
    ['search_entries', /most recent first/, ['from', 'to', 'account', 'title', 'memo', 'limit']],
    ['get_assets_and_liabilities', /Assets and liabilities/, ['date']],
    ['get_income_statement', /Income statement/, ['from', 'to']],
    ['get_budget', /Budgets/, ['month']],
  ])('describes %s as a read-only tool and the arguments it takes', async (name, description, properties) => {
    const result = await resultOf(await serving()(mcpCall('reader', 'tools/list')));

    const listed = (result['tools'] as { name: string; inputSchema: { properties?: object } }[]).find(
      (tool) => tool.name === name,
    );
    expect(listed).toMatchObject({
      description: expect.stringMatching(description) as unknown,
      inputSchema: { type: 'object' },
      annotations: { readOnlyHint: true },
    });
    expect(Object.keys(listed?.inputSchema.properties ?? {})).toEqual(properties);
  });

  it('describes search_entries by its order, inclusive days, whole-Title and substring matching, Reversals and limit', async () => {
    const result = await resultOf(await serving()(mcpCall('reader', 'tools/list')));

    const listed = (result['tools'] as { name: string }[]).find((tool) => tool.name === 'search_entries');
    const text = JSON.stringify(listed);
    expect(text).toMatch(/most recent first/);
    expect(text).toMatch(/First day, inclusive/);
    expect(text).toMatch(/Last day, inclusive/);
    expect(text).toMatch(/whole Title, ignoring case/);
    expect(text).toMatch(/substring of the memo/);
    expect(text).toMatch(/Reversals.*never appear/);
    expect(text).toMatch(/Defaults to 100/);
    expect(text).toMatch(/Account id from list_accounts/);
  });

  it.each([['get_assets_and_liabilities'], ['get_income_statement']])(
    'describes %s by what it answers and that amounts are in minor units',
    async (name) => {
      const result = await resultOf(await serving()(mcpCall('reader', 'tools/list')));

      const listed = (result['tools'] as { name: string; description: string }[]).find(
        (tool) => tool.name === name,
      );
      expect(listed?.description).toMatch(/Reads the User's/);
      expect(listed?.description).toMatch(/minor units/);
    },
  );

  it('describes the range of days of get_income_statement as inclusive', async () => {
    const result = await resultOf(await serving()(mcpCall('reader', 'tools/list')));

    const listed = (result['tools'] as { name: string }[]).find((tool) => tool.name === 'get_income_statement');
    expect(JSON.stringify(listed)).toMatch(/First day, inclusive.*Last day, inclusive/);
  });

  it('describes get_budget by its one month, what a budget and an actual are, that none set is 0 and minor units', async () => {
    const result = await resultOf(await serving()(mcpCall('reader', 'tools/list')));

    const listed = (result['tools'] as { name: string; inputSchema: { required?: string[] } }[]).find(
      (tool) => tool.name === 'get_budget',
    );
    const text = JSON.stringify(listed);
    expect(text.match(/one calendar month/g)).toHaveLength(1);
    expect(text).toMatch(/budget is what the User planned/);
    expect(text).toMatch(/fixed part is what the Accounts marked as fixed/);
    expect(text).toMatch(/actual is what its Entries of that month add up to/);
    expect(text.match(/0 if none is set/g)).toHaveLength(1);
    expect(text.match(/minor units/g)).toHaveLength(1);
    expect(listed?.inputSchema.required).toEqual(['month']);
  });

  it('states each rule of create_entry once across its description and schema', async () => {
    const result = await resultOf(await serving()(mcpCall('writer', 'tools/list')));

    const listed = (result['tools'] as { name: string }[]).find((tool) => tool.name === 'create_entry');
    const text = JSON.stringify(listed);
    expect(text.match(/greater than zero/g)).toHaveLength(1);
    expect(text).toMatch(/Account id from list_accounts/);
    expect(text).toMatch(/Two or more lines/);
    expect(text).toMatch(/new for each Entry/);
    expect(text.match(/debits must equal/g)).toHaveLength(1);
  });

  it('lists the Chart of accounts of the Access token\'s User, in order', async () => {
    const dependencies = fakes();

    const result = await resultOf(await callTool('reader', 'list_accounts', dependencies));

    const chart = [
      {
        kind: 'account',
        account: {
          id: '01920000-0000-7000-8000-0000000000a1',
          accountType: 'asset',
          groupId: null,
          name: 'Cash',
          description: 'Notes and coins',
          activeFrom: '2026-01-01',
          activeUntil: null,
        },
      },
      {
        kind: 'group',
        group: {
          id: '01920000-0000-7000-8000-0000000000b1',
          accountType: 'liability',
          name: 'Cards',
          description: null,
        },
        accounts: [
          {
            id: '01920000-0000-7000-8000-0000000000a2',
            accountType: 'liability',
            groupId: '01920000-0000-7000-8000-0000000000b1',
            name: 'Credit card',
            description: null,
            activeFrom: '2026-01-01',
            activeUntil: '2026-12-31',
          },
        ],
      },
    ];
    expect(result['structuredContent']).toEqual({ chart });
    expect(result['isError']).toBeUndefined();
    expect(result['content']).toEqual([{ type: 'text', text: JSON.stringify({ chart }) }]);
    expect(dependencies.charted).toEqual([{ userId: USER_ID, scopes: ['read'] }]);
  });

  it.each([
    ['revenue', true],
    ['revenue', false],
    ['expense', true],
    ['expense', false],
  ] as const)('says of a listed %s Account that its fixed mark is %s, alone or in an Account group', async (accountType, fixed) => {
    const marked = { ...CASH.account, accountType, fixed };
    const inGroup = { ...CARDS, accounts: [{ ...marked, groupId: CARDS.group.id }] };
    const dependencies = fakes({ chart: ok([{ kind: 'account', account: marked }, inGroup]) });

    const result = await resultOf(await callTool('reader', 'list_accounts', dependencies));

    expect(result['structuredContent']).toMatchObject({
      chart: [{ account: { fixed } }, { accounts: [{ fixed }] }],
    });
  });

  it('says in the description of list_accounts that a revenue or expense Account says whether it is fixed', async () => {
    const result = await resultOf(await serving()(mcpCall('reader', 'tools/list')));

    const listed = (result['tools'] as { name: string; description: string }[]).find(
      (tool) => tool.name === 'list_accounts',
    );
    expect(listed?.description).toMatch(/revenue or expense Account.*fixed/);
  });

  it('searches the Access token\'s User\'s Entries by the Search criteria it was given', async () => {
    const dependencies = fakes({ found: ok([entryOn(20), entryOn(10)]) });
    const criteria = { from: '2026-09-01', to: '2026-09-30', account: FOOD_ID, title: 'Lunch', memo: 'Noodles' };

    const result = await resultOf(await callTool('reader', 'search_entries', dependencies, criteria));

    const found = { entries: [postedEntry(entryOn(20)), postedEntry(entryOn(10))], truncated: false };
    expect(result['structuredContent']).toEqual(found);
    expect(result['content']).toEqual([{ type: 'text', text: JSON.stringify(found) }]);
    expect(dependencies.asked).toEqual([{ auth: { userId: USER_ID, scopes: ['read'] }, query: criteria }]);
  });

  it('searches with no Search criteria when given none', async () => {
    const dependencies = fakes();

    const result = await resultOf(await callTool('reader', 'search_entries', dependencies));

    expect(result['structuredContent']).toEqual({ entries: [], truncated: false });
    expect(dependencies.asked.map(({ query }) => query)).toEqual([{}]);
  });

  it('answers every Entry found, untruncated, when exactly as many as the cap match', async () => {
    const result = await resultOf(
      await callTool('reader', 'search_entries', fakes({ found: ok(entriesNewestFirst(SEARCH_LIMIT)) })),
    );

    expect(result['structuredContent']).toEqual({
      entries: entriesNewestFirst(SEARCH_LIMIT).map(postedEntry),
      truncated: false,
    });
  });

  it('answers the most recent Entries up to the cap and says it truncated when more match', async () => {
    const found = entriesNewestFirst(SEARCH_LIMIT + 1);

    const result = await resultOf(await callTool('reader', 'search_entries', fakes({ found: ok(found) })));

    expect(result['structuredContent']).toEqual({
      entries: found.slice(0, SEARCH_LIMIT).map(postedEntry),
      truncated: true,
    });
  });

  it('answers the most recent Entries up to the limit it was given and says it truncated when more match', async () => {
    const found = entriesNewestFirst(8);

    const result = await resultOf(
      await callTool('reader', 'search_entries', fakes({ found: ok(found) }), { limit: 5 }),
    );

    expect(result['structuredContent']).toEqual({
      entries: found.slice(0, 5).map(postedEntry),
      truncated: true,
    });
  });

  it('answers every Entry, untruncated, when exactly as many as the limit match', async () => {
    const found = entriesNewestFirst(5);

    const result = await resultOf(
      await callTool('reader', 'search_entries', fakes({ found: ok(found) }), { limit: 5 }),
    );

    expect(result['structuredContent']).toEqual({ entries: found.map(postedEntry), truncated: false });
  });

  it('answers the one most recent Entry for a limit of 1', async () => {
    const found = entriesNewestFirst(3);

    const result = await resultOf(
      await callTool('reader', 'search_entries', fakes({ found: ok(found) }), { limit: 1 }),
    );

    expect(result['structuredContent']).toEqual({ entries: found.slice(0, 1).map(postedEntry), truncated: true });
  });

  it('advertises limit as an optional integer from 1 to 100 and says what it bounds and its default', async () => {
    const result = await resultOf(await serving()(mcpCall('reader', 'tools/list')));

    const listed = (
      result['tools'] as {
        name: string
        inputSchema: { required?: string[]; properties: Record<string, Record<string, unknown>> }
      }[]
    ).find((tool) => tool.name === 'search_entries');
    expect(listed?.inputSchema.properties['limit']).toMatchObject({
      type: 'integer',
      minimum: 1,
      maximum: SEARCH_LIMIT,
      description: expect.stringMatching(/most Entries.*1 to 100.*Defaults to 100/) as unknown,
    });
    expect(listed?.inputSchema.required ?? []).not.toContain('limit');
  });

  it('takes an empty Search criterion as one not given, as Entry search on the web does', async () => {
    const dependencies = fakes();

    await resultOf(
      await callTool('reader', 'search_entries', dependencies, { from: '', to: '2026-09-30', account: '', title: '', memo: '' }),
    );

    expect(dependencies.asked.map(({ query }) => query)).toEqual([{ to: '2026-09-30' }]);
  });

  it('reads the Access token\'s User\'s Assets and liabilities on the day it was given, its groups carrying no collapsed flag', async () => {
    const dependencies = fakes();

    const result = await resultOf(
      await callTool('reader', 'get_assets_and_liabilities', dependencies, { date: '2026-09-16' }),
    );

    expect(result['structuredContent']).toEqual({
      assets: toolSectionOf(87500),
      liabilities: { total: 0, rows: [] },
      netWorth: 87500,
    });
    expect(dependencies.asked).toEqual([{ auth: { userId: USER_ID, scopes: ['read'] }, query: '2026-09-16' }]);
  });

  it('reads the Access token\'s User\'s Income statement for the inclusive range it was given, its Accounts carrying no fixed flag and its groups no collapsed flag', async () => {
    const dependencies = fakes();
    const range = { from: '2026-09-01', to: '2026-09-30' };

    const result = await resultOf(await callTool('reader', 'get_income_statement', dependencies, range));

    expect(result['structuredContent']).toStrictEqual({
      revenue: { ...toolSectionOf(0), fixed: 0, variable: 0 },
      expense: {
        total: 12500,
        fixed: 10000,
        variable: 2500,
        rows: [{ kind: 'account', account: FOOD_ID, name: 'Food', total: 12500 }],
      },
      netIncome: -12500,
    });
    expect(dependencies.asked).toEqual([{ auth: { userId: USER_ID, scopes: ['read'] }, query: range }]);
  });

  it('reads the Access token\'s User\'s Budgets and actuals for the month it was given, its Accounts carrying no fixed flag and its groups no collapsed flag', async () => {
    const dependencies = fakes();

    const result = await resultOf(await callTool('reader', 'get_budget', dependencies, { month: '2026-09' }));

    expect(result['structuredContent']).toStrictEqual({
      revenue: {
        budget: 0,
        actual: 0,
        fixed: { budget: 0, actual: 0 },
        variable: { budget: 0, actual: 0 },
        rows: [],
      },
      expense: {
        budget: 30000,
        actual: 12500,
        fixed: { budget: 20000, actual: 10000 },
        variable: { budget: 10000, actual: 2500 },
        rows: [
          {
            kind: 'group',
            group: LIVING_ID,
            name: 'Living',
            budget: 20000,
            actual: 10000,
            accounts: [{ kind: 'account', account: FOOD_ID, name: 'Food', budget: 20000, actual: 10000 }],
          },
          { kind: 'account', account: CASH_ID, name: 'Rent', budget: 10000, actual: 2500 },
        ],
      },
      netIncome: { budget: -30000, actual: -12500 },
    });
    expect(dependencies.asked).toEqual([{ auth: { userId: USER_ID, scopes: ['read'] }, query: { from: '2026-09', to: '2026-09' } }]);
  });

  it('posts the Entry it was given for the Access token\'s User and answers it as search_entries answers one', async () => {
    const dependencies = fakes();

    const result = await resultOf(await callTool('writer', 'create_entry', dependencies, COFFEE));

    const posted = postedEntry(entryOn(1));
    expect(result['isError']).toBeUndefined();
    expect(result['structuredContent']).toEqual(posted);
    expect(result['content']).toEqual([{ type: 'text', text: JSON.stringify(posted) }]);
    expect(dependencies.drafts).toStrictEqual([
      { auth: { userId: USER_ID, scopes: ['write'] }, draft: COFFEE, options: { requestKey: undefined } },
    ]);
  });

  it('posts an Entry with an empty Title and memo when given neither', async () => {
    const dependencies = fakes();
    const { entryDate, lines } = COFFEE;

    await resultOf(await callTool('writer', 'create_entry', dependencies, { entryDate, lines }));

    expect(dependencies.drafts.map(({ draft }) => draft)).toEqual([{ entryDate, title: '', memo: '', lines }]);
  });

  it('posts with the Request key it was given, on behalf of the Access token\'s Connection', async () => {
    const dependencies = fakes();

    await resultOf(
      await callTool('connected', 'create_entry', dependencies, { ...COFFEE, requestKey: 'coffee-1' }),
    );

    expect(dependencies.drafts).toEqual([
      {
        auth: { userId: USER_ID, scopes: ['write'], connectionId: CONNECTION_ID },
        draft: COFFEE,
        options: { requestKey: 'coffee-1' },
      },
    ]);
  });

  it('answers a post refused for its Request key as a tool result carrying CONFLICT', async () => {
    const refused = fakes({ posting: err(domainError('CONFLICT', 'The Request key is used already.')) });

    const result = await resultOf(
      await callTool('writer', 'create_entry', refused, { ...COFFEE, requestKey: 'coffee-1' }),
    );

    expect(result['isError']).toBe(true);
    expect(result['content']).toEqual([{ type: 'text', text: 'CONFLICT: The Request key is used already.' }]);
  });

  it('posts two Entries for two identical posts', async () => {
    const dependencies = fakes();

    const first = await resultOf(await callTool('writer', 'create_entry', dependencies, COFFEE));
    const second = await resultOf(await callTool('writer', 'create_entry', dependencies, COFFEE));

    expect(dependencies.drafts).toHaveLength(2);
    expect((first['structuredContent'] as { id: string }).id).not.toBe(
      (second['structuredContent'] as { id: string }).id,
    );
  });

  it.each(['UNBALANCED', 'INVALID_INPUT', 'TITLE_TOO_LONG', 'MEMO_TOO_LONG'] as const)(
    'answers a post the Entry rules refuse with %s as a tool result carrying that code',
    async (code) => {
      const refused = fakes({ posting: err(domainError(code, 'The Entry is refused.')) });

      const result = await resultOf(await callTool('writer', 'create_entry', refused, COFFEE));

      expect(result['isError']).toBe(true);
      expect(result['structuredContent']).toBeUndefined();
      expect(result['content']).toEqual([{ type: 'text', text: `${code}: The Entry is refused.` }]);
    },
  );

  it.each([
    ['no lines', { entryDate: '2026-09-15' }],
    ['no day', { lines: COFFEE.lines }],
    ['a day that is not a calendar day', { ...COFFEE, entryDate: '15 September' }],
    ['a day in the year 0000', { ...COFFEE, entryDate: '0000-06-15' }],
    ['an amount that is not a whole number', { ...COFFEE, lines: [{ ...COFFEE.lines[0], amount: 45.5 }, COFFEE.lines[1]] }],
    ['a side that is neither debit nor credit', { ...COFFEE, lines: [{ ...COFFEE.lines[0], side: 'left' }, COFFEE.lines[1]] }],
    ['a Title that is not text', { ...COFFEE, title: 7 }],
    ['an empty Request key', { ...COFFEE, requestKey: '' }],
  ])('refuses a post with %s as INVALID_INPUT naming create_entry, posting nothing', async (_, args) => {
    const dependencies = fakes();

    const result = await resultOf(await callTool('writer', 'create_entry', dependencies, args));

    expect(result['isError']).toBe(true);
    expect(result['content']).toEqual([
      { type: 'text', text: expect.stringMatching(/^INVALID_INPUT: .*create_entry/s) as unknown },
    ]);
    expect(dependencies.drafts).toEqual([]);
  });

  it('describes correct_entry as a destructive, safely repeatable tool, the arguments it takes and its answer', async () => {
    const result = await resultOf(await serving()(mcpCall('writer', 'tools/list')));

    const listed = (
      result['tools'] as {
        name: string;
        description: string;
        inputSchema: { properties?: object; required?: string[] };
        annotations: Record<string, unknown>;
      }[]
    ).find((tool) => tool.name === 'correct_entry');
    expect(JSON.stringify(listed)).toMatch(/uuid v7 Entry id/);
    expect(JSON.stringify(listed)).toMatch(/minor units, greater than zero/i);
    expect(listed?.description).toMatch(/create_entry/);
    expect(listed?.description).toMatch(/replaced by a Correction/);
    expect(listed?.description).toMatch(/destroys the Entry it names/);
    expect(listed?.description).toMatch(/omitted title or memo.*empty/);
    expect(listed?.description).toMatch(/Refuses an unknown id/);
    expect(listed?.description).toMatch(/CONFLICT and changes nothing/);
    expect(listed?.description).toMatch(/replacement with search_entries/);
    expect(listed?.annotations).toEqual({
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: true,
      openWorldHint: false,
    });
    expect(Object.keys(listed?.inputSchema.properties ?? {})).toEqual([
      'entryDate',
      'title',
      'memo',
      'lines',
      'id',
    ]);
    expect(listed?.inputSchema.required).toEqual(['entryDate', 'lines', 'id']);
  });

  it("corrects the Entry for the Access token's User with the replacement it was given and answers the replacement", async () => {
    const dependencies = fakes();

    const result = await resultOf(
      await callTool('writer', 'correct_entry', dependencies, { id: entryOn(1).id, ...COFFEE }),
    );

    expect(result['isError']).toBeUndefined();
    expect(result['structuredContent']).toEqual(postedEntry(entryOn(21)));
    expect(result['content']).toEqual([{ type: 'text', text: JSON.stringify(postedEntry(entryOn(21))) }]);
    expect(dependencies.corrected).toEqual([
      { auth: { userId: USER_ID, scopes: ['write'] }, id: entryOn(1).id, draft: COFFEE },
    ]);
  });

  it('takes an absent Title and memo of a correction as empty', async () => {
    const dependencies = fakes();

    await callTool('writer', 'correct_entry', dependencies, {
      id: entryOn(1).id,
      entryDate: COFFEE.entryDate,
      lines: COFFEE.lines,
    });

    expect(dependencies.corrected.map(({ draft }) => draft)).toEqual([
      { entryDate: COFFEE.entryDate, title: '', memo: '', lines: COFFEE.lines },
    ]);
  });

  it.each(['NOT_FOUND', 'CONFLICT', 'INVALID_INPUT'] as const)(
    'answers a correction refused with %s as a tool result carrying that code',
    async (code) => {
      const refused = fakes({ correction: err(domainError(code, 'The Entry is refused.')) });

      const result = await resultOf(
        await callTool('writer', 'correct_entry', refused, { id: entryOn(1).id, ...COFFEE }),
      );

      expect(result['isError']).toBe(true);
      expect(result['structuredContent']).toBeUndefined();
      expect(result['content']).toEqual([{ type: 'text', text: `${code}: The Entry is refused.` }]);
    },
  );

  it.each([
    ['no id', COFFEE],
    ['an id that is not a uuid', { ...COFFEE, id: 'coffee' }],
    ['no lines', { id: entryOn(1).id, entryDate: COFFEE.entryDate }],
  ])('refuses a correction with %s as INVALID_INPUT naming correct_entry, correcting nothing', async (_, args) => {
    const dependencies = fakes();

    const result = await resultOf(await callTool('writer', 'correct_entry', dependencies, args));

    expect(result['isError']).toBe(true);
    expect(result['content']).toEqual([
      { type: 'text', text: expect.stringMatching(/^INVALID_INPUT: .*correct_entry/s) as unknown },
    ]);
    expect(dependencies.corrected).toEqual([]);
  });

  it('answers 403 insufficient_scope to correct_entry called with read alone, correcting nothing', async () => {
    const dependencies = fakes();

    const response = await callTool('reader', 'correct_entry', dependencies, { id: entryOn(1).id, ...COFFEE });

    expect(response.status).toBe(403);
    expect(response.headers.get('www-authenticate')).toContain('scope="write"');
    expect(dependencies.corrected).toEqual([]);
  });

  it('describes delete_entry as a destructive, safely repeatable tool, the argument it takes and its empty answer', async () => {
    const result = await resultOf(await serving()(mcpCall('writer', 'tools/list')));

    const listed = (
      result['tools'] as {
        name: string;
        description: string;
        inputSchema: { properties?: object; required?: string[] };
        annotations: Record<string, unknown>;
      }[]
    ).find((tool) => tool.name === 'delete_entry');
    expect(JSON.stringify(listed)).toMatch(/uuid v7 Entry id/);
    expect(listed?.description).toMatch(/empty object/);
    expect(listed?.description).toMatch(/destroys the Entry/);
    expect(listed?.description).toMatch(/Reversal/);
    expect(listed?.description).toMatch(/Refuses an unknown id/);
    expect(listed?.description).toMatch(/CONFLICT and changes nothing/);
    expect(listed?.annotations).toEqual({
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: true,
      openWorldHint: false,
    });
    expect(Object.keys(listed?.inputSchema.properties ?? {})).toEqual(['id']);
    expect(listed?.inputSchema.required).toEqual(['id']);
  });

  it("deletes the Entry it was given for the Access token's User and answers an empty object", async () => {
    const dependencies = fakes();

    const result = await resultOf(await callTool('writer', 'delete_entry', dependencies, { id: entryOn(1).id }));

    expect(result['isError']).toBeUndefined();
    expect(result['structuredContent']).toEqual({});
    expect(result['content']).toEqual([{ type: 'text', text: '{}' }]);
    expect(dependencies.deleted).toEqual([
      { auth: { userId: USER_ID, scopes: ['write'] }, id: entryOn(1).id },
    ]);
  });

  it.each(['NOT_FOUND', 'CONFLICT', 'INVALID_INPUT'] as const)(
    'answers a deletion refused with %s as a tool result carrying that code',
    async (code) => {
      const refused = fakes({ deletion: err(domainError(code, 'The Entry is refused.')) });

      const result = await resultOf(await callTool('writer', 'delete_entry', refused, { id: entryOn(1).id }));

      expect(result['isError']).toBe(true);
      expect(result['structuredContent']).toBeUndefined();
      expect(result['content']).toEqual([{ type: 'text', text: `${code}: The Entry is refused.` }]);
    },
  );

  it.each([
    ['no id', {}],
    ['an id that is not a uuid', { id: 'coffee' }],
    ['an id that is not text', { id: 7 }],
  ])('refuses a deletion with %s as INVALID_INPUT naming delete_entry, deleting nothing', async (_, args) => {
    const dependencies = fakes();

    const result = await resultOf(await callTool('writer', 'delete_entry', dependencies, args));

    expect(result['isError']).toBe(true);
    expect(result['content']).toEqual([
      { type: 'text', text: expect.stringMatching(/^INVALID_INPUT: .*delete_entry/s) as unknown },
    ]);
    expect(dependencies.deleted).toEqual([]);
  });

  it('answers 403 insufficient_scope to delete_entry called with read alone, deleting nothing', async () => {
    const dependencies = fakes();

    const response = await callTool('reader', 'delete_entry', dependencies, { id: entryOn(1).id });

    expect(response.status).toBe(403);
    expect(response.headers.get('www-authenticate')).toContain('scope="write"');
    expect(dependencies.deleted).toEqual([]);
  });

  it('answers 403 insufficient_scope to create_entry called with read alone, posting nothing', async () => {
    const dependencies = fakes();

    const response = await callTool('reader', 'create_entry', dependencies, COFFEE);

    expect(response.status).toBe(403);
    expect(response.headers.get('www-authenticate')).toContain('scope="write"');
    expect(await response.json()).toMatchObject({ error_description: 'This tool needs the write scope.' });
    expect(dependencies.drafts).toEqual([]);
  });

  it.each(READ_CALLS)('answers a Domain error from %s as a tool result carrying its code and message', async (name, args) => {
    const refused = fakes({
      chart: err(UNAVAILABLE),
      found: err(UNAVAILABLE),
      assetsAndLiabilities: err(UNAVAILABLE),
      statement: err(UNAVAILABLE),
      budgetReport: err(UNAVAILABLE),
    });

    const result = await resultOf(await callTool('reader', name, refused, args));

    expect(result['isError']).toBe(true);
    expect(result['structuredContent']).toBeUndefined();
    expect(result['content']).toEqual([
      { type: 'text', text: 'DEPENDENCY_UNAVAILABLE: The database is down.' },
    ]);
  });

  it.each([
    ['search_entries', { from: 'last week' }],
    ['search_entries', { account: 7 }],
    ['search_entries', { limit: 0 }],
    ['search_entries', { limit: -1 }],
    ['search_entries', { limit: 2.5 }],
    ['search_entries', { limit: 101 }],
    ['search_entries', { limit: '5' }],
    ['get_assets_and_liabilities', {}],
    ['get_assets_and_liabilities', { date: '16 September' }],
    ['get_assets_and_liabilities', { date: '0000-09-16' }],
    ['search_entries', { to: '0000-01-01' }],
    ['get_income_statement', { from: '2026-09-01' }],
    ['get_budget', {}],
    ['get_budget', { month: '2026-13' }],
    ['get_budget', { month: '2026-6' }],
    ['get_budget', { month: 'June' }],
  ])('refuses %s arguments %j that are malformed as INVALID_INPUT, reading nothing', async (name, args) => {
    const dependencies = fakes();

    const result = await resultOf(await callTool('reader', name, dependencies, args));

    expect(result['isError']).toBe(true);
    expect(result['content']).toEqual([
      { type: 'text', text: expect.stringMatching(/^INVALID_INPUT: \S/) as unknown },
    ]);
    expect(dependencies.asked).toEqual([]);
  });

  it.each([
    ['get_assets_and_liabilities', { date: '16 September' }, /get_assets_and_liabilities.*date/s],
    ['get_income_statement', { from: '2026-09-01' }, /get_income_statement.*to/s],
    ['search_entries', { limit: 0 }, /search_entries.*limit/s],
    ['get_budget', { month: 'June' }, /get_budget.*month/s],
  ])('names the tool and the malformed argument when refusing %s', async (name, args, message) => {
    const result = await resultOf(await callTool('reader', name, fakes(), args));

    expect((result['content'] as { text: string }[])[0]?.text).toMatch(message);
  });

  it.each(READ_CALLS)('answers 403 insufficient_scope to %s called with write alone, reading nothing', async (name, args) => {
    const dependencies = fakes();

    const response = await callTool('writer', name, dependencies, args);

    expect(response.status).toBe(403);
    expect(response.headers.get('www-authenticate')).toContain('scope="read"');
    expect([...dependencies.charted, ...dependencies.asked]).toEqual([]);
  });

  it('answers 403 insufficient_scope to a tool outside the Access token\'s scopes, running nothing', async () => {
    const dependencies = fakes();

    const response = await callTool('writer', 'list_accounts', dependencies);

    expect(response.status).toBe(403);
    const challenge = response.headers.get('www-authenticate') ?? '';
    expect(challenge).toContain('error="insufficient_scope"');
    expect(challenge).toContain('scope="read"');
    expect(challenge).toContain(`resource_metadata="${ORIGIN}${PROTECTED_RESOURCE_PATH}"`);
    expect(await response.json()).toEqual({
      error: 'insufficient_scope',
      error_description: 'This tool needs the read scope.',
    });
    expect(dependencies.charted).toEqual([]);
  });

  it('answers 403 insufficient_scope to a batch that calls a tool outside the scopes', async () => {
    const call = (await mcpCall('writer', 'tools/call', { name: 'list_accounts', arguments: {} }).json()) as unknown;
    const request = new Request(`${ORIGIN}${MCP_PATH}`, {
      method: 'POST',
      headers: {
        authorization: 'Bearer writer',
        accept: 'application/json, text/event-stream',
        'content-type': 'application/json',
      },
      body: JSON.stringify([call]),
    });

    expect((await serving()(request)).status).toBe(403);
  });

  it('leaves a tool it does not know to the MCP server, which refuses it as a protocol error', async () => {
    const response = await callTool('reader', 'drop_tables');

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ error: { message: expect.stringContaining('drop_tables') as unknown } });
  });

  it('leaves a tool it does not know to the MCP server whatever the scopes', async () => {
    expect((await callTool('writer', 'drop_tables')).status).toBe(200);
  });

  it('leaves a body that is not JSON to the MCP server', async () => {
    const request = new Request(`${ORIGIN}${MCP_PATH}`, {
      method: 'POST',
      headers: {
        authorization: 'Bearer writer',
        accept: 'application/json, text/event-stream',
        'content-type': 'application/json',
      },
      body: '{not json',
    });

    const response = await serving()(request);

    expect(response.status).toBe(400);
    expect(response.headers.get('www-authenticate')).toBeNull();
  });
});

const PROMPTLY_MS = 1_000;

async function bodyWithin(response: Response, ms: number): Promise<{ readonly closed: boolean; readonly text: string }> {
  const reader = response.body?.getReader();
  if (reader === undefined) {
    return { closed: true, text: '' };
  }
  const decoder = new TextDecoder();
  const drained = (async () => {
    let text = '';
    for (;;) {
      const chunk = await reader.read().catch(() => ({ done: true, value: undefined }));
      if (chunk.done) {
        return text;
      }
      text += decoder.decode(chunk.value, { stream: true });
    }
  })();
  const elapsed = vi.advanceTimersByTimeAsync(ms).then(() => false);
  const closed = await Promise.race([drained.then(() => true), elapsed]);
  await elapsed;
  if (!closed) {
    await reader.cancel();
  }
  return { closed, text: await drained };
}

const messagesIn = (stream: string): unknown[] =>
  stream
    .split('\n')
    .filter((line) => line.startsWith('data: '))
    .map((line) => JSON.parse(line.slice('data: '.length)) as unknown);

async function settlesWithin<T>(pending: Promise<T>, ms: number): Promise<T> {
  const elapsed = vi.advanceTimersByTimeAsync(ms).then(() => undefined);
  const settled = await Promise.race([pending, elapsed]);
  await elapsed;
  if (settled === undefined) {
    throw new Error(`Still pending after ${String(ms)} ms.`);
  }
  return settled;
}

const listen = (token: string, signal?: AbortSignal) =>
  mcpCall(token, 'subscriptions/listen', { notifications: { toolsListChanged: true } }, signal);

const chartNeverSettles = (): McpDependencies => ({ ...fakes(), getChart: () => new Promise(() => undefined) });

const SILENT: Logger = { error: () => undefined, warn: () => undefined, info: () => undefined };

const PLAN = {
  month: '2026-06',
  amounts: [
    { account: FOOD_ID, amount: 700 },
    { account: CASH_ID, amount: 0 },
  ],
} as const;

describe('serveMcp set_budgets', () => {
  async function listed() {
    const result = await resultOf(await serving()(mcpCall('writer', 'tools/list')));
    return (
      result['tools'] as {
        name: string;
        description: string;
        inputSchema: { properties: Record<string, Record<string, unknown>>; required?: string[] };
        annotations: Record<string, unknown>;
      }[]
    ).find((tool) => tool.name === 'set_budgets');
  }

  it('is described as a destructive, safely repeatable tool taking a month and at least one amount', async () => {
    const tool = await listed();

    expect(tool?.annotations).toEqual({
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: true,
      openWorldHint: false,
    });
    expect(Object.keys(tool?.inputSchema.properties ?? {})).toEqual(['month', 'amounts']);
    expect(tool?.inputSchema.required).toEqual(['month', 'amounts']);
    expect(tool?.inputSchema.properties['amounts']).toMatchObject({ type: 'array', minItems: 1 });
  });

  it.each([
    /one calendar month a call/,
    /revenue or expense Account whose Active period reaches the month/,
    /Minor units/,
    /whole number of 0 or more/,
    /not named keeps its Budget/,
    /0 clears/,
    /One invalid item refuses the whole call/,
    /empty object/,
    /Account id from list_accounts/,
    /YYYY-MM\b/,
  ])('says %s once across its description and schema', async (rule) => {
    const text = JSON.stringify(await listed());

    expect(text.match(new RegExp(rule, 'g'))).toHaveLength(1);
  });

  it("sets the Budgets it was given for the Access token's User and answers an empty object", async () => {
    const dependencies = fakes();

    const result = await resultOf(await callTool('writer', 'set_budgets', dependencies, PLAN));

    expect(result['isError']).toBeUndefined();
    expect(result['structuredContent']).toEqual({});
    expect(result['content']).toEqual([{ type: 'text', text: '{}' }]);
    expect(dependencies.budgeted).toEqual([{ auth: { userId: USER_ID, scopes: ['write'] }, input: PLAN }]);
  });

  it.each(['INVALID_INPUT', 'INVALID_AMOUNT', 'DEPENDENCY_UNAVAILABLE'] as const)(
    'answers a change the use case refuses with %s as a tool result carrying that code',
    async (code) => {
      const refused = fakes({ budgeting: err(domainError(code, 'The change is refused.')) });

      const result = await resultOf(await callTool('writer', 'set_budgets', refused, PLAN));

      expect(result['isError']).toBe(true);
      expect(result['content']).toEqual([{ type: 'text', text: `${code}: The change is refused.` }]);
    },
  );

  it.each([
    ['no month', { amounts: PLAN.amounts }],
    ['a month past December', { ...PLAN, month: '2026-13' }],
    ['no amounts', { month: PLAN.month }],
    ['empty amounts', { ...PLAN, amounts: [] }],
    ['an Account id that is none', { ...PLAN, amounts: [{ account: 'food', amount: 1 }] }],
    ['an amount that is not a whole number', { ...PLAN, amounts: [{ account: FOOD_ID, amount: 1.5 }] }],
  ])('refuses a change with %s as INVALID_INPUT naming set_budgets, changing nothing', async (_, args) => {
    const dependencies = fakes();

    const result = await resultOf(await callTool('writer', 'set_budgets', dependencies, args));

    expect(result['isError']).toBe(true);
    expect(result['content']).toEqual([
      { type: 'text', text: expect.stringMatching(/^INVALID_INPUT: .*set_budgets/s) as unknown },
    ]);
    expect(dependencies.budgeted).toEqual([]);
  });

  it('answers 403 insufficient_scope to a call with read alone, changing nothing', async () => {
    const dependencies = fakes();

    const response = await callTool('reader', 'set_budgets', dependencies, PLAN);

    expect(response.status).toBe(403);
    expect(response.headers.get('www-authenticate')).toContain('insufficient_scope');
    expect(dependencies.budgeted).toEqual([]);
  });
});

describe('serveMcp, an Access token lookup that throws', () => {
  it('writes one line and answers as it did before', async () => {
    const dependencies = fakes();
    const failing: McpDependencies = {
      ...dependencies,
      resolveAccessToken: () => Promise.reject(new Error('lookup broke')),
    };

    const response = await serving(failing)(mcpCall('reader', 'tools/list'));

    expect(response.status).toBe(500);
    expect(dependencies.logged.map((line) => line['event'])).toEqual(['mcp.access_token_failed']);
  });

  it('writes one warn line naming no token for a token that is not live, and still answers 401', async () => {
    const dependencies = fakes({ resolved: ok(undefined) });

    const response = await serving(dependencies)(mcpCall('nobody-secret', 'tools/list'));

    expect(response.status).toBe(401);
    expect(dependencies.warned).toStrictEqual([{ event: 'mcp.access_token_not_live' }]);
    expect(dependencies.warnings).toEqual(['A presented Access token is not live.']);
    expect(dependencies.logged).toEqual([]);
  });

  it('writes nothing for a request that presents no token', async () => {
    const dependencies = fakes();

    const response = await serving(dependencies)(
      new Request('https://books.example/mcp', { method: 'POST' }),
    );

    expect(response.status).toBe(401);
    expect(dependencies.warned).toEqual([]);
    expect(dependencies.logged).toEqual([]);
  });
});

describe('serveMcp, a tool that throws', () => {
  it('writes one error line naming the tool, and answers a tool error', async () => {
    const dependencies = fakes();
    const failing: McpDependencies = {
      ...dependencies,
      searchEntries: () => Promise.reject(new Error('The search broke.')),
    };

    const response = await callTool('reader', 'search_entries', failing, { memo: 'Secret memo' });

    expect((await resultOf(response))['isError']).toBe(true);
    expect(dependencies.logged).toStrictEqual([
      {
        event: 'mcp.tool_failed',
        procedure: 'search_entries',
        error: { name: 'Error', message: 'The search broke.' },
      },
    ]);
  });

  it('writes nothing for a tool that answers a refusal', async () => {
    const dependencies = fakes({ chart: err(domainError('INVALID_INPUT', 'No.')) });

    await callTool('reader', 'list_accounts', dependencies);

    expect(dependencies.logged).toEqual([]);
  });
});

describe('serveMcp request lifetime', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('advertises that its tool list never changes', async () => {
    const result = await resultOf(await serving()(mcpCall('reader', 'server/discover')));

    expect(result['capabilities']).toMatchObject({ tools: { listChanged: false } });
  });

  it('acknowledges a listen for tool list changes with nothing honoured, completes it and closes it promptly', async () => {
    const response = await serving()(listen('reader'));

    const { closed, text } = await bodyWithin(response, PROMPTLY_MS);

    expect(closed).toBe(true);
    expect(messagesIn(text)).toEqual([
      expect.objectContaining({
        method: 'notifications/subscriptions/acknowledged',
        params: expect.objectContaining({ notifications: {} }) as unknown,
      }),
      expect.objectContaining({ id: 1, result: expect.objectContaining({ resultType: 'complete' }) as unknown }),
    ]);
  });

  it('closes every listen of a client that keeps listening again promptly', async () => {
    const serve = serving();
    const outcomes = [];
    for (let attempt = 0; attempt < 5; attempt += 1) {
      outcomes.push((await bodyWithin(await serve(listen('both')), PROMPTLY_MS)).closed);
    }

    expect(outcomes).toEqual([true, true, true, true, true]);
  });

  it('closes a listen whose client disconnects before reading it', async () => {
    const disconnect = new AbortController();
    const response = await serving()(listen('reader', disconnect.signal));
    disconnect.abort();

    expect((await bodyWithin(response, PROMPTLY_MS)).closed).toBe(true);
  });

  it('answers an idle authenticated GET at once with 405 and an empty stream, opening nothing', async () => {
    const request = new Request(`${ORIGIN}${MCP_PATH}`, {
      headers: {
        authorization: 'Bearer reader',
        accept: 'text/event-stream',
        'mcp-protocol-version': PROTOCOL_VERSION,
      },
    });

    const response = await serving()(request);

    expect(response.status).toBe(405);
    expect(response.headers.get('content-type')).not.toContain('text/event-stream');
    expect((await bodyWithin(response, PROMPTLY_MS)).closed).toBe(true);
  });

  it('finishes a cancelled tool call at its cancellation, though the work it waits on never settles', async () => {
    const cancel = new AbortController();
    const pending = callTool('reader', 'list_accounts', chartNeverSettles(), {}, cancel.signal);
    cancel.abort();

    const response = await settlesWithin(pending, PROMPTLY_MS);

    expect((await bodyWithin(response, PROMPTLY_MS)).closed).toBe(true);
  });

  it('answers an ordinary authenticated tool call and closes it promptly', async () => {
    const response = await callTool('reader', 'list_accounts');

    const { closed, text } = await bodyWithin(response, PROMPTLY_MS);

    expect(response.status).toBe(200);
    expect(closed).toBe(true);
    expect(text).toContain('Cash');
  });
});

describe('accessTokenVerifier', () => {
  it('answers a live Access token with its client, scopes, expiry in seconds and User', async () => {
    const expiresAt = new Date('2026-11-07T01:00:00.900Z');
    const verifier = accessTokenVerifier(() =>
      Promise.resolve(ok({ ...grantFor(['read', 'write']), expiresAt })),
      SILENT,
    );

    expect(await verifier.verifyAccessToken('the-token')).toEqual({
      token: 'the-token',
      clientId: CLIENT_ID,
      scopes: ['read', 'write'],
      expiresAt: Math.floor(expiresAt.getTime() / 1000),
      extra: { userId: USER_ID },
    });
  });

  it('answers the Connection the Access token was issued to', async () => {
    const verifier = accessTokenVerifier(() => Promise.resolve(ok(GRANTS['connected'])), SILENT);

    expect(await verifier.verifyAccessToken('the-token')).toMatchObject({
      extra: { userId: USER_ID, connectionId: CONNECTION_ID },
    });
  });

  it('answers no scope for an Auth context that carries none', async () => {
    const verifier = accessTokenVerifier(() =>
      Promise.resolve(ok({ ...grantFor([]), auth: { userId: USER_ID } })),
      SILENT,
    );

    expect(await verifier.verifyAccessToken('the-token')).toMatchObject({ scopes: [] });
  });

  it('refuses a token that is not live as an invalid token', async () => {
    const verifier = accessTokenVerifier(() => Promise.resolve(ok(undefined)), SILENT);

    await expect(verifier.verifyAccessToken('the-token')).rejects.toMatchObject({
      code: 'invalid_token',
      message: 'This Access token is not live.',
    });
  });

  it('reports a failure to look the token up as a server error', async () => {
    const verifier = accessTokenVerifier(() => Promise.resolve(err(UNAVAILABLE)), SILENT);

    await expect(verifier.verifyAccessToken('the-token')).rejects.toMatchObject({
      code: 'server_error',
      message: 'The database is down.',
    });
  });

  it('writes one line for an exception the lookup throws, and throws it on unchanged', async () => {
    const dependencies = fakes();
    const boom = new Error('lookup broke');
    const verifier = accessTokenVerifier(() => Promise.reject(boom), dependencies.logger);

    await expect(verifier.verifyAccessToken('the-token')).rejects.toBe(boom);

    expect(dependencies.logged).toStrictEqual([
      {
        event: 'mcp.access_token_failed',
        error: { name: 'Error', message: 'lookup broke' },
      },
    ]);
  });

  it('writes no error line for a token that is not live, or a lookup that answered a failure', async () => {
    const dependencies = fakes();

    await expect(
      accessTokenVerifier(() => Promise.resolve(ok(undefined)), dependencies.logger).verifyAccessToken('t'),
    ).rejects.toBeDefined();
    await expect(
      accessTokenVerifier(() => Promise.resolve(err(UNAVAILABLE)), dependencies.logger).verifyAccessToken('t'),
    ).rejects.toBeDefined();

    expect(dependencies.logged).toEqual([]);
    expect(dependencies.warned).toStrictEqual([{ event: 'mcp.access_token_not_live' }]);
  });
});


describe('authContextOf', () => {
  it('is the User and the scopes the verified Access token carries', () => {
    expect(
      authContextOf({ token: 't', clientId: CLIENT_ID, scopes: ['write', 'read'], extra: { userId: USER_ID } }),
    ).toEqual({ userId: USER_ID, scopes: ['write', 'read'] });
  });

  it('is on behalf of the Connection the verified Access token was issued to', () => {
    expect(
      authContextOf({
        token: 't',
        clientId: CLIENT_ID,
        scopes: ['write'],
        extra: { userId: USER_ID, connectionId: CONNECTION_ID },
      }),
    ).toStrictEqual({ userId: USER_ID, connectionId: CONNECTION_ID, scopes: ['write'] });
  });

  it('is on behalf of no Connection when the token carries something that is not a Connection id', () => {
    expect(
      authContextOf({
        token: 't',
        clientId: CLIENT_ID,
        scopes: ['write'],
        extra: { userId: USER_ID, connectionId: 'phone' },
      }).connectionId,
    ).toBeUndefined();
  });

  it('keeps only the scopes it knows', () => {
    expect(
      authContextOf({ token: 't', clientId: CLIENT_ID, scopes: ['admin', 'read'], extra: { userId: USER_ID } }),
    ).toEqual({ userId: USER_ID, scopes: ['read'] });
  });

  it('reaches no User and no scope without a verified Access token', () => {
    expect(authContextOf(undefined)).toEqual({ userId: undefined, scopes: [] });
  });

  it('reaches no User when the token carries something that is not a User id', () => {
    expect(
      authContextOf({ token: 't', clientId: CLIENT_ID, scopes: ['read'], extra: { userId: 'someone' } }),
    ).toEqual({ userId: undefined, scopes: ['read'] });
  });
});
