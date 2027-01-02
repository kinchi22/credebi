import { describe, expect, it, vi } from 'vitest';
import {
  domainError,
  type AccountId,
  type AccountOutput,
  type AccountTrendOutput,
  type AccountType,
  type ChartOutput,
  type LoggedEntry,
  type Money,
  type SearchCriteriaInput,
} from '@repo/contracts';
import { answerAccountTrend, answerOpenedAccountTrend, collapsedTrendKind, shownAccountTrend } from './account-trend';
import { type EntrySearchAnswer } from './entry-search';
import { toTrpcError } from './domain-error';
import { ENTRY_SEARCH_PATH } from './return-path';
import { createReadSection } from './section-read';

const QUERY = { from: '2026-06-10', to: '2026-06-10', account: 'food', title: '', memo: '' };

const TREND: AccountTrendOutput = {
  figure: 'amount',
  accountType: 'expense',
  days: [{ day: '2026-06-10', amount: 100 as Money }],
  change: 100 as Money,
};

const answering = (trend: AccountTrendOutput) => (criteria: SearchCriteriaInput) =>
  Promise.resolve(criteria.account === 'food' && criteria.title === undefined ? trend : null);

const failing = (code: 'INVALID_INPUT' | 'DEPENDENCY_UNAVAILABLE') => () =>
  Promise.reject(toTrpcError(domainError(code, code)));

describe('answerAccountTrend', () => {
  it('draws the trend the search has, its blank terms left out', async () => {
    await expect(answerAccountTrend(answering(TREND), QUERY)).resolves.toEqual({ outcome: 'answered', trend: TREND });
  });

  it('shows nothing when there is no trend', async () => {
    await expect(answerAccountTrend(answering(null), QUERY)).resolves.toEqual({ outcome: 'none' });
  });

  it('says which kind of trend was too large to draw', async () => {
    const tooLarge: AccountTrendOutput = { figure: 'balance', accountType: 'asset', undrawn: 'sumTooLarge' };

    await expect(answerAccountTrend(answering(tooLarge), QUERY)).resolves.toEqual({
      outcome: 'tooLarge',
      kind: { figure: 'balance', accountType: 'asset' },
    });
  });

  it('asks for a narrower range under the heading of the kind it would have drawn', async () => {
    const tooLong: AccountTrendOutput = { figure: 'change', accountType: 'asset', undrawn: 'rangeTooLong' };

    await expect(answerAccountTrend(answering(tooLong), QUERY)).resolves.toEqual({
      outcome: 'rangeTooLong',
      kind: { figure: 'change', accountType: 'asset' },
    });
  });

  it.each([
    ['naming no Account', { ...QUERY, account: '' }],
    ['that is malformed', { ...QUERY, from: 'June' }],
  ])('reads nothing for a search %s', async (_case, query) => {
    const read = vi.fn(answering(TREND));

    await expect(answerAccountTrend(read, query)).resolves.toEqual({ outcome: 'none' });
    expect(read).not.toHaveBeenCalled();
  });

  it.each([
    ['INVALID_INPUT', 'none'],
    ['DEPENDENCY_UNAVAILABLE', 'unavailable'],
  ] as const)('answers %s as %s', async (code, outcome) => {
    await expect(answerAccountTrend(failing(code), QUERY)).resolves.toEqual({ outcome });
  });
});

describe('answerOpenedAccountTrend', () => {
  const criteria = { from: '2026-06-10', to: '2026-06-10', account: '019a0000-0000-7000-8000-000000000001' };
  const read = (asked: SearchCriteriaInput) => Promise.resolve(asked.account === criteria.account ? TREND : null);

  it('draws the trend of the criteria asked for', async () => {
    await expect(answerOpenedAccountTrend(read, criteria)).resolves.toEqual({ outcome: 'answered', trend: TREND });
  });

  it.each([
    ['naming no Account', { from: '2026-06-10', to: '2026-06-10' }],
    ['that are not criteria', 'food'],
  ])('reads nothing for criteria %s', async (_case, asked) => {
    const unread = vi.fn(read);

    await expect(answerOpenedAccountTrend(unread, asked)).resolves.toEqual({ outcome: 'none' });
    expect(unread).not.toHaveBeenCalled();
  });

  it('answers books that cannot be read as unavailable', async () => {
    await expect(answerOpenedAccountTrend(failing('DEPENDENCY_UNAVAILABLE'), criteria)).resolves.toEqual({
      outcome: 'unavailable',
    });
  });
});

describe('collapsedTrendKind', () => {
  const food = '019a0000-0000-7000-8000-000000000001' as AccountId;
  const salary = '019a0000-0000-7000-8000-000000000002' as AccountId;
  const bank = '019a0000-0000-7000-8000-000000000003' as AccountId;

  const account = (id: AccountId, accountType: AccountType): AccountOutput => ({
    id,
    accountType,
    groupId: null,
    name: id,
    description: null,
    activeFrom: '2020-01-01',
    activeUntil: null,
    fixed: false,
  });

  const chart: ChartOutput = [food, salary, bank].map((id) => ({
    kind: 'account',
    account: account(id, id === food ? 'expense' : id === salary ? 'revenue' : 'asset'),
  }));

  const matching = (count: number): EntrySearchAnswer => ({
    outcome: 'answered',
    criteria: {},
    entries: Array.from({ length: count }, () => ({ entryDate: '2026-06-10' }) as LoggedEntry),
    end: 'end',
  });

  const searched = { from: '2026-06-01', to: '2026-06-30', account: food as string };

  it.each([
    ['an expense', food, {}, { figure: 'amount', accountType: 'expense' }],
    ['a revenue', salary, {}, { figure: 'amount', accountType: 'revenue' }],
    ['an asset', bank, {}, { figure: 'balance', accountType: 'asset' }],
    ['a narrowed asset', bank, { title: 'Pay' }, { figure: 'change', accountType: 'asset' }],
  ])('is that of %s Account with a matching Entry', (_case, id, term, kind) => {
    expect(collapsedTrendKind(chart, matching(1), { ...searched, ...term, account: id })).toEqual(kind);
  });

  it.each([
    ['with no From', { ...searched, from: '' }],
    ['with no To', { ...searched, to: '' }],
    ['with neither end', { ...searched, from: '', to: '' }],
    ['longer than ten years', { ...searched, from: '2010-06-30' }],
  ])('is there for a search %s', (_case, query) => {
    expect(collapsedTrendKind(chart, matching(1), query)).toEqual({ figure: 'amount', accountType: 'expense' });
  });

  it('is not there with no matching Entry', () => {
    expect(collapsedTrendKind(chart, matching(0), searched)).toBeUndefined();
  });

  it('is not there for a refused search', () => {
    expect(collapsedTrendKind(chart, { outcome: 'refused', criteria: {} }, searched)).toBeUndefined();
  });

  it.each([
    ['naming no Account', { ...searched, account: '' }],
    ['naming an unknown Account', { ...searched, account: '019a0000-0000-7000-8000-000000000009' }],
    ['that is malformed', { ...searched, from: 'June' }],
  ])('is not there for a search %s', (_case, query) => {
    expect(collapsedTrendKind(chart, matching(1), query)).toBeUndefined();
  });
});

const readSection = createReadSection(
  () => ({ error: () => undefined, warn: () => undefined, info: () => undefined }),
  () => Promise.resolve(),
  () => Promise.resolve(new Headers()),
);

describe('the trend read as a section', () => {
  it('is what the search has', async () => {
    await expect(readSection(ENTRY_SEARCH_PATH, () => shownAccountTrend(answering(TREND), QUERY))).resolves.toEqual({
      outcome: 'read',
      data: { outcome: 'answered', trend: TREND },
    });
  });

  it('is missed when its books cannot be read, leaving no figures to show', async () => {
    await expect(
      readSection(ENTRY_SEARCH_PATH, () => shownAccountTrend(failing('DEPENDENCY_UNAVAILABLE'), QUERY)),
    ).resolves.toEqual({ outcome: 'missed' });
  });
});

describe('shownAccountTrend', () => {
  it('fails, naming what could not be loaded, when the books cannot be read', async () => {
    await expect(shownAccountTrend(failing('DEPENDENCY_UNAVAILABLE'), QUERY)).rejects.toThrow(
      'The account trend could not be loaded.',
    );
  });
});
