import { describe, expect, it } from 'vitest';
import { isOk, type AccountId, type AccountType, type Money, type TrendUnit } from '@repo/contracts';
import { type Account, type Chart } from '../../accounts/domain/account';
import { daysOfRange, type MonthRange, type MonthSums } from './assets-and-liabilities-trend';
import { incomeStatement } from './income-statement';
import { incomeStatementTrend } from './income-statement-trend';

const id = (n: number): AccountId => `01920000-0000-7000-8000-${String(n).padStart(12, '0')}` as AccountId;

const account = (
  n: number,
  accountType: AccountType,
  overrides: Partial<Account> = {},
): Account => ({
  id: id(n),
  accountType,
  groupId: null,
  name: `Account ${String(n)}`,
  description: null,
  position: n,
  activeFrom: '2026-01-01',
  activeUntil: null,
  fixed: false,
  ...overrides,
});

const CASH = account(1, 'asset');
const SALES = account(4, 'revenue');
const EXPENSES = account(5, 'expense');
const OLD_JOB = account(6, 'revenue', { activeUntil: '2026-03-31' });

const CHART: Chart = { accounts: [CASH, SALES, EXPENSES, OLD_JOB], groups: [] };

const moved = (month: string, of: Account, debit: number, credit: number): MonthSums => ({
  month,
  account: of.id,
  debit: debit as Money,
  credit: credit as Money,
});

const range = (from: string, to: string): MonthRange => ({ from, to });

const built = (asked: MonthRange, sums: readonly MonthSums[], unit: TrendUnit = 'month') => {
  const trend = incomeStatementTrend(CHART, asked, unit, sums);
  expect(isOk(trend)).toBe(true);
  return isOk(trend) ? trend.value : undefined;
};

const refusal = (asked: MonthRange, sums: readonly MonthSums[], unit: TrendUnit = 'month') => {
  const trend = incomeStatementTrend(CHART, asked, unit, sums);
  return trend.ok ? undefined : trend.error.code;
};

const HUGE = Number.MAX_SAFE_INTEGER;

describe('incomeStatementTrend', () => {
  it('answers each month of the range in order with its own revenue, expense and Net income, carrying nothing over, an empty month at 0', () => {
    const trend = built(range('2026-05', '2026-07'), [
      moved('2026-05', SALES, 0, 1000),
      moved('2026-05', CASH, 1000, 400),
      moved('2026-07', EXPENSES, 400, 0),
    ]);

    expect(trend?.unit).toBe('month');
    expect(trend?.periods).toEqual([
      { from: '2026-05', to: '2026-05', partial: false, revenue: 1000, expense: 0, netIncome: 1000 },
      { from: '2026-06', to: '2026-06', partial: false, revenue: 0, expense: 0, netIncome: 0 },
      { from: '2026-07', to: '2026-07', partial: false, revenue: 0, expense: 400, netIncome: -400 },
    ]);
  });

  const SPANNING = [
    moved('2025-02', SALES, 0, 1000),
    moved('2025-03', EXPENSES, 300, 0),
    moved('2025-12', SALES, 0, 2000),
    moved('2026-01', EXPENSES, 500, 0),
    moved('2026-07', SALES, 0, 4000),
    moved('2026-08', EXPENSES, 700, 0),
  ];

  const period = (from: string, to: string, partial: boolean, revenue: number, expense: number) => ({
    from,
    to,
    partial,
    revenue,
    expense,
    netIncome: revenue - expense,
  });

  it('sums calendar quarters from the months in the range, marking those the range cuts and keeping empty ones', () => {
    const trend = built(range('2025-02', '2026-08'), SPANNING, 'quarter');

    expect(trend?.unit).toBe('quarter');
    expect(trend?.periods).toEqual([
      period('2025-02', '2025-03', true, 1000, 300),
      period('2025-04', '2025-06', false, 0, 0),
      period('2025-07', '2025-09', false, 0, 0),
      period('2025-10', '2025-12', false, 2000, 0),
      period('2026-01', '2026-03', false, 0, 500),
      period('2026-04', '2026-06', false, 0, 0),
      period('2026-07', '2026-08', true, 4000, 700),
    ]);
    expect(trend?.total).toEqual({ revenue: 7000, expense: 1500, netIncome: 5500 });
  });

  it('sums calendar years from the months in the range, marking those the range cuts', () => {
    const trend = built(range('2025-02', '2026-08'), SPANNING, 'year');

    expect(trend?.periods).toEqual([
      period('2025-02', '2025-12', true, 3000, 300),
      period('2026-01', '2026-08', true, 4000, 1200),
    ]);
    expect(trend?.total).toEqual({ revenue: 7000, expense: 1500, netIncome: 5500 });
  });

  it('leaves a year the range holds whole unmarked', () => {
    expect(built(range('2025-01', '2025-12'), SPANNING, 'year')?.periods).toEqual([
      period('2025-01', '2025-12', false, 3000, 300),
    ]);
  });

  it.each(['quarter', 'year'] as const)(
    "gives each %s the totals of the Income statement over the days it counted",
    (unit) => {
      const trend = built(range('2025-02', '2026-08'), SPANNING, unit);

      for (const { from, to, revenue, expense, netIncome } of trend?.periods ?? []) {
        const statement = incomeStatement(
          CHART,
          daysOfRange({ from, to }),
          [SALES, EXPENSES].map((of) => {
            const counted = SPANNING.filter((named) => named.account === of.id && named.month >= from && named.month <= to);
            const sum = (side: 'debit' | 'credit') => counted.reduce((held, named) => held + named[side], 0) as Money;
            return { account: of.id, debit: sum('debit'), credit: sum('credit') };
          }),
        );
        expect(statement.ok && [statement.value.revenue.total, statement.value.expense.total, statement.value.netIncome]).toEqual([
          revenue,
          expense,
          netIncome,
        ]);
      }
    },
  );

  it('refuses a period whose own sum is past what an amount can hold, though the range total is within it', () => {
    const sums = [
      moved('2026-03', SALES, HUGE, 0),
      moved('2026-04', SALES, 0, HUGE),
      moved('2026-05', SALES, 0, HUGE),
    ];

    expect(refusal(range('2026-03', '2026-05'), sums)).toBeUndefined();
    expect(refusal(range('2026-03', '2026-05'), sums, 'quarter')).toBe('INVALID_AMOUNT');
  });

  it("totals the range's months", () => {
    const trend = built(range('2026-05', '2026-06'), [
      moved('2026-05', SALES, 0, 3000),
      moved('2026-05', EXPENSES, 1000, 0),
      moved('2026-06', SALES, 700, 0),
      moved('2026-06', EXPENSES, 0, 500),
    ]);

    expect(trend?.total).toEqual({ revenue: 2300, expense: 500, netIncome: 1800 });
  });

  it("gives each month the totals of the Income statement over that month's days, an ended Account with Entries included", () => {
    const sums = [
      moved('2026-02', SALES, 0, 100),
      moved('2026-02', OLD_JOB, 0, 20),
      moved('2026-04', OLD_JOB, 0, 3),
      moved('2026-04', EXPENSES, 50, 8),
    ];

    const trend = built(range('2026-02', '2026-04'), sums);

    for (const [month, from, to] of [
      ['2026-02', '2026-02-01', '2026-02-28'],
      ['2026-03', '2026-03-01', '2026-03-31'],
      ['2026-04', '2026-04-01', '2026-04-30'],
    ] as const) {
      const statement = incomeStatement(CHART, { from, to }, sums.filter((named) => named.month === month));
      expect(trend?.periods.find((one) => one.from === month)).toEqual(
        statement.ok
          ? {
              from: month,
              to: month,
              partial: false,
              revenue: statement.value.revenue.total,
              expense: statement.value.expense.total,
              netIncome: statement.value.netIncome,
            }
          : statement.error,
      );
    }
    expect(trend?.periods.map(({ revenue }) => revenue)).toEqual([120, 0, 3]);
  });

  it.each([
    { what: 'a revenue line', sums: [moved('2026-05', SALES, 0, 1)] },
    { what: 'an expense line', sums: [moved('2026-05', EXPENSES, 1, 0)] },
    { what: 'revenue lines that sum to 0', sums: [moved('2026-05', SALES, 5, 5)] },
  ])('says the range holds revenue or expense when it has $what', ({ sums }) => {
    expect(built(range('2026-05', '2026-05'), sums)?.recorded).toBe(true);
  });

  it.each([
    { what: 'no line', sums: [] },
    { what: 'only lines on other Account types', sums: [moved('2026-05', CASH, 5, 5)] },
  ])('says the range holds none when it has $what', ({ sums }) => {
    expect(built(range('2026-05', '2026-05'), sums)?.recorded).toBe(false);
  });

  it.each([
    { where: 'revenue across months', sums: [moved('2026-05', SALES, 0, HUGE), moved('2026-06', SALES, 0, 1)] },
    { where: 'expense across months', sums: [moved('2026-05', EXPENSES, HUGE, 0), moved('2026-06', EXPENSES, 1, 0)] },
    { where: 'revenue within a month', sums: [moved('2026-05', SALES, 0, HUGE), moved('2026-05', OLD_JOB, 0, 1)] },
    { where: "a month's Net income", sums: [moved('2026-05', SALES, 0, HUGE), moved('2026-05', EXPENSES, 0, 1)] },
    {
      where: "the range's Net income",
      sums: [moved('2026-05', SALES, 0, HUGE), moved('2026-06', EXPENSES, 0, 1)],
    },
  ])('refuses a sum past what an amount can hold, in $where', ({ sums }) => {
    expect(refusal(range('2026-05', '2026-06'), sums)).toBe('INVALID_AMOUNT');
  });
});
