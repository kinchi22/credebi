import { credit, debit, instant } from './edge-book';
import { total } from './edge-catalog';
import { type SharedCase } from './edge-spec';

export const MULTI_LINE_ENTRIES: SharedCase = {
  id: 'multi-line-entries',
  purpose:
    'Entries of four lines: several debit lines against several credit lines, and against one, and the second corrected so that two of its four lines change.',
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
    const pay = book.entry('2024-07-20', text('splitPay'), [
      debit(wallet, 770),
      debit(deductions, 200),
      debit(card, 30),
      credit(income, 1000),
    ]);
    book.correct(
      pay,
      {
        lines: [debit(wallet, 700), debit(deductions, 270), debit(card, 30), credit(income, 1000)],
      },
      instant('2024-07-21'),
    );
    return [
      {
        kind: 'income',
        from: '2024-07-01',
        to: '2024-07-31',
        accounts: [total(spending, 70), total(tips, 10), total(deductions, 270), total(income, 1000)],
        revenue: 1000,
        expense: 350,
        netIncome: 650,
      },
      { kind: 'balances', on: '2024-07-19', accounts: [total(card, 30)] },
      { kind: 'balances', on: '2024-07-31', accounts: [total(card, 0)] },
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
    book.correct(first, { lines: [debit(spending, 80), credit(wallet, 80)] }, instant('2024-08-06'));
    const second = book.move('2024-08-10', moved, spending, wallet, 50);
    book.correct(
      second,
      { date: '2024-08-12', lines: [debit(spending, 55), credit(wallet, 55)] },
      instant('2024-08-11'),
    );
    const third = book.move('2024-08-15', chain, spending, wallet, 20);
    const again = book.correct(
      third,
      { lines: [debit(spending, 25), credit(wallet, 25)] },
      instant('2024-08-16'),
    );
    book.correct(again, { lines: [debit(spending, 30), credit(wallet, 30)] }, instant('2024-08-17'));
    return [
      { kind: 'income', from: '2024-08-01', to: '2024-08-31', accounts: [total(spending, 165)], expense: 165 },
      { kind: 'income', from: '2024-08-10', to: '2024-08-10', accounts: [total(spending, 0)] },
      { kind: 'income', from: '2024-08-12', to: '2024-08-12', accounts: [total(spending, 55)] },
      {
        kind: 'search',
        from: '2024-08-01',
        to: '2024-08-31',
        account: spending,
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
        accounts: [total(spending, 25), total(income, 0)],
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
    'Entries titled alike on one day, two of them identical, and where the script has letter case one that differs only in it; a fifth on the day before; and one with a Title that only starts like the others. A Title is matched whole and ignoring case, so the search finds them all but the last.',
  build: ({ book, text, common: { wallet, spending } }) => {
    const coffee = text('coffee');
    const lower = text('coffeeLower');
    const nearMiss = text('coffeeNearMiss');
    const day = '2025-05-10';
    book.move(day, coffee, spending, wallet, 3, { enteredAt: instant(day, '08:00') });
    book.move(day, coffee, spending, wallet, 4, { enteredAt: instant(day, '09:00') });
    book.move(day, coffee, spending, wallet, 4, { enteredAt: instant(day, '09:00') });
    book.move(day, lower, spending, wallet, 5, { enteredAt: instant(day, '10:00') });
    book.move(day, nearMiss, spending, wallet, 9, { enteredAt: instant(day, '11:00') });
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
      { kind: 'search', title: nearMiss, entries: [{ date: day, title: nearMiss, total: 9 }] },
      { kind: 'income', from: '2025-05-01', to: '2025-05-31', accounts: [total(spending, 31)] },
    ];
  },
};

export const CORRECTED_ENTRY_ORDERING: SharedCase = {
  id: 'corrected-entry-ordering',
  purpose:
    'Entry search orders a day by Entered at, so an Entry corrected on a day that holds a later-entered one stays below it, and an Entry corrected onto another day lands among that day by its Entered at, not at the top.',
  build: ({ book, text, common: { wallet } }) => {
    const spending = book.account('expense', text('correctedOrderSpending'));
    const early = text('correctedOrderEarly');
    const late = text('correctedOrderLate');
    const moved = text('correctedOrderMoved');
    const earlyEntry = book.move('2025-06-10', early, spending, wallet, 1, { enteredAt: instant('2025-06-10', '09:00') });
    book.move('2025-06-10', late, spending, wallet, 2, { enteredAt: instant('2025-06-10', '15:00') });
    const movedEntry = book.move('2025-06-09', moved, spending, wallet, 3, { enteredAt: instant('2025-06-09', '07:00') });
    book.correct(earlyEntry, { lines: [debit(spending, 4), credit(wallet, 4)] }, instant('2025-06-12'));
    book.correct(
      movedEntry,
      { date: '2025-06-10', lines: [debit(spending, 5), credit(wallet, 5)] },
      instant('2025-06-13'),
    );
    return [
      {
        kind: 'search',
        from: '2025-06-01',
        to: '2025-06-30',
        account: spending,
        entries: [
          { date: '2025-06-10', title: late, total: 2 },
          { date: '2025-06-10', title: early, total: 4 },
          { date: '2025-06-10', title: moved, total: 5 },
        ],
      },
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
        account: spending,
        entries: [
          { date: '2025-05-20', title: first, total: 1 },
          { date: '2025-05-12', title: middle, total: 3 },
          { date: '2025-05-05', title: last, total: 2 },
        ],
      },
    ];
  },
};
