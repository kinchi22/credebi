import {
  expect,
  request,
  test,
  type APIRequestContext,
  type APIResponse,
  type Page,
} from '@playwright/test';
import { SESSION_COOKIE } from './session';

export const ACCOUNT_TYPE_OF = {
  Assets: 'asset',
  Liabilities: 'liability',
  Equity: 'equity',
  Revenue: 'revenue',
  Expenses: 'expense',
} as const;

export type AccountType = keyof typeof ACCOUNT_TYPE_OF;

export type McpAccount = {
  readonly id: string;
  readonly accountType: string;
  readonly groupId: string | null;
  readonly name: string;
  readonly description: string | null;
  readonly activeFrom: string;
  readonly activeUntil: string | null;
  readonly fixed?: boolean;
};

export type McpGroup = {
  readonly id: string;
  readonly accountType: string;
  readonly name: string;
  readonly description: string | null;
};

export type McpChartNode =
  | { readonly kind: 'account'; readonly account: McpAccount }
  | { readonly kind: 'group'; readonly group: McpGroup; readonly accounts: readonly McpAccount[] };

export const accountsOf = (chart: readonly McpChartNode[]): readonly McpAccount[] =>
  chart.flatMap((node) => (node.kind === 'account' ? [node.account] : node.accounts));

type Envelope<Data> = {
  readonly result?: { readonly data: Data };
  readonly error?: { readonly message: string };
};

async function dataOfAcceptedCall<Data>(procedure: string, response: APIResponse): Promise<Data> {
  const body = (await response.json().catch(() => undefined)) as Envelope<Data> | undefined;
  const refusal = body?.error?.message ?? `${String(response.status())} ${response.statusText()}`;
  expect(response.ok(), `${procedure} was refused: ${refusal}`).toBe(true);
  return body?.result?.data as Data;
}

export async function withSession<Result>(
  page: Page,
  use: (api: APIRequestContext) => Promise<Result>,
): Promise<Result> {
  const { baseURL, extraHTTPHeaders } = test.info().project.use;
  const session = (await page.context().cookies()).find(({ name }) => name === SESSION_COOKIE);
  expect(session, 'seeding needs a signed-in User').toBeDefined();
  const api = await request.newContext({
    ...(baseURL === undefined ? {} : { baseURL }),
    extraHTTPHeaders: { ...extraHTTPHeaders, cookie: `${SESSION_COOKIE}=${session?.value ?? ''}` },
  });
  try {
    return await use(api);
  } finally {
    await api.dispose();
  }
}

async function chartOf(api: APIRequestContext): Promise<readonly McpChartNode[]> {
  const procedure = 'accounts.chart';
  return dataOfAcceptedCall<readonly McpChartNode[]>(procedure, await api.get(`/api/trpc/${procedure}`));
}

export async function accountGroupIdsByName(
  api: APIRequestContext,
  type: AccountType,
): Promise<ReadonlyMap<string, string>> {
  const ids = new Map<string, string>();
  for (const node of await chartOf(api)) {
    if (node.kind === 'group' && node.group.accountType === ACCOUNT_TYPE_OF[type]) {
      ids.set(node.group.name, node.group.id);
    }
  }
  return ids;
}

export const accountIdsOf = (chart: readonly McpChartNode[]): ReadonlyMap<string, string> =>
  new Map(accountsOf(chart).map(({ name, id }) => [name, id]));

export async function accountIdsByName(api: APIRequestContext): Promise<ReadonlyMap<string, string>> {
  return accountIdsOf(await chartOf(api));
}

export function idNamed(ids: ReadonlyMap<string, string>, name: string, noun: string): string {
  const id = ids.get(name);
  const article = /^[aeiou]/i.test(noun) ? 'an' : 'a';
  expect(id, `the chart of accounts has ${article} ${noun} named ${name}`).toBeDefined();
  return id ?? '';
}

export async function callProcedure(
  api: APIRequestContext,
  procedure: string,
  input: unknown,
): Promise<void> {
  await dataOfAcceptedCall<unknown>(procedure, await api.post(`/api/trpc/${procedure}`, { data: input }));
}
