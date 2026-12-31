import { describe, expect, it } from 'vitest';
import { type PostedEntry } from '@repo/contracts';
import { nameOf } from './entry-name';

const entry = (title: string, memo: string): PostedEntry =>
  ({ entryDate: '2026-09-15', title, memo }) as PostedEntry;

describe('nameOf', () => {
  it('names an Entry by its calendar day and Title', () => {
    expect(nameOf(entry('Stationers', 'Office supplies'))).toBe('2026-09-15 Stationers');
  });

  it('names an Entry with no Title by its calendar day and memo', () => {
    expect(nameOf(entry('', 'Office supplies'))).toBe('2026-09-15 Office supplies');
  });
});
