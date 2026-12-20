import { type Page, type Request, type Route } from '@playwright/test';

export const SIGN_IN_URL = /\/sign-in(\?.*)?$/;

export const ENTRIES_URL = /\/entries$/;

export const ENTRY_SEARCH_PATH = '/entries/search';

export const ENTRY_SEARCH_WITHOUT_QUERY = /\/entries\/search$/;

export const ENTRY_SEARCH_WITH_QUERY = /\/entries\/search\?.+$/;

export const INCOME_STATEMENT_PATH = '/income-statement';

export const INCOME_STATEMENT_WITHOUT_QUERY = /\/income-statement$/;

export const ASSETS_AND_LIABILITIES_PATH = '/assets-and-liabilities';

export const ASSETS_AND_LIABILITIES_WITHOUT_QUERY = /\/assets-and-liabilities$/;

export const TREND_PATH = '/assets-and-liabilities/trend';

export const TREND_WITHOUT_QUERY = /\/assets-and-liabilities\/trend$/;

export const SETTINGS_PATH = '/settings';

export const SETTINGS_URL = /\/settings$/;

export const CONTACT_PATH = '/contact';

export const CONTACT_URL = /\/contact$/;

export const UUID_V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const rangePath = (path: string, from: string, to: string): string => `${path}?from=${from}&to=${to}`;

export const withQuery =
  (path: string, expected: Readonly<Record<string, string>>) =>
  (url: URL): boolean =>
    url.pathname === path &&
    Object.entries(expected).every(([name, value]) => {
      const values = url.searchParams.getAll(name);
      return values.length === 1 && values[0] === value;
    });

export const queryOf = (page: Page): URLSearchParams => new URL(page.url()).searchParams;

export type ServerActionInterception = { readonly release: () => void };

async function interceptServerActions(
  page: Page,
  path: string,
  intercept: (route: Route, released: Promise<void>, isReleased: () => boolean) => Promise<void>,
): Promise<ServerActionInterception> {
  let open = false;
  let openGate: () => void = () => undefined;
  const released = new Promise<void>((resolve) => {
    openGate = resolve;
  });
  const release = (): void => {
    open = true;
    openGate();
  };
  await page.route(
    (url) => url.pathname === path,
    async (route) => {
      const request = route.request();
      if (request.method() === 'POST' && (await request.headerValue('next-action')) !== null) {
        await intercept(route, released, () => open);
        return;
      }
      await route.fallback();
    },
  );
  return { release };
}

export const abortServerActions = (page: Page, path: string): Promise<ServerActionInterception> =>
  interceptServerActions(page, path, async (route, _released, isReleased) => {
    await (isReleased() ? route.fallback() : route.abort());
  });

export const recordServerActionIds = (page: Page): (() => ReadonlySet<string>) => {
  const ids = new Set<string>();
  page.on('request', (request) => {
    const id = request.headers()['next-action'];
    if (request.method() === 'POST' && id !== undefined) ids.add(id);
  });
  return () => new Set(ids);
};

export type AbortedServerActions = ServerActionInterception & { readonly settled: () => boolean };

export const abortServerActionsBeyondDeletion = async (
  page: Page,
  path: string,
  alreadyCalled: ReadonlySet<string>,
): Promise<AbortedServerActions> => {
  let deletion: string | undefined;
  let inFlight = 0;
  let lastWasAbort = false;
  const isAction = (request: Request): boolean =>
    request.method() === 'POST' && request.headers()['next-action'] !== undefined && new URL(request.url()).pathname === path;
  page.on('request', (request) => {
    if (isAction(request)) inFlight += 1;
  });
  page.on('requestfinished', (request) => {
    if (!isAction(request)) return;
    inFlight -= 1;
    lastWasAbort = false;
  });
  page.on('requestfailed', (request) => {
    if (!isAction(request)) return;
    inFlight -= 1;
    lastWasAbort = true;
  });
  const interception = await interceptServerActions(page, path, async (route, _released, isReleased) => {
    const id = (await route.request().headerValue('next-action')) ?? '';
    if (!alreadyCalled.has(id)) deletion ??= id;
    await (isReleased() || alreadyCalled.has(id) || id === deletion ? route.fallback() : route.abort());
  });
  return { ...interception, settled: () => inFlight === 0 && lastWasAbort };
};

export const holdServerActions = (page: Page, path: string): Promise<ServerActionInterception> =>
  interceptServerActions(page, path, async (route, released) => {
    await released;
    await route.fallback();
  });

export const failedServerAction = (page: Page): Promise<Request> =>
  page.waitForEvent(
    'requestfailed',
    (request) => request.method() === 'POST' && request.headers()['next-action'] !== undefined,
  );

export const PRIVACY_PATH = '/privacy';

export const PRIVACY_URL = /\/privacy$/;

export const TERMS_PATH = '/terms';

export const TERMS_URL = /\/terms$/;
