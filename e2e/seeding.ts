import { expect, type APIResponse, type Page } from '@playwright/test';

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

export async function accountIdsByName(page: Page): Promise<ReadonlyMap<string, string>> {
  const procedure = 'accounts.chart';
  const chart = await unwrapped<readonly ChartNode[]>(
    procedure,
    await page.request.get(`/api/trpc/${procedure}`),
  );
  const ids = new Map<string, string>();
  for (const node of chart) {
    const accounts = node.kind === 'account' ? [node.account] : node.accounts;
    for (const { id, name } of accounts) ids.set(name, id);
  }
  return ids;
}

export async function callProcedure<Data>(
  page: Page,
  procedure: string,
  input: unknown,
): Promise<Data> {
  return unwrapped<Data>(procedure, await page.request.post(`/api/trpc/${procedure}`, { data: input }));
}
