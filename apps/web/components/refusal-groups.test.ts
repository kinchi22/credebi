import { describe, expect, it } from 'vitest';
import { type DomainErrorCode, type EntryId, type PostedEntry } from '@repo/contracts';
import { goneIds, refusalGroups } from './refusal-groups';

const entry = (id: string, title: string, memo: string): PostedEntry =>
  ({ id, entryDate: '2026-09-15', title, memo }) as PostedEntry;

const LISTED = [entry('a', 'Stationers', ''), entry('b', '', 'Bus fare'), entry('c', 'Grocer, the second', '')];

const refused = (id: string, code: DomainErrorCode, ...inactive: string[]) => ({
  id: id as EntryId,
  code,
  inactive: inactive.length === 0 ? undefined : inactive,
});

describe('refusalGroups', () => {
  it('names under each Account not active on the day every Entry that names it, in the order listed', () => {
    expect(
      refusalGroups(
        LISTED,
        [
          refused('c', 'INVALID_INPUT', 'Old wallet'),
          refused('b', 'INVALID_INPUT', 'Coin jar'),
          refused('a', 'INVALID_INPUT', 'Old wallet', 'Coin jar'),
        ],
        undefined,
      ),
    ).toStrictEqual([
      { kind: 'inactive', account: 'Old wallet', day: undefined, names: ['2026-09-15 Stationers', '2026-09-15 Grocer, the second'] },
      { kind: 'inactive', account: 'Coin jar', day: undefined, names: ['2026-09-15 Stationers', '2026-09-15 Bus fare'] },
    ]);
  });

  it('says the new day an Account is not active on, when the edit moves the Entries', () => {
    expect(refusalGroups(LISTED, [refused('a', 'INVALID_INPUT', 'Old wallet')], '2026-08-20')).toStrictEqual([
      { kind: 'inactive', account: 'Old wallet', day: '2026-08-20', names: ['2026-09-15 Stationers'] },
    ]);
  });

  it('gathers the deleted and the changed Entries first, and those refused for any other reason last', () => {
    expect(
      refusalGroups(
        LISTED,
        [refused('a', 'UNBALANCED'), refused('b', 'NOT_FOUND'), refused('c', 'CONFLICT')],
        undefined,
      ),
    ).toStrictEqual([
      { kind: 'gone', names: ['2026-09-15 Bus fare', '2026-09-15 Grocer, the second'] },
      { kind: 'other', names: ['2026-09-15 Stationers'] },
    ]);
  });

  it('keeps the three reasons apart when one attempt meets them all', () => {
    const groups = refusalGroups(
      LISTED,
      [refused('a', 'INVALID_INPUT', 'Old wallet'), refused('b', 'NOT_FOUND'), refused('c', 'INVALID_INPUT')],
      undefined,
    );

    expect(groups.map(({ kind, names }) => [kind, names])).toStrictEqual([
      ['gone', ['2026-09-15 Bus fare']],
      ['inactive', ['2026-09-15 Stationers']],
      ['other', ['2026-09-15 Grocer, the second']],
    ]);
  });

  it('gives the Entries that would have one Account on both Sides a reason of their own', () => {
    const groups = refusalGroups(
      LISTED,
      [{ ...refused('a', 'INVALID_INPUT'), meetsOnBothSides: true }, refused('b', 'INVALID_INPUT', 'Old wallet')],
      undefined,
    );

    expect(groups.map(({ kind, names }) => [kind, names])).toStrictEqual([
      ['inactive', ['2026-09-15 Bus fare']],
      ['bothSides', ['2026-09-15 Stationers']],
    ]);
  });

  it('gives no group where nothing is refused', () => {
    expect(refusalGroups(LISTED, [], undefined)).toStrictEqual([]);
  });
});

describe('goneIds', () => {
  it('holds the Entries already deleted or changed, and no others', () => {
    const ids = goneIds([refused('a', 'INVALID_INPUT'), refused('b', 'NOT_FOUND'), refused('c', 'CONFLICT')]);

    expect([...ids]).toStrictEqual(['b', 'c']);
  });
});
