import { describe, expect, it } from 'vitest';
import { type SectionRead } from '../server/section-read';
import { heldAfter } from './held-read';

const first: SectionRead<string> = { outcome: 'read', data: 'the Entries' };
const missed = (): SectionRead<string> => ({ outcome: 'missed' });

describe('what a section holds as it is read again', () => {
  it('holds nothing when the first read is missed', () => {
    expect(heldAfter(undefined, missed()).data).toBeUndefined();
  });

  it('holds the data of a read, with no missed refresh', () => {
    expect(heldAfter(undefined, first)).toEqual({ read: first, data: 'the Entries', missedRefreshes: 0 });
  });

  it('keeps the data and counts each missed read', () => {
    const once = heldAfter(heldAfter(undefined, first), missed());
    const twice = heldAfter(once, missed());

    expect(once).toMatchObject({ data: 'the Entries', missedRefreshes: 1 });
    expect(twice).toMatchObject({ data: 'the Entries', missedRefreshes: 2 });
  });

  it('counts the same read once', () => {
    const read = missed();
    const once = heldAfter(heldAfter(undefined, first), read);

    expect(heldAfter(once, read)).toBe(once);
  });

  it('takes newer data and forgets the missed reads', () => {
    const behind = heldAfter(heldAfter(undefined, first), missed());

    expect(heldAfter(behind, { outcome: 'read', data: 'newer Entries' })).toMatchObject({
      data: 'newer Entries',
      missedRefreshes: 0,
    });
  });
});
