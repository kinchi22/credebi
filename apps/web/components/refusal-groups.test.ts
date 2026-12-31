import { describe, expect, it } from 'vitest';
import { type DomainErrorCode, type EntryId, type PostedEntry } from '@repo/contracts';
import { refusalGroups } from './refusal-groups';

const entry = (id: string, title: string, memo: string): PostedEntry =>
  ({ id, entryDate: '2026-09-15', title, memo }) as PostedEntry;

const LISTED = [entry('a', 'Stationers', ''), entry('b', '', 'Bus fare'), entry('c', 'Grocer, the second', '')];

const refused = (id: string, code: DomainErrorCode, inactive?: string) => ({ id: id as EntryId, code, inactive });

describe('refusalGroups', () => {
  it('names under each Account not active on the day the Entries that name it, in the order listed', () => {
    expect(
      refusalGroups(LISTED, [
        refused('c', 'INVALID_INPUT', 'Old wallet'),
        refused('b', 'INVALID_INPUT', 'Coin jar'),
        refused('a', 'INVALID_INPUT', 'Old wallet'),
      ]),
    ).toStrictEqual([
      { inactive: 'Old wallet', names: ['2026-09-15 Stationers', '2026-09-15 Grocer, the second'] },
      { inactive: 'Coin jar', names: ['2026-09-15 Bus fare'] },
    ]);
  });

  it('gathers the deleted and the changed Entries in one group ahead of the others', () => {
    expect(
      refusalGroups(LISTED, [
        refused('a', 'INVALID_INPUT', 'Old wallet'),
        refused('b', 'NOT_FOUND'),
        refused('c', 'CONFLICT'),
      ]),
    ).toStrictEqual([
      { inactive: undefined, names: ['2026-09-15 Bus fare', '2026-09-15 Grocer, the second'] },
      { inactive: 'Old wallet', names: ['2026-09-15 Stationers'] },
    ]);
  });

  it('gives no group to a refusal it has no reason for', () => {
    expect(refusalGroups(LISTED, [refused('a', 'INVALID_INPUT')])).toStrictEqual([]);
  });
});
