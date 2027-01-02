import { describe, expect, it } from 'vitest';
import { focusAfterResult } from './entry-result-focus';

const BEFORE = ['d', 'c', 'b', 'a'];

describe('focusAfterResult', () => {
  it('leaves focus alone while the row of the Entry is still shown', () => {
    expect(focusAfterResult(BEFORE, BEFORE, { id: 'c' })).toBeUndefined();
  });

  it('goes to the replacement of an edited Entry, wherever it moved', () => {
    const after = ['e', 'd', 'b', 'a'];

    expect(focusAfterResult(BEFORE, after, { id: 'c', replacement: 'e' })).toEqual({ to: 'row', id: 'e' });
  });

  it('goes to the next row below when the replacement is not shown', () => {
    expect(focusAfterResult(BEFORE, ['d', 'b', 'a'], { id: 'c', replacement: 'e' })).toEqual({ to: 'row', id: 'b' });
  });

  it('goes to the next row below a deleted Entry', () => {
    expect(focusAfterResult(BEFORE, ['d', 'b', 'a'], { id: 'c' })).toEqual({ to: 'row', id: 'b' });
  });

  it('goes to the page heading when no row is shown', () => {
    expect(focusAfterResult(['a'], [], { id: 'a' })).toEqual({ to: 'heading' });
  });
});
