import { describe, expect, it } from 'vitest';
import { createBook, credit, debit, instant } from './edge-book';

function bookWithAccounts() {
  const book = createBook({
    seed: 1,
    startsOn: '2026-01-01',
    referenceDate: '2026-12-04',
    language: 'en',
  });
  const wallet = book.account('asset', 'Wallet');
  const spending = book.account('expense', 'Spending');
  const tips = book.account('expense', 'Tips');
  return { book, wallet, spending, tips };
}

const AT = instant('2026-03-02');

describe('reversing and correcting in a book', () => {
  it('refuses to reverse an Entry twice', () => {
    const { book, wallet, spending } = bookWithAccounts();
    const entry = book.move('2026-03-01', 'Lunch', spending, wallet, 10);
    book.reverse(entry, AT);

    expect(() => book.reverse(entry, AT)).toThrow(`Entry ${entry.id} is reversed already.`);
  });

  it('refuses to reverse an Entry a Correction replaced', () => {
    const { book, wallet, spending } = bookWithAccounts();
    const entry = book.move('2026-03-01', 'Lunch', spending, wallet, 10);
    book.correct(entry, { lines: [debit(spending, 12), credit(wallet, 12)] }, AT);

    expect(() => book.reverse(entry, AT)).toThrow('reversed already');
  });

  it('refuses to reverse a Reversal', () => {
    const { book, wallet, spending } = bookWithAccounts();
    const reversal = book.reverse(book.move('2026-03-01', 'Lunch', spending, wallet, 10), AT);

    expect(() => book.reverse(reversal, AT)).toThrow('a Reversal is never reversed');
  });

  it('refuses a Correction that changes nothing', () => {
    const { book, wallet, spending } = bookWithAccounts();
    const entry = book.move('2026-03-01', 'Lunch', spending, wallet, 10);

    expect(() => book.correct(entry, { lines: [debit(spending, 10), credit(wallet, 10)] }, AT)).toThrow(
      'A Correction must change the Entry.',
    );
  });

  it('corrects an Entry of several lines line by line, keeping its Entered at', () => {
    const { book, wallet, spending, tips } = bookWithAccounts();
    const entry = book.entry('2026-03-01', 'Dinner', [debit(spending, 70), debit(tips, 10), credit(wallet, 80)]);

    const replacement = book.correct(
      entry,
      { lines: [debit(spending, 60), debit(tips, 15), credit(wallet, 75)] },
      AT,
    );

    expect(replacement.lines.map((line) => [line.side, line.amount])).toEqual([
      ['debit', 60],
      ['debit', 15],
      ['credit', 75],
    ]);
    expect(replacement.total).toBe(75);
    expect(replacement.enteredAt).toEqual(entry.enteredAt);
    expect(replacement.createdAt).toEqual(AT);
  });

  it('leaves a book that refused something unfinished, with the reason', () => {
    const { book, wallet, spending } = bookWithAccounts();
    const entry = book.move('2026-03-01', 'Lunch', spending, wallet, 10);
    book.reverse(entry, AT);
    expect(() => book.reverse(entry, AT)).toThrow();

    expect(() => book.finish()).toThrow('reversed already');
  });
});

describe('removing an Account from a book', () => {
  it('refuses an Account that holds an Entry and keeps it in the chart', () => {
    const { book, wallet, spending } = bookWithAccounts();
    book.move('2026-03-01', 'Lunch', spending, wallet, 10);

    expect(() => {
      book.remove(spending);
    }).toThrow('holds Entries');
    expect(book.take().accounts).toContain(spending);
  });

  it('takes an Account out of the chart and leaves its line in each template without an Account', () => {
    const { book, wallet, spending } = bookWithAccounts();
    book.template('Lunch', '', [
      { account: spending, side: 'debit', amount: 10 },
      { account: wallet, side: 'credit', amount: 10 },
    ]);

    book.remove(spending);

    const taken = book.take();
    expect(taken.accounts).not.toContain(spending);
    expect(taken.templates[0]?.lines.map((line) => line.account?.name ?? null)).toEqual([null, 'Wallet']);
  });
});
