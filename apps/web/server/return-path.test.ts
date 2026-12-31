import { type AccountId } from '@repo/contracts';
import { describe, expect, it } from 'vitest';
import {
  ASSISTANT_PATH,
  BUDGET_PATH,
  BUDGET_PLAN_PATH,
  CONTACT_PATH,
  ENTRY_SEARCH_PATH,
  INCOME_STATEMENT_TREND_PATH,
  REQUESTED_PATH_HEADER,
  accountSearchPath,
  pathWithQuery,
  requestedPath,
  returnPath,
  signInPath,
  signInPathFor,
  queryOf,
} from './return-path';

describe('returnPath', () => {
  it.each([
    ['/entries', '/entries'],
    ['/entries?day=2026-09-15', '/entries?day=2026-09-15'],
    ['/entries#new', '/entries#new'],
    ['/', '/'],
  ])('keeps a path on this origin: %s', (requested, expected) => {
    expect(returnPath(requested)).toBe(expected);
  });

  it.each([
    ['another site', 'https://evil.test/steal'],
    ['a protocol-relative URL', '//evil.test/steal'],
    ['a path no URL can be made of', '//['],
    ['a backslash browsers read as a slash', '/\\evil.test/steal'],
    ['a relative path', 'entries'],
    ['a script', 'javascript:alert(1)'],
    ['nothing', ''],
    ['no value', undefined],
    ['a value that is not text', ['/entries']],
  ])('lands on the entries page instead of %s', (_case, requested) => {
    expect(returnPath(requested)).toBe('/entries');
  });
});

describe('CONTACT_PATH', () => {
  it('is where a signed-out visitor returns to after signing in', () => {
    expect(CONTACT_PATH).toBe('/contact');
    expect(returnPath(CONTACT_PATH)).toBe('/contact');
  });
});

describe('ASSISTANT_PATH', () => {
  it('is an address a signed-out visitor to the Assistant comes back to', () => {
    expect(ASSISTANT_PATH).toBe('/assistant');
    expect(returnPath(ASSISTANT_PATH)).toBe('/assistant');
  });
});

describe('INCOME_STATEMENT_TREND_PATH', () => {
  it('is the address a signed-out visitor to the trend is sent back to', () => {
    expect(returnPath('/income-statement/trend')).toBe(INCOME_STATEMENT_TREND_PATH);
  });
});

describe('the Budget page addresses', () => {
  it('keeps the plan under the page whose Sidebar link it keeps current', () => {
    expect([BUDGET_PATH, BUDGET_PLAN_PATH]).toEqual(['/budget', '/budget/plan']);
  });
});

describe('signInPath', () => {
  it('sends the visitor to sign in, remembering where they were going', () => {
    expect(signInPath('/entries?day=2026-09-15')).toBe(
      '/sign-in?returnTo=%2Fentries%3Fday%3D2026-09-15',
    );
  });

  it('is read back by returnPath as the path it was given', () => {
    const query = new URL(signInPath('/entries'), 'http://app.test').searchParams;

    expect(returnPath(query.get('returnTo'))).toBe('/entries');
  });
});

describe('queryOf', () => {
  it('is empty when nothing was asked for', () => {
    expect(queryOf({})).toBe('');
  });

  it('is the query with its question mark, each repeated value kept', () => {
    expect(queryOf({ client_id: 'x', state: ['a', 'b'] })).toBe('?client_id=x&state=a&state=b');
  });
});

describe('pathWithQuery', () => {
  it('is the path alone when nothing was asked for', () => {
    expect(pathWithQuery('/entries/search', {})).toBe('/entries/search');
  });

  it('carries the criteria that were asked for', () => {
    expect(pathWithQuery('/entries/search', { from: '2026-06-01', to: '2026-06-30' })).toBe(
      '/entries/search?from=2026-06-01&to=2026-06-30',
    );
  });

  it('leaves out a parameter that was not given', () => {
    expect(pathWithQuery('/entries/search', { from: '2026-06-01', to: undefined })).toBe(
      '/entries/search?from=2026-06-01',
    );
  });

  it('keeps a parameter given twice given twice', () => {
    expect(pathWithQuery('/entries/search', { from: ['2026-06-01', '2026-07-01'] })).toBe(
      '/entries/search?from=2026-06-01&from=2026-07-01',
    );
  });

  it('escapes what it carries, so a criterion cannot add a parameter', () => {
    expect(pathWithQuery('/entries/search', { memo: 'a&b=c' })).toBe(
      '/entries/search?memo=a%26b%3Dc',
    );
  });

  it('is read back by returnPath as the path and query it was given', () => {
    expect(returnPath(pathWithQuery(ENTRY_SEARCH_PATH, { from: '2026-06-01' }))).toBe(
      '/entries/search?from=2026-06-01',
    );
  });
});

describe('requestedPath', () => {
  it('is the path and query of the request', () => {
    expect(requestedPath(new URL('http://app.test/entries/search?from=2026-06-01'))).toBe(
      '/entries/search?from=2026-06-01',
    );
  });

  it('is the path alone when the request has no query', () => {
    expect(requestedPath(new URL('http://app.test/settings'))).toBe('/settings');
  });
});

describe('signInPathFor', () => {
  const forwarded = (value: string): Headers =>
    new Headers({ [REQUESTED_PATH_HEADER]: value });

  it('sends the visitor to sign in, remembering the page the request asked for', () => {
    expect(signInPathFor(forwarded('/entries/search?from=2026-06-01'))).toBe(
      '/sign-in?returnTo=%2Fentries%2Fsearch%3Ffrom%3D2026-06-01',
    );
  });

  it('returns to the entries page when the request carries no path', () => {
    expect(signInPathFor(new Headers())).toBe('/sign-in?returnTo=%2Fentries');
  });

  it('returns to the entries page when the forwarded path leaves this origin', () => {
    expect(signInPathFor(forwarded('//evil.test/steal'))).toBe('/sign-in?returnTo=%2Fentries');
  });
});

describe('accountSearchPath', () => {
  it('searches Entries for the Account over the range', () => {
    const groceries = '01920000-0000-7000-8000-00000000c004' as AccountId;

    expect(accountSearchPath(groceries, { from: '2026-06-01', to: '2026-06-30' })).toBe('/entries/search?account=01920000-0000-7000-8000-00000000c004&from=2026-06-01&to=2026-06-30');
  });

  it('searches Entries for the Account alone when no range is given', () => {
    const cash = '01920000-0000-7000-8000-00000000c001' as AccountId;

    expect(accountSearchPath(cash, {})).toBe('/entries/search?account=01920000-0000-7000-8000-00000000c001');
  });

  it('leaves `from` out when the range has only an end', () => {
    const cash = '01920000-0000-7000-8000-00000000c001' as AccountId;

    expect(accountSearchPath(cash, { to: '2026-06-30' })).toBe(
      '/entries/search?account=01920000-0000-7000-8000-00000000c001&to=2026-06-30',
    );
  });
});
