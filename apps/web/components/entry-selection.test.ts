import { describe, expect, it } from 'vitest';
import { allSelected, selectionAfterToggle, selectionAmong } from './entry-selection';

const ids = (...values: string[]): ReadonlySet<string> => new Set(values);

describe('selectionAmong', () => {
  it('keeps the selected ids that are still loaded, in the loaded order', () => {
    expect([...selectionAmong(ids('b', 'z', 'a'), [{ id: 'a' }, { id: 'b' }, { id: 'c' }])]).toEqual(['a', 'b']);
  });

  it('is empty when none of the selected ids is loaded any more', () => {
    expect(selectionAmong(ids('z'), [{ id: 'a' }]).size).toBe(0);
  });
});

describe('selectionAfterToggle', () => {
  it('adds an id that was not selected', () => {
    expect([...selectionAfterToggle(ids('a'), 'b')]).toEqual(['a', 'b']);
  });

  it('removes an id that was selected', () => {
    expect([...selectionAfterToggle(ids('a', 'b'), 'a')]).toEqual(['b']);
  });

  it('leaves the original untouched', () => {
    const before = ids('a');
    selectionAfterToggle(before, 'b');
    expect([...before]).toEqual(['a']);
  });
});

describe('allSelected', () => {
  it('holds every loaded id', () => {
    expect([...allSelected([{ id: 'a' }, { id: 'b' }])]).toEqual(['a', 'b']);
  });
});
