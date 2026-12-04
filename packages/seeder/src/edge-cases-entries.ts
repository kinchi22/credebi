import { credit, debit, instant } from './edge-book';
import { type SharedCase } from './edge-spec';

export const MULTI_LINE_ENTRIES: SharedCase = {
  id: 'multi-line-entries',
  purpose: 'Entries of three and four lines: several debit lines against several credit lines, and against one.',
  build: ({ book, text, common: { wallet, income, spending } }) => {
    const tips = book.account('expense', text('tips'));
    const card = book.account('liability', text('splitCard'));
    const deductions = book.account('expense', text('deductions'));
    const dinner = text('splitDinner');
    book.entry(
      '2024-07-05',
      dinner,
      [debit(spending, 70), debit(tips, 10), credit(wallet, 50), credit(card, 30)],
      { memo: text('splitMemo') },
    );
    book.entry('2024-07-20', text('splitPay'), [
      debit(wallet, 770),
      debit(deductions, 200),
      debit(card, 30),
      credit(income, 1000),
    ]);
    return [
      {
        kind: 'income',
        from: '2024-07-01',
        to: '2024-07-31',
        accounts: { [spending.name]: 70, [tips.name]: 10, [deductions.name]: 200, [income.name]: 1000 },
        revenue: 1000,
        expense: 280,
        netIncome: 720,
      },
      { kind: 'balances', on: '2024-07-19', accounts: { [card.name]: 30 } },
      { kind: 'balances', on: '2024-07-31', accounts: { [card.name]: 0 } },
      {
        kind: 'search',
        title: dinner,
        entries: [{ date: '2024-07-05', title: dinner, total: 80 }],
      },
    ];
  },
};

export const CORRECTIONS: SharedCase = {
  id: 'corrections',
  purpose:
    'Corrections: an amount changed, an Entry moved to another day, and a replacement corrected again. Only the last replacement is shown, and it keeps the Entered at of the first Entry.',
  build: ({ book, text, common: { wallet, spending } }) => {
    const corrected = text('correctedBill');
    const moved = text('movedBill');
    const chain = text('chainBill');
    const first = book.move('2024-08-05', corrected, spending, wallet, 100, { memo: text('correctedMemo') });
    book.correct(first, { amount: 80 }, instant('2024-08-06'));
    const second = book.move('2024-08-10', moved, spending, wallet, 50);
    book.correct(second, { date: '2024-08-12', amount: 55 }, instant('2024-08-11'));
    const third = book.move('2024-08-15', chain, spending, wallet, 20);
    const again = book.correct(third, { amount: 25 }, instant('2024-08-16'));
    book.correct(again, { amount: 30 }, instant('2024-08-17'));
    return [
      { kind: 'income', from: '2024-08-01', to: '2024-08-31', accounts: { [spending.name]: 165 }, expense: 165 },
      { kind: 'income', from: '2024-08-10', to: '2024-08-10', accounts: { [spending.name]: 0 } },
      { kind: 'income', from: '2024-08-12', to: '2024-08-12', accounts: { [spending.name]: 55 } },
      {
        kind: 'search',
        from: '2024-08-01',
        to: '2024-08-31',
        account: spending.name,
        entries: [
          { date: '2024-08-15', title: chain, total: 30 },
          { date: '2024-08-12', title: moved, total: 55 },
          { date: '2024-08-05', title: corrected, total: 80 },
        ],
      },
    ];
  },
};

export const DELETIONS_BY_REVERSAL: SharedCase = {
  id: 'deletions-by-reversal',
  purpose: 'Entries deleted by a Reversal, one the next day and one the same day: the pair is shown nowhere and counts for nothing.',
  build: ({ book, text, common: { wallet, income, spending } }) => {
    const kept = text('keptBill');
    const mistake = book.move('2024-09-05', text('deletedBill'), spending, wallet, 45);
    book.reverse(mistake, instant('2024-09-06'));
    book.move('2024-09-07', kept, spending, wallet, 25);
    const pay = book.move('2024-09-10', text('deletedPay'), wallet, income, 300);
    book.reverse(pay, instant('2024-09-10', '18:00'));
    return [
      {
        kind: 'income',
        from: '2024-09-01',
        to: '2024-09-30',
        accounts: { [spending.name]: 25, [income.name]: 0 },
        revenue: 0,
        expense: 25,
        netIncome: -25,
      },
      {
        kind: 'search',
        from: '2024-09-01',
        to: '2024-09-30',
        entries: [{ date: '2024-09-07', title: kept, total: 25 }],
      },
      { kind: 'search', title: text('deletedPay'), entries: [] },
    ];
  },
};

export const DUPLICATE_TITLES_AND_DAYS: SharedCase = {
  id: 'duplicate-titles-and-days',
  purpose:
    'Four Entries titled alike on one day, two of them identical and one differing only in letter case, and a fifth on the day before. A Title is matched whole and ignoring case.',
  build: ({ book, text, common: { wallet, spending } }) => {
    const coffee = text('coffee');
    const lower = text('coffeeLower');
    const day = '2025-05-10';
    book.move(day, coffee, spending, wallet, 3, { enteredAt: instant(day, '08:00') });
    book.move(day, coffee, spending, wallet, 4, { enteredAt: instant(day, '09:00') });
    book.move(day, coffee, spending, wallet, 4, { enteredAt: instant(day, '09:00') });
    book.move(day, lower, spending, wallet, 5, { enteredAt: instant(day, '10:00') });
    book.move('2025-05-09', coffee, spending, wallet, 6, { enteredAt: instant('2025-05-09', '12:00') });
    return [
      {
        kind: 'search',
        from: '2025-05-01',
        to: '2025-05-31',
        title: coffee,
        entries: [
          { date: day, title: lower, total: 5 },
          { date: day, title: coffee, total: 4 },
          { date: day, title: coffee, total: 4 },
          { date: day, title: coffee, total: 3 },
          { date: '2025-05-09', title: coffee, total: 6 },
        ],
      },
      { kind: 'income', from: '2025-05-01', to: '2025-05-31', accounts: { [spending.name]: 22 } },
    ];
  },
};

export const ORDERING: SharedCase = {
  id: 'ordering',
  purpose: 'Entry search lists the latest day first whatever order the Entries were entered in.',
  build: ({ book, text, common: { wallet } }) => {
    const spending = book.account('expense', text('orderedSpending'));
    const first = text('orderFirst');
    const middle = text('orderMiddle');
    const last = text('orderLast');
    book.move('2025-05-20', first, spending, wallet, 1, { enteredAt: instant('2025-05-01') });
    book.move('2025-05-05', last, spending, wallet, 2, { enteredAt: instant('2025-05-25') });
    book.move('2025-05-12', middle, spending, wallet, 3, { enteredAt: instant('2025-05-12') });
    return [
      {
        kind: 'search',
        from: '2025-05-01',
        to: '2025-05-31',
        account: spending.name,
        entries: [
          { date: '2025-05-20', title: first, total: 1 },
          { date: '2025-05-12', title: middle, total: 3 },
          { date: '2025-05-05', title: last, total: 2 },
        ],
      },
    ];
  },
};
