import { type SharedCase } from './edge-spec';

const WEEK = { from: '2026-02-01', to: '2026-02-07' } as const;

const week = (...amounts: readonly [number, number, number, number, number, number, number]) =>
  Object.fromEntries(amounts.map((amount, index) => [`2026-02-0${String(index + 1)}`, amount]));

export const ACCOUNT_TREND_CARRIED_BALANCE: SharedCase = {
  id: 'account-trend-carried-balance',
  purpose:
    'An asset whose balance is carried from before the range over days with no Entry, and the same asset narrowed by a Title, which shows the change of each day instead.',
  build: ({ book, text }) => {
    const account = book.account('asset', text('dailyBalanceAccount'));
    const spending = book.account('expense', text('dailyGroceryAccount'));
    const pay = book.account('revenue', text('dailyPayAccount'));
    const groceries = text('dailyGroceries');
    book.move('2026-01-20', text('dailyOpening'), account, book.equity, 500);
    book.move('2026-02-02', groceries, spending, account, 120);
    book.move('2026-02-05', text('dailyPay'), account, pay, 50);
    const searched = { kind: 'account-trend', account, ...WEEK } as const;
    return [
      { ...searched, figure: 'balance', days: week(500, 380, 380, 380, 430, 430, 430), change: -70, balance: 430 },
      { ...searched, title: groceries, figure: 'change', days: week(0, -120, 0, 0, 0, 0, 0), change: -120 },
    ];
  },
};

export const ACCOUNT_TREND_NEGATIVE_DAY: SharedCase = {
  id: 'account-trend-negative-day',
  purpose:
    'An expense whose refund is larger than the spending of its day, so that the day of the Account trend is below zero.',
  build: ({ book, text }) => {
    const purse = book.account('asset', text('dailyPurse'));
    const account = book.account('expense', text('dailySpendingAccount'));
    book.move('2026-02-03', text('dailyPurchase'), account, purse, 40);
    book.move('2026-02-05', text('dailyPurchase'), account, purse, 20);
    book.move('2026-02-05', text('dailyRefund'), purse, account, 90);
    return [
      {
        kind: 'account-trend',
        account,
        ...WEEK,
        figure: 'amount',
        days: week(0, 0, 40, 0, -70, 0, 0),
        change: -30,
      },
    ];
  },
};
