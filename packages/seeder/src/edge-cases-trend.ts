import { type IncomeTrendAmounts, type IncomeTrendPeriodExpectation } from './edge-catalog';
import { type OwnCase } from './edge-spec';

const amounts = (revenue: number, expense: number): IncomeTrendAmounts => ({
  revenue,
  expense,
  netIncome: revenue - expense,
});

const period = (
  from: string,
  to: string,
  partial: boolean,
  revenue: number,
  expense: number,
): IncomeTrendPeriodExpectation => ({ from, to, partial, ...amounts(revenue, expense) });

const month = (of: string, revenue: number, expense: number): IncomeTrendPeriodExpectation =>
  period(of, of, false, revenue, expense);

export const INCOME_STATEMENT_TREND: OwnCase = {
  id: 'income-statement-trend',
  part: 'income-statement-trend',
  purpose:
    'Ten months from February 2025, which cut the first and last quarter and leave out an Entry of each. May holds nothing, a refund takes the expense of August below 0 and the second quarter has a negative Net income. Held in a Seed User of its own, because a trend sums every Account.',
  build: ({ book, text }) => {
    const wallet = book.account('asset', text('wallet'));
    const pay = book.account('revenue', text('trendPayAccount'));
    const costs = book.account('expense', text('trendCostAccount'));
    const earned = (day: string, amount: number): void => {
      book.move(day, text('trendPay'), wallet, pay, amount);
    };
    const spent = (day: string, amount: number): void => {
      book.move(day, text('trendBill'), costs, wallet, amount);
    };
    earned('2025-01-31', 1000);
    earned('2025-02-05', 300);
    spent('2025-02-12', 100);
    earned('2025-03-05', 300);
    spent('2025-03-31', 150);
    earned('2025-04-05', 300);
    spent('2025-04-15', 500);
    spent('2025-06-10', 250);
    earned('2025-07-05', 300);
    spent('2025-07-12', 200);
    book.move('2025-08-03', text('refund'), wallet, costs, 90);
    spent('2025-08-20', 30);
    earned('2025-09-05', 300);
    spent('2025-09-15', 80);
    earned('2025-10-05', 300);
    spent('2025-11-20', 40);
    spent('2025-12-01', 700);
    const range = { kind: 'income-trend', from: '2025-02', to: '2025-11', total: amounts(1800, 1260) } as const;
    return [
      {
        ...range,
        unit: 'quarter',
        periods: [
          period('2025-02', '2025-03', true, 600, 250),
          period('2025-04', '2025-06', false, 300, 750),
          period('2025-07', '2025-09', false, 600, 220),
          period('2025-10', '2025-11', true, 300, 40),
        ],
      },
      {
        ...range,
        unit: 'month',
        periods: [
          month('2025-02', 300, 100),
          month('2025-03', 300, 150),
          month('2025-04', 300, 500),
          month('2025-05', 0, 0),
          month('2025-06', 0, 250),
          month('2025-07', 300, 200),
          month('2025-08', 0, -60),
          month('2025-09', 300, 80),
          month('2025-10', 300, 0),
          month('2025-11', 0, 40),
        ],
      },
    ];
  },
};
