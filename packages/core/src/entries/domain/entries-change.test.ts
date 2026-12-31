import { describe, expect, it } from 'vitest';
import { type Money } from '@repo/contracts';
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
    expect(editedDraft(ENTRY, { title: 'Grocer' })).toEqual({ ...ENTRY, title: 'Grocer' });
  });

  it('gives the Entry a new memo and keeps the rest', () => {
    expect(editedDraft(ENTRY, { memo: 'Printer paper' })).toEqual({ ...ENTRY, memo: 'Printer paper' });
  });

  it('moves the Entry to a new calendar day and keeps the rest', () => {
    expect(editedDraft(ENTRY, { entryDate: '2026-08-20' })).toEqual({ ...ENTRY, entryDate: '2026-08-20' });
  });

  it('answers that nothing changes when the day is the Entry\'s own', () => {
    expect(editedDraft(ENTRY, { entryDate: '2026-09-15' })).toBeUndefined();
  });

  it('changes the Title and the memo together', () => {
    expect(editedDraft(ENTRY, { title: 'Grocer', memo: 'Printer paper' })).toEqual({
      ...ENTRY,
      title: 'Grocer',
      memo: 'Printer paper',
    });
  });

  it('clears a Title or a memo given as empty', () => {
    expect(editedDraft(ENTRY, { title: '' })).toEqual({ ...ENTRY, title: '' });
    expect(editedDraft(ENTRY, { memo: '' })).toEqual({ ...ENTRY, memo: '' });
  });

  it('trims the text it sets', () => {
    expect(editedDraft(ENTRY, { title: '  Grocer ', memo: ' Paper  ' })).toEqual({
      ...ENTRY,
      title: 'Grocer',
      memo: 'Paper',
    });
  });

  it.each([
    ['nothing is chosen', {}],
    ['the Title and memo are the Entry\'s own', { title: 'Stationers', memo: 'Office supplies' }],
    ['the text differs only in surrounding space', { title: ' Stationers ' }],
  ])('answers that nothing changes when %s', (_case, change) => {
    expect(editedDraft(ENTRY, change)).toBeUndefined();
  });

  it('answers that nothing changes when clearing what is already empty', () => {
    expect(editedDraft({ ...ENTRY, memo: '' }, { memo: '' })).toBeUndefined();
  });

  it('carries only the fields of a draft, whatever else the Entry holds', () => {
    const posted = {
      ...ENTRY,
      id: 'entry',
      total: 12500,
      lines: ENTRY.lines.map((line) => ({ ...line, accountName: 'Name' })),
    };

    expect(editedDraft(posted, { memo: 'Paper' })).toStrictEqual({ ...ENTRY, memo: 'Paper' });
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
