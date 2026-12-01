import {
  expect,
  request,
  test,
  type APIRequestContext,
  type APIResponse,
  type Page,
} from '@playwright/test';
import { SESSION_COOKIE } from './session';

type ChartAccount = { readonly id: string; readonly name: string };

type ChartGroup = { readonly id: string; readonly name: string; readonly accountType: string };

type ChartNode =
  | { readonly kind: 'account'; readonly account: ChartAccount }
  | { readonly kind: 'group'; readonly group: ChartGroup; readonly accounts: readonly ChartAccount[] };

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

async function chartOf(api: APIRequestContext): Promise<readonly ChartNode[]> {
  const procedure = 'accounts.chart';
  return dataOfAcceptedCall<readonly ChartNode[]>(procedure, await api.get(`/api/trpc/${procedure}`));
}

export async function accountGroupIdsByName(
  api: APIRequestContext,
  accountType: string,
): Promise<ReadonlyMap<string, string>> {
  const ids = new Map<string, string>();
  for (const node of await chartOf(api)) {
    if (node.kind === 'group' && node.group.accountType === accountType) ids.set(node.group.name, node.group.id);
  }
  return ids;
}

export async function accountIdsByName(api: APIRequestContext): Promise<ReadonlyMap<string, string>> {
  const chart = await chartOf(api);
  const ids = new Map<string, string>();
  for (const node of chart) {
    const accounts = node.kind === 'account' ? [node.account] : node.accounts;
    for (const { id, name } of accounts) ids.set(name, id);
  }
  return ids;
}

export async function callProcedure(
  api: APIRequestContext,
  procedure: string,
  input: unknown,
): Promise<void> {
  await dataOfAcceptedCall<unknown>(procedure, await api.post(`/api/trpc/${procedure}`, { data: input }));
}
