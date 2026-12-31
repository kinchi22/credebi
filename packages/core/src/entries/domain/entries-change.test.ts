import { describe, expect, it } from 'vitest';
import { ok, type AccountId, type Money, type Side } from '@repo/contracts';
import { editedDraft, isGone } from './entries-change';
import { type EntryDraft } from './entry';

const ENTRY: EntryDraft = {
  entryDate: '2026-09-15',
  title: 'Stationers',
  memo: 'Office supplies',
  lines: [
    { account: 'expenses', side: 'debit', amount: 12500 as Money },
    { account: 'cash', side: 'credit', amount: 12500 as Money },
  ],
};

describe('editedDraft', () => {
  it('gives the Entry a new Title and keeps the rest', () => {
    expect(editedDraft(ENTRY, { title: 'Grocer' })).toEqual(ok({ ...ENTRY, title: 'Grocer' }));
  });

  it('gives the Entry a new memo and keeps the rest', () => {
    expect(editedDraft(ENTRY, { memo: 'Printer paper' })).toEqual(ok({ ...ENTRY, memo: 'Printer paper' }));
  });

  it('moves the Entry to a new calendar day and keeps the rest', () => {
    expect(editedDraft(ENTRY, { entryDate: '2026-08-20' })).toEqual(ok({ ...ENTRY, entryDate: '2026-08-20' }));
  });

  it('answers that nothing changes when the day is the Entry\'s own', () => {
    expect(editedDraft(ENTRY, { entryDate: '2026-09-15' })).toStrictEqual(ok(undefined));
  });

  it('changes the Title and the memo together', () => {
    expect(editedDraft(ENTRY, { title: 'Grocer', memo: 'Printer paper' })).toEqual(ok({
      ...ENTRY,
      title: 'Grocer',
      memo: 'Printer paper',
    }));
  });

  it('clears a Title or a memo given as empty', () => {
    expect(editedDraft(ENTRY, { title: '' })).toEqual(ok({ ...ENTRY, title: '' }));
    expect(editedDraft(ENTRY, { memo: '' })).toEqual(ok({ ...ENTRY, memo: '' }));
  });

  it('trims the text it sets', () => {
    expect(editedDraft(ENTRY, { title: '  Grocer ', memo: ' Paper  ' })).toEqual(ok({
      ...ENTRY,
      title: 'Grocer',
      memo: 'Paper',
    }));
  });

  it.each([
    ['nothing is chosen', {}],
    ['the Title and memo are the Entry\'s own', { title: 'Stationers', memo: 'Office supplies' }],
    ['the text differs only in surrounding space', { title: ' Stationers ' }],
  ])('answers that nothing changes when %s', (_case, change) => {
    expect(editedDraft(ENTRY, change)).toStrictEqual(ok(undefined));
  });

  it('answers that nothing changes when clearing what is already empty', () => {
    expect(editedDraft({ ...ENTRY, memo: '' }, { memo: '' })).toStrictEqual(ok(undefined));
  });

  it('carries only the fields of a draft, whatever else the Entry holds', () => {
    const posted = {
      ...ENTRY,
      id: 'entry',
      total: 12500,
      lines: ENTRY.lines.map((line) => ({ ...line, accountName: 'Name' })),
    };

    expect(editedDraft(posted, { memo: 'Paper' })).toStrictEqual(ok({ ...ENTRY, memo: 'Paper' }));
  });
});

const replacing = (from: string, to: string) => ({
  accountReplacement: { from: from as AccountId, to: to as AccountId },
});

const line = (account: string, side: Side, amount: number) => ({ account, side, amount: amount as Money });

const linesAfter = (lines: EntryDraft['lines'], from: string, to: string) => {
  const edited = editedDraft({ ...ENTRY, lines }, replacing(from, to));
  return edited.ok ? edited.value?.lines : edited.error.code;
};

describe('editedDraft replacing an Account', () => {
  it('names the new Account on the lines that named the old one, keeping Sides and amounts', () => {
    expect(editedDraft(ENTRY, replacing('expenses', 'cafe'))).toStrictEqual(
      ok({ ...ENTRY, lines: [line('cafe', 'debit', 12500), line('cash', 'credit', 12500)] }),
    );
  });

  it('replaces the Account on every line that names it', () => {
    const lines = [line('food', 'debit', 300), line('food', 'debit', 700), line('cash', 'credit', 1000)];

    expect(linesAfter(lines, 'food', 'cafe')).toStrictEqual([
      line('cafe', 'debit', 300),
      line('cafe', 'debit', 700),
      line('cash', 'credit', 1000),
    ]);
  });

  it('replaces the Account on both Sides of an Entry that had it on both', () => {
    const lines = [line('food', 'debit', 300), line('food', 'credit', 100), line('cash', 'credit', 200)];

    expect(linesAfter(lines, 'food', 'cafe')).toStrictEqual([
      line('cafe', 'debit', 300),
      line('cafe', 'credit', 100),
      line('cash', 'credit', 200),
    ]);
  });

  it('does not refuse when the replaced Account stood on both Sides and the new one on one of them', () => {
    const lines = [line('food', 'debit', 300), line('food', 'credit', 100), line('cafe', 'credit', 200)];

    expect(linesAfter(lines, 'food', 'cafe')).toStrictEqual([
      line('cafe', 'debit', 300),
      line('cafe', 'credit', 100),
      line('cafe', 'credit', 200),
    ]);
  });

  it('changes the other parts of an Entry that does not name the Account', () => {
    expect(editedDraft(ENTRY, { ...replacing('transport', 'cafe'), memo: 'Paper' })).toStrictEqual(
      ok({ ...ENTRY, memo: 'Paper' }),
    );
  });

  it.each([
    ['an Entry that does not name the Account', replacing('transport', 'cafe')],
    ['an Account replaced by itself', replacing('cash', 'cash')],
  ])('answers that nothing changes for %s', (_case, change) => {
    expect(editedDraft(ENTRY, change)).toStrictEqual(ok(undefined));
  });

  it('refuses when two different Accounts would meet as one on both Sides', () => {
    expect(editedDraft(ENTRY, replacing('expenses', 'cash'))).toMatchObject({
      ok: false,
      error: { code: 'INVALID_INPUT', meetsOnBothSides: true },
    });
  });

  it('does not refuse an Entry that already had the new Account on both Sides', () => {
    const lines = [line('cash', 'debit', 300), line('food', 'debit', 700), line('cash', 'credit', 1000)];

    expect(linesAfter(lines, 'food', 'cash')).toStrictEqual([
      line('cash', 'debit', 300),
      line('cash', 'debit', 700),
      line('cash', 'credit', 1000),
    ]);
  });

  it('does not refuse for an Account that is not replaced standing on both Sides', () => {
    const lines = [line('cash', 'debit', 300), line('food', 'debit', 700), line('cash', 'credit', 1000)];

    expect(linesAfter(lines, 'food', 'cafe')).toStrictEqual([
      line('cash', 'debit', 300),
      line('cafe', 'debit', 700),
      line('cash', 'credit', 1000),
    ]);
  });
});

describe('isGone', () => {
  it.each(['NOT_FOUND', 'CONFLICT'] as const)('holds for an Entry refused with %s', (code) => {
    expect(isGone(code)).toBe(true);
  });

  it.each(['INVALID_INPUT', 'UNBALANCED'] as const)('does not hold for an Entry the edit would make invalid with %s', (code) => {
    expect(isGone(code)).toBe(false);
  });
});
