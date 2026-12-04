import { daysAfter } from '@repo/core/entries';
import { instant } from './edge-book';
import { type OwnCase, type SharedCase } from './edge-spec';

export const LEAP_DAY: SharedCase = {
  id: 'leap-day',
  purpose:
    'An Entry on 29 February 2024 belongs to February, so a range that ends on it holds it and a range of February holds all of it.',
  build: ({ book, text, common: { wallet, income, spending } }) => {
    book.move('2024-02-27', text('leapPay'), wallet, income, 100);
    book.move('2024-02-28', text('leapLunchBefore'), spending, wallet, 10);
    const lunch = text('leapLunch');
    book.move('2024-02-29', lunch, spending, wallet, 20, { memo: text('leapMemo') });
    book.move('2024-02-29', text('leapBonus'), wallet, income, 500);
    book.move('2024-03-01', text('leapLunchAfter'), spending, wallet, 40);
    return [
      {
        kind: 'income',
        from: '2024-02-29',
        to: '2024-02-29',
        accounts: { [spending.name]: 20, [income.name]: 500 },
        revenue: 500,
        expense: 20,
        netIncome: 480,
      },
      {
        kind: 'income',
        from: '2024-02-01',
        to: '2024-02-29',
        accounts: { [spending.name]: 30, [income.name]: 600 },
        revenue: 600,
        expense: 30,
        netIncome: 570,
      },
      {
        kind: 'income',
        from: '2024-03-01',
        to: '2024-03-31',
        accounts: { [spending.name]: 40, [income.name]: 0 },
        revenue: 0,
        expense: 40,
        netIncome: -40,
      },
      {
        kind: 'search',
        from: '2024-02-29',
        to: '2024-02-29',
        account: spending.name,
        entries: [{ date: '2024-02-29', title: lunch, total: 20 }],
      },
    ];
  },
};

export const NON_LEAP_FEBRUARY: SharedCase = {
  id: 'non-leap-february',
  purpose: 'February 2025 ends on the 28th, and the next day is 1 March.',
  build: ({ book, text, common: { wallet, spending } }) => {
    const before = text('nonLeapBefore');
    const after = text('nonLeapAfter');
    book.move('2025-02-28', before, spending, wallet, 15);
    book.move('2025-03-01', after, spending, wallet, 25);
    return [
      { kind: 'income', from: '2025-02-01', to: '2025-02-28', accounts: { [spending.name]: 15 }, expense: 15 },
      { kind: 'income', from: '2025-03-01', to: '2025-03-31', accounts: { [spending.name]: 25 }, expense: 25 },
      { kind: 'income', from: '2025-02-28', to: '2025-03-01', accounts: { [spending.name]: 40 }, expense: 40 },
      {
        kind: 'search',
        from: '2025-02-28',
        to: '2025-03-01',
        account: spending.name,
        entries: [
          { date: '2025-03-01', title: after, total: 25 },
          { date: '2025-02-28', title: before, total: 15 },
        ],
      },
    ];
  },
};

export const MONTH_BOUNDARY: SharedCase = {
  id: 'month-boundary',
  purpose: 'The last day of April and the first day of May fall in different months and meet in a range across both.',
  build: ({ book, text, common: { wallet, spending } }) => {
    book.move('2024-04-30', text('monthEnd'), spending, wallet, 30);
    book.move('2024-05-01', text('monthStart'), spending, wallet, 50);
    return [
      { kind: 'income', from: '2024-04-01', to: '2024-04-30', accounts: { [spending.name]: 30 }, expense: 30 },
      { kind: 'income', from: '2024-05-01', to: '2024-05-31', accounts: { [spending.name]: 50 }, expense: 50 },
      { kind: 'income', from: '2024-04-30', to: '2024-05-01', accounts: { [spending.name]: 80 }, expense: 80 },
    ];
  },
};

export const YEAR_BOUNDARY: SharedCase = {
  id: 'year-boundary',
  purpose: 'The last day of 2024 and the first day of 2025 fall in different years and meet in a range across both.',
  build: ({ book, text, common: { wallet, spending } }) => {
    book.move('2024-12-31', text('yearEnd'), spending, wallet, 60);
    book.move('2025-01-01', text('yearStart'), spending, wallet, 70);
    return [
      { kind: 'income', from: '2024-12-01', to: '2024-12-31', accounts: { [spending.name]: 60 }, expense: 60 },
      { kind: 'income', from: '2025-01-01', to: '2025-01-31', accounts: { [spending.name]: 70 }, expense: 70 },
      { kind: 'income', from: '2024-12-31', to: '2025-01-01', accounts: { [spending.name]: 130 }, expense: 130 },
    ];
  },
};

const BACKDATED_BY_DAYS = 400;
export const BACKDATE_SPAN_DAYS = BACKDATED_BY_DAYS;

export const FUTURE_AND_BACKDATED: OwnCase = {
  id: 'future-and-backdated',
  part: 'future-and-backdated',
  purpose:
    'Entries dated after the reference date, entered before it, and Entries dated more than a year before it, entered the day before it. Days are counted from the reference date, so the Case has a Seed User of its own.',
  build: ({ book, text, referenceDate }) => {
    const wallet = book.account('asset', text('scheduleWallet'));
    const spending = book.account('expense', text('scheduleSpending'));
    const at = (days: number): string => daysAfter(referenceDate, days);
    const late = instant(at(-1));
    const opened = at(-BACKDATED_BY_DAYS);
    const billed = at(-BACKDATED_BY_DAYS + 10);
    const backdated = text('backdatedBill');
    const next = text('futureBill');
    const later = text('laterBill');
    book.move(opened, text('backdatedOpening'), wallet, book.equity, 100, { enteredAt: late });
    book.move(billed, backdated, spending, wallet, 35, { enteredAt: instant(at(-1), '10:00') });
    book.move(at(1), next, spending, wallet, 15, { memo: text('scheduledMemo') });
    book.move(at(120), later, spending, wallet, 25);
    return [
      { kind: 'balances', on: opened, accounts: { [wallet.name]: 100 } },
      { kind: 'balances', on: billed, accounts: { [wallet.name]: 65 } },
      { kind: 'balances', on: referenceDate, accounts: { [wallet.name]: 65 } },
      { kind: 'balances', on: at(1), accounts: { [wallet.name]: 50 } },
      { kind: 'balances', on: at(120), accounts: { [wallet.name]: 25 } },
      { kind: 'income', from: billed, to: billed, accounts: { [spending.name]: 35 } },
      { kind: 'income', from: at(1), to: at(120), accounts: { [spending.name]: 40 } },
      {
        kind: 'search',
        from: at(1),
        account: spending.name,
        entries: [
          { date: at(120), title: later, total: 25 },
          { date: at(1), title: next, total: 15 },
        ],
      },
      {
        kind: 'search',
        to: referenceDate,
        account: spending.name,
        entries: [{ date: billed, title: backdated, total: 35 }],
      },
    ];
  },
};
