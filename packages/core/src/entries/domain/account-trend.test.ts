import { describe, expect, it } from 'vitest';
import { isErr, ok, type Money } from '@repo/contracts';
import { accountTrend, drawnTrend, type DaySums } from './account-trend';

const sums = (day: string, debit: number, credit: number): DaySums => ({
  day,
  debit: debit as Money,
  credit: credit as Money,
});

const JUNE = { from: '2026-06-29', to: '2026-07-01' };

describe('drawnTrend', () => {
  it.each(['expense', 'revenue'] as const)('draws an %s Account over the searched range', (accountType) => {
    expect(drawnTrend(accountType, JUNE)).toEqual({ accountType, range: JUNE });
    expect(drawnTrend(accountType, { from: '2026-06-29', to: '2026-06-29' })).toEqual({
      accountType,
      range: { from: '2026-06-29', to: '2026-06-29' },
    });
  });

  it.each(['asset', 'liability', 'equity'] as const)('draws none for an %s Account', (accountType) => {
    expect(drawnTrend(accountType, JUNE)).toBeUndefined();
  });

  it.each([
    ['From', { to: '2026-07-01' }],
    ['To', { from: '2026-06-29' }],
    ['both ends', {}],
  ])('draws none without %s', (_end, criteria) => {
    expect(drawnTrend('expense', criteria)).toBeUndefined();
  });

  it('reaches the day before the same calendar day ten years after From', () => {
    const tenYears = { from: '2010-03-01', to: '2020-02-29' };
    expect(drawnTrend('expense', tenYears)?.range).toEqual(tenYears);
    expect(drawnTrend('expense', { from: '2010-03-01', to: '2020-03-01' })).toBeUndefined();
  });
});

describe('accountTrend', () => {
  it('gives every day of the range in order, 0 where no Entry matched, across a month end', () => {
    expect(accountTrend('expense', JUNE, [sums('2026-07-01', 300, 0), sums('2026-06-29', 100, 0)])).toEqual(
      ok({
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

    expect(accountTrend(accountType, range, [sums('2026-06-10', 100, 700)])).toEqual(
      ok({ accountType, days: [{ day: '2026-06-10', amount }], change: amount }),
    );
  });

  it('has no trend when no day has a matching Entry', () => {
    expect(accountTrend('expense', JUNE, [])).toEqual(ok(undefined));
  });

  it('keeps the trend of matching Entries that net to 0', () => {
    const range = { from: '2026-06-10', to: '2026-06-10' };

    expect(accountTrend('expense', range, [sums('2026-06-10', 700, 700)])).toEqual(
      ok({ accountType: 'expense', days: [{ day: '2026-06-10', amount: 0 }], change: 0 }),
    );
  });

  it("refuses a day's net past what an amount can hold", () => {
    const most = Number.MAX_SAFE_INTEGER;

    const trend = accountTrend('expense', JUNE, [sums('2026-06-29', most, -most)]);

    expect(isErr(trend) && trend.error.code).toBe('INVALID_AMOUNT');
  });

  it('refuses a net change past what an amount can hold', () => {
    const most = Number.MAX_SAFE_INTEGER;

    const trend = accountTrend('expense', JUNE, [sums('2026-06-29', most, 0), sums('2026-06-30', most, 0)]);

    expect(isErr(trend) && trend.error.code).toBe('INVALID_AMOUNT');
  });
});
