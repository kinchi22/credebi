import { describe, expect, it } from 'vitest';
import { type AccountId, type AccountOutput, type PostedEntry } from '@repo/contracts';
import { changeOf, inputHeld, namedAccounts, tooLong } from './entries-change-input';

const set = (text: string) => ({ clears: false, text });

describe('changeOf', () => {
  it('leaves both unchanged while nothing is opened', () => {
    expect(changeOf({})).toStrictEqual({ entryDate: undefined, title: undefined, memo: undefined, accountReplacement: undefined });
  });

  it('moves to the day entered, and leaves the day unchanged while its field has no value', () => {
    expect(changeOf({ entryDate: '2026-08-20' }).entryDate).toBe('2026-08-20');
    expect(changeOf({ entryDate: '' }).entryDate).toBeUndefined();
  });

  it('leaves the day unchanged while its field holds only part of one, keeping the other changes', () => {
    const change = changeOf({ entryDate: '2026-08-20', title: set('Grocer') }, true);

    expect(change).toStrictEqual({ entryDate: undefined, title: 'Grocer', memo: undefined, accountReplacement: undefined });
  });

  it('sets the text typed for the Title and for the memo', () => {
    expect(changeOf({ title: set('Grocer'), memo: set('Paper') })).toStrictEqual({ entryDate: undefined, title: 'Grocer', memo: 'Paper', accountReplacement: undefined });
  });

  it.each(['', '   '])('leaves a change unchanged while its field holds %j', (text) => {
    expect(changeOf({ title: set(text), memo: set(text) })).toStrictEqual({ entryDate: undefined, title: undefined, memo: undefined, accountReplacement: undefined });
  });

  it('clears by the explicit choice, whatever the field still holds', () => {
    expect(changeOf({ title: { clears: true, text: 'Grocer' }, memo: { clears: true, text: '' } })).toStrictEqual({
      entryDate: undefined,
      title: '',
      memo: '',
      accountReplacement: undefined,
    });
  });
});

const FOOD = 'food' as AccountId;
const CASH = 'cash' as AccountId;
const CAFE = 'cafe' as AccountId;

describe('changeOf an Account replacement', () => {
  it('replaces once both Accounts are chosen', () => {
    expect(changeOf({ accountReplacement: { from: FOOD, to: CAFE } }).accountReplacement).toStrictEqual({
      from: FOOD,
      to: CAFE,
    });
  });

  it.each([
    ['nothing is chosen', {}],
    ['only the Account to replace is chosen', { from: FOOD }],
    ['only the new Account is chosen', { to: CAFE }],
    ['both are the same', { from: FOOD, to: FOOD }],
  ])('leaves Accounts alone while %s', (_case, accountReplacement) => {
    expect(changeOf({ accountReplacement }).accountReplacement).toBeUndefined();
  });
});

describe('inputHeld', () => {
  const held = (input: Parameters<typeof inputHeld>[0], partDay = false): string =>
    JSON.stringify(inputHeld(input, partDay));

  it.each([
    ['only the Account to replace', { from: FOOD }],
    ['only the new Account', { to: CAFE }],
  ])('differs from the dialog as opened once %s is chosen', (_case, accountReplacement) => {
    expect(held({ accountReplacement })).not.toBe(held({}));
  });

  it('is as opened while a row is open with nothing chosen', () => {
    expect(held({ accountReplacement: {}, title: set(''), entryDate: '' })).toBe(held({}));
  });

  it('differs for a day typed in part, and for a text set', () => {
    expect(held({}, true)).not.toBe(held({}));
    expect(held({ memo: set('Paper') })).not.toBe(held({}));
  });
});

describe('namedAccounts', () => {
  const entry = (...accounts: AccountId[]): PostedEntry =>
    ({ lines: accounts.map((account) => ({ account })) }) as PostedEntry;

  it('gives the Accounts the Entries name, in the chart\'s order, each with its number of Entries', () => {
    const chart = [{ id: CASH }, { id: CAFE }, { id: FOOD }] as AccountOutput[];

    expect(namedAccounts([entry(FOOD, CASH), entry(FOOD, FOOD), entry(CASH, FOOD)], chart)).toStrictEqual([
      { account: { id: CASH }, entries: 2 },
      { account: { id: FOOD }, entries: 3 },
    ]);
  });
});

describe('tooLong', () => {
  it.each([
    ['title', 40],
    ['memo', 200],
  ] as const)('refuses a %s only past %i characters, surrounding space aside', (part, limit) => {
    expect(tooLong(part, { [part]: ` ${'x'.repeat(limit)} ` })).toBe(false);
    expect(tooLong(part, { [part]: 'x'.repeat(limit + 1) })).toBe(true);
  });

  it('refuses nothing that is unchanged or cleared', () => {
    expect(tooLong('title', {})).toBe(false);
    expect(tooLong('memo', { memo: '' })).toBe(false);
  });

  it('judges each field by its own text', () => {
    const change = { title: 'x'.repeat(41), memo: 'Paper' };

    expect(tooLong('title', change)).toBe(true);
    expect(tooLong('memo', change)).toBe(false);
  });
});
