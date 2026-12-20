import { type PostedEntry } from '@repo/contracts';
import { describe, expect, it } from 'vitest';
import {
  leavesOnEscape,
  noSelection,
  rangeOfActivation,
  selectionAfterAll,
  selectionAfterRange,
  selectionAfterToggle,
  selectionAmong,
  selectionWithout,
  shiftOfSpace,
  startsSelection,
  type Selection,
} from './entry-selection';

const entry = (id: string): PostedEntry => ({ id }) as PostedEntry;

const key = (id: string): PostedEntry['id'] => entry(id).id;

const ids = (...values: string[]): ReadonlySet<PostedEntry['id']> => new Set(values.map(key));

const chosen = (rangeStart: string | undefined, ...values: string[]): Selection => ({
  selected: ids(...values),
  rangeStart: rangeStart === undefined ? undefined : key(rangeStart),
});

const loaded = ['a', 'b', 'c', 'd', 'e'].map(entry);

const listed = (selection: Selection): string[] => [...selection.selected].sort();

describe('noSelection', () => {
  it('holds nothing and has no range start', () => {
    expect(noSelection.selected.size).toBe(0);
    expect(noSelection.rangeStart).toBeUndefined();
  });
});

describe('selectionAmong', () => {
  it('keeps the selected ids that are still loaded', () => {
    const next = selectionAmong(chosen('a', 'b', 'z', 'a'), [entry('a'), entry('b'), entry('c')]);
    expect(listed(next)).toEqual(['a', 'b']);
    expect(next.rangeStart).toBe(key('a'));
  });

  it('is empty when none of the selected ids is loaded any more', () => {
    expect(selectionAmong(chosen('z', 'z'), [entry('a')]).selected.size).toBe(0);
  });

  it('drops the range start when its Entry is no longer loaded', () => {
    expect(selectionAmong(chosen('z', 'a', 'z'), [entry('a')]).rangeStart).toBeUndefined();
  });

  it('returns the same selection when every selected id is loaded', () => {
    const selection = chosen('a', 'a', 'b');
    expect(selectionAmong(selection, loaded)).toBe(selection);
  });
});

describe('selectionAfterToggle', () => {
  it('adds an id that was not selected and starts a range there', () => {
    const next = selectionAfterToggle(chosen('a', 'a'), key('b'));
    expect(listed(next)).toEqual(['a', 'b']);
    expect(next.rangeStart).toBe(key('b'));
  });

  it('removes an id that was selected and drops the range start', () => {
    const next = selectionAfterToggle(chosen('b', 'a', 'b'), key('a'));
    expect(listed(next)).toEqual(['b']);
    expect(next.rangeStart).toBeUndefined();
  });

  it('drops the range start when the start itself is deselected', () => {
    expect(selectionAfterToggle(chosen('a', 'a'), key('a')).rangeStart).toBeUndefined();
  });

  it('leaves the original untouched', () => {
    const before = chosen('a', 'a');
    selectionAfterToggle(before, key('b'));
    expect([...before.selected]).toEqual(['a']);
    expect(before.rangeStart).toBe(key('a'));
  });
});

describe('selectionAfterAll', () => {
  it('holds every loaded id', () => {
    expect(listed(selectionAfterAll(noSelection, [entry('a'), entry('b')]))).toEqual(['a', 'b']);
  });

  it('leaves the range start alone', () => {
    expect(selectionAfterAll(chosen('b', 'b'), loaded).rangeStart).toBe(key('b'));
    expect(selectionAfterAll(chosen(undefined, 'b'), loaded).rangeStart).toBeUndefined();
  });
});

describe('selectionWithout', () => {
  it('removes the ids and keeps the range start that stays', () => {
    const next = selectionWithout(chosen('a', 'a', 'b', 'c'), ids('b'));
    expect(listed(next)).toEqual(['a', 'c']);
    expect(next.rangeStart).toBe(key('a'));
  });

  it('drops the range start when its Entry is removed', () => {
    expect(selectionWithout(chosen('a', 'a', 'b'), ids('a')).rangeStart).toBeUndefined();
  });
});

describe('a range after Clear and Select all', () => {
  it('adds an Entry of a page loaded since alone, as no range start is kept', () => {
    const firstPage = loaded.slice(0, 3);
    const started = selectionAfterToggle(noSelection, key('a'));
    expect(started.rangeStart).toBe(key('a'));
    const everyEntry = selectionAfterAll(noSelection, firstPage);
    const next = selectionAfterRange(everyEntry, loaded, key('e'));
    expect(listed(next)).toEqual(['a', 'b', 'c', 'e']);
  });

  it('would reach back to the start when it were kept', () => {
    const next = selectionAfterRange(selectionAfterAll(chosen('a', 'a'), loaded.slice(0, 3)), loaded, key('e'));
    expect(listed(next)).toEqual(['a', 'b', 'c', 'd', 'e']);
  });
});

describe('shiftOfSpace', () => {
  const press = (shiftKey: boolean, repeat = false, key = ' ') => ({ key, shiftKey, repeat });

  it('records Shift for Space pressed with and without it', () => {
    expect(shiftOfSpace(press(true), null)).toBe(true);
    expect(shiftOfSpace(press(false), null)).toBe(false);
  });

  it('starts a new record on a fresh Space press', () => {
    expect(shiftOfSpace(press(false), true)).toBe(false);
  });

  it('keeps what the first keydown recorded when the key repeats', () => {
    expect(shiftOfSpace(press(false, true), true)).toBe(true);
    expect(shiftOfSpace(press(true, true), false)).toBe(false);
  });

  it('keeps the record for another key', () => {
    expect(shiftOfSpace(press(false, false, 'Enter'), true)).toBe(true);
    expect(shiftOfSpace(press(true, false, 'Enter'), null)).toBeNull();
  });
});

describe('rangeOfActivation', () => {
  it('takes Shift from the Space keydown when there was one, whatever the click carries', () => {
    expect(rangeOfActivation(true, { shiftKey: false })).toBe(true);
    expect(rangeOfActivation(false, { shiftKey: true })).toBe(false);
  });

  it('takes Shift from the click when no Space was pressed', () => {
    expect(rangeOfActivation(null, { shiftKey: true })).toBe(true);
    expect(rangeOfActivation(null, { shiftKey: false })).toBe(false);
  });

  it('is plain for an event that carries no Shift', () => {
    expect(rangeOfActivation(null, {})).toBe(false);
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
  const start = (from: string | undefined, ...values: string[]) => chosen(from, ...values);

  it('adds every Entry from the start down to the end, both included', () => {
    expect(listed(selectionAfterRange(start('b', 'b'), loaded, key('d')))).toEqual(['b', 'c', 'd']);
  });

  it('adds every Entry from the start up to the end, both included', () => {
    expect(listed(selectionAfterRange(start('d', 'd'), loaded, key('b')))).toEqual(['b', 'c', 'd']);
  });

  it('selects the end alone when there is no start, and starts the next range there', () => {
    const next = selectionAfterRange(noSelection, loaded, key('c'));
    expect(listed(next)).toEqual(['c']);
    expect(next.rangeStart).toBe(key('c'));
  });

  it('selects the end alone when the start is not loaded', () => {
    expect(listed(selectionAfterRange(start('z', 'a'), loaded, key('c')))).toEqual(['a', 'c']);
  });

  it('selects the end alone when the end is not loaded', () => {
    expect(listed(selectionAfterRange(start('b', 'b'), loaded, key('z')))).toEqual(['b', 'z']);
  });

  it('keeps Entries selected outside the range', () => {
    expect(listed(selectionAfterRange(start('c', 'a', 'c'), loaded, key('d')))).toEqual(['a', 'c', 'd']);
  });

  it('never deselects an end that is already selected', () => {
    expect(listed(selectionAfterRange(start('b', 'b', 'd', 'c'), loaded, key('d')))).toEqual(['b', 'c', 'd']);
  });

  it('starts the next range at the end', () => {
    expect(selectionAfterRange(start('b', 'b'), loaded, key('d')).rangeStart).toBe(key('d'));
  });

  it('leaves the original untouched', () => {
    const before = start('b', 'b');
    selectionAfterRange(before, loaded, key('d'));
    expect([...before.selected]).toEqual(['b']);
  });
});
