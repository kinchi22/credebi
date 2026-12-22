import { describe, expect, it } from 'vitest';
import { reloadOf } from './paged-reload';

const arrived = { justArrived: true, missedRefreshes: 0 };

describe('a paged list reloading', () => {
  it('rereads through the last Entry it shows', () => {
    expect(reloadOf(['newest', 'middle', 'oldest'], arrived)).toEqual({ kind: 'reread', through: 'oldest' });
    expect(reloadOf(['newest', 'middle', 'oldest'], { justArrived: false, missedRefreshes: 1 })).toEqual({
      kind: 'reread',
      through: 'oldest',
    });
  });

  it('shows the served Entries when it is empty and they have just arrived', () => {
    expect(reloadOf([], arrived)).toEqual({ kind: 'show-served' });
  });

  it('stays empty when a refresh was missed, so deleted Entries do not come back', () => {
    expect(reloadOf([], { justArrived: true, missedRefreshes: 1 })).toEqual({ kind: 'stay-empty' });
    expect(reloadOf([], { justArrived: true, missedRefreshes: 2 })).toEqual({ kind: 'stay-empty' });
  });

  it('stays empty when the served Entries are the ones it has already reloaded', () => {
    expect(reloadOf([], { justArrived: false, missedRefreshes: 0 })).toEqual({ kind: 'stay-empty' });
  });
});
