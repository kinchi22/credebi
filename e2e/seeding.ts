import { expect, request, type APIRequestContext, type APIResponse, type Page } from '@playwright/test';
import { SESSION_COOKIE } from './session';

type ChartAccount = { readonly id: string; readonly name: string };

type ChartNode =
  | { readonly kind: 'account'; readonly account: ChartAccount }
  | { readonly kind: 'group'; readonly accounts: readonly ChartAccount[] };

type Envelope<Data> = {
  readonly result?: { readonly data: Data };
  readonly error?: { readonly message: string };
};

async function unwrapped<Data>(procedure: string, response: APIResponse): Promise<Data> {
  const body = (await response.json().catch(() => undefined)) as Envelope<Data> | undefined;
  const refusal = body?.error?.message ?? `${String(response.status())} ${response.statusText()}`;
  expect(response.ok(), `${procedure} refused the write: ${refusal}`).toBe(true);
  return body?.result?.data as Data;
}

export async function withSession<Result>(
  page: Page,
  use: (api: APIRequestContext) => Promise<Result>,
): Promise<Result> {
  const { origin } = new URL(page.url());
  const cookies = await page.context().cookies(origin);
  const bypassSecret = process.env['VERCEL_AUTOMATION_BYPASS_SECRET'] ?? '';
  const session = cookies.find(({ name }) => name === SESSION_COOKIE);
  expect(session, 'seeding needs a signed-in User').toBeDefined();
  const api = await request.newContext({
    baseURL: origin,
    extraHTTPHeaders: {
      cookie: `${SESSION_COOKIE}=${session?.value ?? ''}`,
      ...(bypassSecret === '' ? {} : { 'x-vercel-protection-bypass': bypassSecret }),
    },
  });
  try {
    return await use(api);
  } finally {
    await api.dispose();
  }
}

export async function accountIdsByName(api: APIRequestContext): Promise<ReadonlyMap<string, string>> {
  const procedure = 'accounts.chart';
  const chart = await unwrapped<readonly ChartNode[]>(procedure, await api.get(`/api/trpc/${procedure}`));
  const ids = new Map<string, string>();
  for (const node of chart) {
    const accounts = node.kind === 'account' ? [node.account] : node.accounts;
    for (const { id, name } of accounts) ids.set(name, id);
  }
  return ids;
}

export async function callProcedure<Data>(
  api: APIRequestContext,
  procedure: string,
  input: unknown,
): Promise<Data> {
  return unwrapped<Data>(procedure, await api.post(`/api/trpc/${procedure}`, { data: input }));
}
