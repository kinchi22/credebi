import { expect, type Locator, type Page, type Request, type Response, type Route } from '@playwright/test';

export const SIGN_IN_PATH = '/sign-in';

export const SIGN_IN_URL = /\/sign-in(\?.*)?$/;

export const ASSISTANT_PATH = '/assistant';

export const ENTRIES_PATH = '/entries';

export const ENTRIES_URL = /\/entries$/;

export const ENTRY_SEARCH_PATH = '/entries/search';

export const ENTRY_SEARCH_WITHOUT_QUERY = /\/entries\/search$/;

export const ENTRY_SEARCH_WITH_QUERY = /\/entries\/search\?.+$/;

export const INCOME_STATEMENT_PATH = '/income-statement';

export const INCOME_STATEMENT_WITHOUT_QUERY = /\/income-statement$/;

export const INCOME_STATEMENT_TREND_PATH = '/income-statement/trend';

export const INCOME_STATEMENT_TREND_WITHOUT_QUERY = /\/income-statement\/trend$/;

export const BUDGET_PATH = '/budget';

export const BUDGET_WITHOUT_QUERY = /\/budget$/;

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

const fieldsOf = (form: Locator): Promise<Record<string, string>> =>
  form.evaluate((element: object) => {
    const { FormData } = globalThis as unknown as { FormData: new (form: object) => Iterable<[string, string]> };
    return Object.fromEntries(new FormData(element));
  });

export async function submitAndAwaitQuery(page: Page, form: Locator, button: Locator): Promise<void> {
  const path = new URL(page.url()).pathname;
  const submitted = await fieldsOf(form);
  await button.click();
  await expect(page).toHaveURL(withQuery(path, submitted));
}

const isServerAction = (request: Request): boolean =>
  request.method() === 'POST' && request.headers()['next-action'] !== undefined;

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
      if (isServerAction(request)) {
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

export const abortNextServerAction = (page: Page, path: string): Promise<ServerActionInterception> => {
  let aborted = false;
  return interceptServerActions(page, path, async (route) => {
    if (aborted) {
      await route.fallback();
      return;
    }
    aborted = true;
    await route.abort();
  });
};

export const loseServerActionReplies = (page: Page, path: string): Promise<ServerActionInterception> =>
  interceptServerActions(page, path, async (route, _released, isReleased) => {
    if (isReleased()) {
      await route.fallback();
      return;
    }
    await route.fetch();
    await route.abort();
  });

export const recordServerActionIds = (page: Page): (() => ReadonlySet<string>) => {
  const ids = new Set<string>();
  page.on('request', (request) => {
    const id = request.headers()['next-action'];
    if (id !== undefined && isServerAction(request)) ids.add(id);
  });
  return () => new Set(ids);
};

export type WatchedServerActions = { readonly touch: () => void; readonly quiet: () => boolean };

export const watchServerActions = (page: Page, path: string): WatchedServerActions => {
  let inFlight = 0;
  let lastActivity = Date.now();
  const touch = (): void => {
    lastActivity = Date.now();
  };
  const onPath = (request: Request): boolean => isServerAction(request) && new URL(request.url()).pathname === path;
  const started = (request: Request): void => {
    if (!onPath(request)) return;
    inFlight += 1;
    touch();
  };
  const ended = (request: Request): void => {
    if (!onPath(request)) return;
    inFlight -= 1;
    touch();
  };
  page.on('request', started);
  page.on('requestfinished', ended);
  page.on('requestfailed', ended);
  return { touch, quiet: () => inFlight === 0 && Date.now() - lastActivity >= QUIET_MS };
};

export type AbortedServerActions = ServerActionInterception & { readonly settled: () => boolean };

const QUIET_MS = 500;

export const abortServerActionsBeyondDeletion = async (
  page: Page,
  path: string,
  alreadyCalled: ReadonlySet<string>,
): Promise<AbortedServerActions> => {
  let deletion: string | undefined;
  let lastWasAborted = false;
  const activity = watchServerActions(page, path);
  const interception = await interceptServerActions(page, path, async (route, _released, isReleased) => {
    const id = (await route.request().headerValue('next-action')) ?? '';
    if (!alreadyCalled.has(id)) deletion ??= id;
    const lets = isReleased() || alreadyCalled.has(id) || id === deletion;
    lastWasAborted = !lets;
    activity.touch();
    await (lets ? route.fallback() : route.abort());
  });
  return {
    ...interception,
    settled: () => lastWasAborted && activity.quiet(),
  };
};

export const abortEveryReadAfterTheChange = (page: Page, path: string): Promise<AbortedServerActions> =>
  abortServerActionsBeyondDeletion(page, path, new Set());

export type HeldServerActions = ServerActionInterception & {
  readonly reached: () => boolean;
  readonly heldAWhile: () => boolean;
};

export const holdServerActionsBeyondDeletion = async (
  page: Page,
  path: string,
  alreadyCalled: ReadonlySet<string>,
): Promise<HeldServerActions> => {
  let deletion: string | undefined;
  let reachedAt: number | undefined;
  const interception = await interceptServerActions(page, path, async (route, released) => {
    const id = (await route.request().headerValue('next-action')) ?? '';
    if (!alreadyCalled.has(id)) deletion ??= id;
    if (!alreadyCalled.has(id) && id !== deletion) {
      reachedAt ??= Date.now();
      await released;
    }
    await route.fallback();
  });
  return {
    ...interception,
    reached: () => reachedAt !== undefined,
    heldAWhile: () => reachedAt !== undefined && Date.now() - reachedAt >= QUIET_MS,
  };
};

export const holdServerActions = (page: Page, path: string): Promise<ServerActionInterception> =>
  interceptServerActions(page, path, async (route, released) => {
    await released;
    await route.fallback();
  });

export const failedServerAction = (page: Page): Promise<Request> =>
  page.waitForEvent(
    'requestfailed',
    isServerAction,
  );

export const answeredServerAction = (page: Page): Promise<Response> =>
  page.waitForResponse((response) => isServerAction(response.request()));

export const PRIVACY_PATH = '/privacy';

export const PRIVACY_URL = /\/privacy$/;

export const TERMS_PATH = '/terms';

export const TERMS_URL = /\/terms$/;
