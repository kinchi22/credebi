import { describe, expect, it } from 'vitest';
import { domainError, err, ok, type Money } from '@repo/contracts';
import { accountTrend, matchedTrend, trendKind, type DaySums } from './account-trend';

const sums = (day: string, debit: number, credit: number): DaySums => ({
  day,
  debit: debit as Money,
  credit: credit as Money,
});

const JUNE = { from: '2026-06-29', to: '2026-07-01' };

const ONE_DAY = { from: '2026-06-10', to: '2026-06-10' };

const unopened = (days: readonly DaySums[]) => ok({ opening: { debit: 0 as Money, credit: 0 as Money }, days });

const openedWith = (debit: number, credit: number, days: readonly DaySums[]) =>
  ok({ opening: { debit: debit as Money, credit: credit as Money }, days });

describe('trendKind', () => {
  it.each(['asset', 'liability', 'equity'] as const)('is the balance of an %s Account with no term', (accountType) => {
    expect(trendKind(accountType, {})).toEqual({ figure: 'balance', accountType });
  });

  it.each([
    ['a Title', { title: 'Lunch' }],
    ['a memo', { memo: 'late' }],
  ])('is the change of a balance Account narrowed by %s term', (_term, criteria) => {
    expect(trendKind('asset', criteria)).toEqual({ figure: 'change', accountType: 'asset' });
  });

  it('takes a term of spaces alone as no term', () => {
    expect(trendKind('asset', { title: '  ', memo: ' ' })).toEqual({ figure: 'balance', accountType: 'asset' });
  });

  it.each(['revenue', 'expense'] as const)('is the amount of a %s Account, narrowed or not', (accountType) => {
    expect(trendKind(accountType, {})).toEqual({ figure: 'amount', accountType });
    expect(trendKind(accountType, { title: 'Lunch', memo: 'late' })).toEqual({ figure: 'amount', accountType });
  });
});

describe('matchedTrend', () => {
  const MATCHED = ['2026-06-30'];

  it.each([
    ['expense', 'amount'],
    ['revenue', 'amount'],
    ['asset', 'balance'],
    ['liability', 'balance'],
    ['equity', 'balance'],
  ] as const)('draws an %s Account over the searched range as its %s', (accountType, figure) => {
    expect(matchedTrend(accountType, JUNE, MATCHED)).toEqual({ kind: { figure, accountType }, drawnRange: JUNE });
  });

  it('draws the change of a balance Account narrowed by a term', () => {
    expect(matchedTrend('asset', { ...JUNE, memo: 'late' }, MATCHED)?.kind).toEqual({ figure: 'change', accountType: 'asset' });
  });

  it('draws a single day', () => {
    expect(matchedTrend('expense', {}, ['2026-06-10'])?.drawnRange).toEqual(ONE_DAY);
  });

  it('draws none when no Entry matched', () => {
    expect(matchedTrend('expense', JUNE, [])).toBeUndefined();
  });

  it('keeps the kind of a range past ten years, with no range to draw', () => {
    expect(matchedTrend('expense', { from: '2010-03-01', to: '2020-03-01' }, MATCHED)).toEqual({
      kind: { figure: 'amount', accountType: 'expense' },
      drawnRange: undefined,
    });
  });
});

describe('accountTrend', () => {
  it('gives every day of the range in order, 0 where no Entry matched, across a month end', () => {
    expect(accountTrend('expense', JUNE, unopened([sums('2026-07-01', 300, 0), sums('2026-06-29', 100, 0)]))).toEqual(
      ok({
        figure: 'amount',
        accountType: 'expense',
        days: [
          { day: '2026-06-29', amount: 100 },
          { day: '2026-06-30', amount: 0 },
          { day: '2026-07-01', amount: 300 },
        ],
        change: 400,
      }),
    );
  });

  it.each([
    ['expense', -600],
    ['revenue', 600],
  ] as const)('nets a day of an %s Account by its Balance direction', (accountType, amount) => {
    const range = { from: '2026-06-10', to: '2026-06-10' };

    expect(accountTrend(accountType, range, unopened([sums('2026-06-10', 100, 700)]))).toEqual(
      ok({ figure: 'amount', accountType, days: [{ day: '2026-06-10', amount }], change: amount }),
    );
  });

  it('has no trend when no day has a matching Entry', () => {
    expect(accountTrend('expense', JUNE, unopened([]))).toEqual(ok(undefined));
  });

  it('keeps the trend of matching Entries that net to 0', () => {
    const range = { from: '2026-06-10', to: '2026-06-10' };

    expect(accountTrend('expense', range, unopened([sums('2026-06-10', 700, 700)]))).toEqual(
      ok({ figure: 'amount', accountType: 'expense', days: [{ day: '2026-06-10', amount: 0 }], change: 0 }),
    );
  });

  const tooLarge = ok({ figure: 'amount', accountType: 'expense', undrawn: 'sumTooLarge' });

  it.each([
    ["a day's net", [sums('2026-06-29', Number.MAX_SAFE_INTEGER, -Number.MAX_SAFE_INTEGER)]],
    ['a net change', [sums('2026-06-29', Number.MAX_SAFE_INTEGER, 0), sums('2026-06-30', Number.MAX_SAFE_INTEGER, 0)]],
  ])('leaves undrawn %s past what an amount can hold, saying what it would have drawn', (_case, days) => {
    expect(accountTrend('expense', JUNE, unopened(days))).toEqual(tooLarge);
  });

  it('leaves undrawn sums that were read past what an amount can hold', () => {
    const read = err(domainError('INVALID_AMOUNT', 'past'));

    expect(accountTrend('expense', JUNE, read)).toEqual(tooLarge);
  });

  it('answers with any other failure of the read', () => {
    const read = err(domainError('DEPENDENCY_UNAVAILABLE', 'down'));

    expect(accountTrend('expense', JUNE, read)).toEqual(read);
  });
});

describe('accountTrend of a balance Account', () => {
  it('gives the balance at the end of each day, from what came before and carried over days with no Entry', () => {
    const days = [sums('2026-06-29', 300, 0), sums('2026-07-01', 100, 2000)];

    expect(accountTrend('asset', JUNE, openedWith(1500, 300, days))).toEqual(
      ok({
        figure: 'balance',
        accountType: 'asset',
        days: [
          { day: '2026-06-29', amount: 1500 },
          { day: '2026-06-30', amount: 1500 },
          { day: '2026-07-01', amount: -400 },
        ],
        change: -1600,
        balance: -400,
      }),
    );
  });

  it.each(['liability', 'equity'] as const)('grows the balance of a %s Account by its credits', (accountType) => {
    expect(accountTrend(accountType, ONE_DAY, openedWith(0, 400, [sums('2026-06-10', 0, 600)]))).toEqual(
      ok({ figure: 'balance', accountType, days: [{ day: '2026-06-10', amount: 1000 }], change: 600, balance: 1000 }),
    );
  });

  it('gives the change of each day with no balance, when it is narrowed', () => {
    expect(accountTrend('asset', { ...ONE_DAY, title: 'Lunch' }, unopened([sums('2026-06-10', 300, 100)]))).toEqual(
      ok({ figure: 'change', accountType: 'asset', days: [{ day: '2026-06-10', amount: 200 }], change: 200 }),
    );
  });

  it('has no trend with no matching day, whatever was held before', () => {
    expect(accountTrend('asset', JUNE, openedWith(900, 0, []))).toEqual(ok(undefined));
  });

  it('leaves undrawn a balance past what an amount can hold on a day, though it comes back within it', () => {
    const range = { from: '2026-06-10', to: '2026-06-11' };
    const days = [sums('2026-06-10', 1, 0), sums('2026-06-11', 0, 1)];

    const trend = accountTrend('asset', range, openedWith(Number.MAX_SAFE_INTEGER, 0, days));

    expect(trend).toEqual(ok({ figure: 'balance', accountType: 'asset', undrawn: 'sumTooLarge' }));
  });

  it.each([
    ['the balance before the range', Number.MAX_SAFE_INTEGER, -Number.MAX_SAFE_INTEGER, 0],
    ['a balance within it', Number.MAX_SAFE_INTEGER, 0, 1],
  ])('leaves undrawn %s past what an amount can hold', (_case, debit, credit, added) => {
    const trend = accountTrend('asset', ONE_DAY, openedWith(debit, credit, [sums('2026-06-10', added, 0)]));

    expect(trend).toEqual(ok({ figure: 'balance', accountType: 'asset', undrawn: 'sumTooLarge' }));
  });
});

describe('accountTrend over the range of a search', () => {
  const dayList = (trend: ReturnType<typeof accountTrend>): readonly string[] =>
    trend.ok && trend.value !== undefined && 'days' in trend.value ? trend.value.days.map(({ day }) => day) : [];
  const matched = unopened([sums('2026-06-12', 200, 0), sums('2026-06-10', 100, 0), sums('2026-06-11', 0, 0)]);

  it.each([
    ['an empty From on the first matching day', { to: '2026-06-13' }, ['2026-06-10', '2026-06-11', '2026-06-12', '2026-06-13']],
    ['an empty To on the last matching day', { from: '2026-06-09' }, ['2026-06-09', '2026-06-10', '2026-06-11', '2026-06-12']],
    ['both empty ends on the matching days', {}, ['2026-06-10', '2026-06-11', '2026-06-12']],
    ['given ends that no Entry is on', { from: '2026-06-09', to: '2026-06-13' }, ['2026-06-09', '2026-06-10', '2026-06-11', '2026-06-12', '2026-06-13']],
  ])('puts %s', (_case, ends, days) => {
    expect(dayList(accountTrend('expense', ends, matched))).toEqual(days);
  });

  it.each([
    ['nothing matched', {}],
    ['nothing matched over a range past ten years', { from: '2000-01-01', to: '2026-01-01' }],
  ])('has no trend when %s', (_case, ends) => {
    expect(accountTrend('expense', ends, unopened([]))).toEqual(ok(undefined));
  });

  const tooLong = ok({ figure: 'amount', accountType: 'expense', undrawn: 'rangeTooLong' });

  it.each([
    ['a common day', '2010-03-01', '2020-02-29', '2020-03-01'],
    ['a From on a leap day', '2012-02-29', '2022-02-27', '2022-02-28'],
    ['a To on a leap day', '2014-03-01', '2024-02-29', '2024-03-01'],
    ['a From after a leap day', '2016-03-01', '2026-02-28', '2026-03-01'],
  ])('draws up to the day before ten years after %s, and no further', (_case, from, longest, past) => {
    const held = unopened([sums(from, 100, 0)]);

    expect(dayList(accountTrend('expense', { from, to: longest }, held)).at(-1)).toBe(longest);
    expect(accountTrend('expense', { from, to: past }, held)).toEqual(tooLong);
  });

  it.each([
    ['From', { to: '2026-06-10' }],
    ['To', { from: '2010-03-01' }],
    ['both ends', {}],
  ])('judges the ten years on the range an empty %s resolves to', (_end, ends) => {
    const held = unopened([sums('2010-03-01', 100, 0), sums('2026-06-10', 200, 0)]);

    expect(accountTrend('expense', ends, held)).toEqual(tooLong);
  });

  it('computes no day of a range past ten years', () => {
    const past = unopened([sums('2000-01-01', Number.MAX_SAFE_INTEGER, -Number.MAX_SAFE_INTEGER)]);

    expect(accountTrend('expense', { from: '2000-01-01', to: '2026-01-01' }, past)).toEqual(tooLong);
  });
});
