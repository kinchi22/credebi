import { describe, expect, it } from 'vitest';
import { type EntryId, type PostedEntry } from '@repo/contracts';
import { namesOf } from './entry-name';

const entry = (id: string, title: string, memo: string): PostedEntry =>
  ({ id, entryDate: '2026-09-15', title, memo }) as PostedEntry;

const ids = (...named: string[]): ReadonlySet<EntryId> => new Set(named as EntryId[]);

const LISTED = [entry('a', 'Stationers', 'Office supplies'), entry('b', '', 'Bus fare'), entry('c', 'Grocer', '')];

describe('namesOf', () => {
  it('names an Entry by its calendar day and Title', () => {
    expect(namesOf(LISTED, ids('a'))).toBe('2026-09-15 Stationers');
  });

  it('names an Entry with no Title by its calendar day and memo', () => {
    expect(namesOf(LISTED, ids('b'))).toBe('2026-09-15 Bus fare');
  });

  it('names only the Entries asked for, in the order listed', () => {
    expect(namesOf(LISTED, ids('c', 'a'))).toBe('2026-09-15 Stationers, 2026-09-15 Grocer');
  });
});
