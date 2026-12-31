import {
  SEARCH_CRITERIA_FIELDS,
  type AccountId,
  type SearchQuery,
} from '@repo/contracts';

export const SIGNED_IN_HOME = '/entries';

export const ENTRY_SEARCH_PATH = '/entries/search';

export const INCOME_STATEMENT_PATH = '/income-statement';

export const INCOME_STATEMENT_TREND_PATH = '/income-statement/trend';

export const BUDGET_PATH = '/budget';

export const BUDGET_PLAN_PATH = '/budget/plan';

export const ASSETS_AND_LIABILITIES_PATH = '/assets-and-liabilities';

export const ASSETS_AND_LIABILITIES_TREND_PATH = '/assets-and-liabilities/trend';

export const ASSISTANT_PATH = '/assistant';

export const SETTINGS_PATH = '/settings';

export const CONTACT_PATH = '/contact';

export const SIGN_IN_PATH = '/sign-in';

const PROBE = 'http://return-path.invalid';

export function returnPath(requested: unknown): string {
  if (typeof requested !== 'string' || !requested.startsWith('/')) {
    return SIGNED_IN_HOME;
  }
  let url: URL;
  try {
    url = new URL(requested, PROBE);
  } catch {
    return SIGNED_IN_HOME;
  }
  if (url.origin !== PROBE) {
    return SIGNED_IN_HOME;
  }
  return `${url.pathname}${url.search}${url.hash}`;
}

export function signInPath(from: string): string {
  return `${SIGN_IN_PATH}?${new URLSearchParams({ returnTo: from }).toString()}`;
}

export const REQUESTED_PATH_HEADER = 'x-requested-path';

export function requestedPath(url: Pick<URL, 'pathname' | 'search'>): string {
  return `${url.pathname}${url.search}`;
}

export function signInPathFor(headers: Pick<Headers, 'get'>): string {
  return signInPath(returnPath(headers.get(REQUESTED_PATH_HEADER)));
}

const values = (value: SearchQuery[string]): readonly string[] => {
  if (value === undefined) {
    return [];
  }
  return typeof value === 'string' ? [value] : value;
};

export function queryOf(query: SearchQuery): string {
  const parameters = new URLSearchParams();
  for (const [name, value] of Object.entries(query)) {
    for (const one of values(value)) {
      parameters.append(name, one);
    }
  }
  const search = parameters.toString();
  return search === '' ? '' : `?${search}`;
}

export function pathWithQuery(path: string, query: SearchQuery): string {
  return `${path}${queryOf(query)}`;
}

type SearchRange = { readonly from?: string | undefined; readonly to?: string | undefined };

export function accountSearchPath(account: AccountId, range: SearchRange): string {
  return pathWithQuery(ENTRY_SEARCH_PATH, {
    [SEARCH_CRITERIA_FIELDS.account]: account,
    [SEARCH_CRITERIA_FIELDS.from]: range.from,
    [SEARCH_CRITERIA_FIELDS.to]: range.to,
  });
}
