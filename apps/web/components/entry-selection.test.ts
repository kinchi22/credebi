import { type PostedEntry } from '@repo/contracts';
import { describe, expect, it } from 'vitest';
import { allSelected, leavesOnEscape, selectionAfterRange, selectionAfterToggle, selectionAmong, startsSelection } from './entry-selection';

const entry = (id: string): PostedEntry => ({ id }) as PostedEntry;

const key = (id: string): PostedEntry['id'] => entry(id).id;

const ids = (...values: string[]): ReadonlySet<PostedEntry['id']> => new Set(values.map(key));

describe('selectionAmong', () => {
  it('keeps the selected ids that are still loaded, in the loaded order', () => {
    expect([...selectionAmong(ids('b', 'z', 'a'), [entry('a'), entry('b'), entry('c')])]).toEqual(['a', 'b']);
  });

  it('is empty when none of the selected ids is loaded any more', () => {
    expect(selectionAmong(ids('z'), [entry('a')]).size).toBe(0);
  });
});

describe('selectionAfterToggle', () => {
  it('adds an id that was not selected', () => {
    expect([...selectionAfterToggle(ids('a'), key('b'))]).toEqual(['a', 'b']);
  });

  it('removes an id that was selected', () => {
    expect([...selectionAfterToggle(ids('a', 'b'), key('a'))]).toEqual(['b']);
  });

  it('leaves the original untouched', () => {
    const before = ids('a');
    selectionAfterToggle(before, key('b'));
    expect([...before]).toEqual(['a']);
  });
});

describe('allSelected', () => {
  it('holds every loaded id', () => {
    expect([...allSelected([entry('a'), entry('b')])]).toEqual(['a', 'b']);
  });
});

const insideOnly =
  (...ancestors: string[]) =>
  ({
    closest: (selector: string): unknown =>
      selector
        .split(',')
        .map((part) => part.trim())
        .find((part) => ancestors.includes(part)) ?? null,
  });

describe('startsSelection', () => {
  it('starts on the row\'s own content', () => {
    expect(startsSelection(insideOnly())).toBe(true);
  });

  it.each(['a', 'button', 'input', 'textarea', 'select', 'dialog'])('does not start inside a %s', (tag) => {
    expect(startsSelection(insideOnly(tag))).toBe(false);
  });
});

const escapeReportedAs = (keyCode: number) => ({
  key: 'Escape',
  keyCode,
  isComposing: false,
  defaultPrevented: false,
});

const escape = escapeReportedAs(27);

describe('leavesOnEscape', () => {
  it('leaves on a plain Escape', () => {
    expect(leavesOnEscape(escape, false)).toBe(true);
  });

  it('leaves nothing for another key', () => {
    expect(leavesOnEscape({ ...escape, key: 'Enter' }, false)).toBe(false);
  });

  it('leaves the selection when Escape already closed a popover or picker', () => {
    expect(leavesOnEscape({ ...escape, defaultPrevented: true }, false)).toBe(false);
  });

  it('leaves the selection while a dialog is open', () => {
    expect(leavesOnEscape(escape, true)).toBe(false);
  });

  it('leaves the selection during an IME composition', () => {
    expect(leavesOnEscape({ ...escape, isComposing: true }, false)).toBe(false);
    expect(leavesOnEscape(escapeReportedAs(229), false)).toBe(false);
  });
});

describe('selectionAfterRange', () => {
  const loaded = ['a', 'b', 'c', 'd', 'e'].map(entry);

  it('adds every Entry from the start down to the end, both included', () => {
    expect([...selectionAfterRange(ids('b'), loaded, key('b'), key('d'))]).toEqual(['b', 'c', 'd']);
  });

  it('adds every Entry from the start up to the end, both included', () => {
    expect([...selectionAfterRange(ids('d'), loaded, key('d'), key('b'))].sort()).toEqual(['b', 'c', 'd']);
  });

  it('selects the end alone when there is no start', () => {
    expect([...selectionAfterRange(ids(), loaded, undefined, key('c'))]).toEqual(['c']);
  });

  it('selects the end alone when the start is no longer loaded', () => {
    expect([...selectionAfterRange(ids('a'), loaded, key('z'), key('c'))]).toEqual(['a', 'c']);
  });

  it('selects the end alone when the end is not loaded', () => {
    expect([...selectionAfterRange(ids('b'), loaded, key('b'), key('z'))]).toEqual(['b', 'z']);
  });

  it('keeps Entries selected outside the range', () => {
    expect([...selectionAfterRange(ids('a', 'c'), loaded, key('c'), key('d'))].sort()).toEqual(['a', 'c', 'd']);
  });

  it('never deselects an end that is already selected', () => {
    expect([...selectionAfterRange(ids('b', 'd', 'c'), loaded, key('b'), key('d'))].sort()).toEqual(['b', 'c', 'd']);
  });

  it('leaves the original untouched', () => {
    const before = ids('b');
    selectionAfterRange(before, loaded, key('b'), key('d'));
    expect([...before]).toEqual(['b']);
  });
});
