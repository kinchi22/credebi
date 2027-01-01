import { describe, expect, it, vi } from 'vitest';
import { domainError, type AccountTrendOutput, type Money, type SearchCriteriaInput } from '@repo/contracts';
import { answerAccountTrend, shownAccountTrend } from './account-trend';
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
      figure: 'balance',
    });
  });

  it('asks for a narrower range under the heading of the kind it would have drawn', async () => {
    const tooLong: AccountTrendOutput = { figure: 'change', accountType: 'asset', undrawn: 'rangeTooLong' };

    await expect(answerAccountTrend(answering(tooLong), QUERY)).resolves.toEqual({
      outcome: 'rangeTooLong',
      figure: 'change',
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
