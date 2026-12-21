import { describe, expect, it } from 'vitest';
import { currentEntries, differsBesidesDay, holdsUnsavedInput, startingEntries, type CurrentField, type FormInput, type StartingField } from './unsaved-input';

const DAY = 'entryDate';

const input = (parts: Partial<FormInput> = {}): FormInput => ({
  entries: [[DAY, '2026-12-19'], ['memo', '']],
  typed: [[DAY, '20261219']],
  chosen: [],
  ...parts,
});

const holds = (current: FormInput, fresh: FormInput = input(), filledDay = '2026-12-19'): boolean =>
  holdsUnsavedInput(fresh, current, DAY, filledDay);

describe('holdsUnsavedInput', () => {
  it('is false for the form as it was taken', () => {
    expect(holds(input())).toBe(false);
  });

  it('is true for a field that changed', () => {
    expect(holds(input({ entries: [[DAY, '2026-12-19'], ['memo', 'lunch']] }))).toBe(true);
  });

  it('is true for a field that was added', () => {
    expect(holds(input({ entries: [[DAY, '2026-12-19'], ['memo', ''], ['amount', '1']] }))).toBe(true);
  });

  it('is true for a chosen Account the form no longer offers', () => {
    expect(holds(input({ chosen: ['debit:wallet'] }))).toBe(true);
  });

  it('is true for a date other than the one the form filled in', () => {
    expect(holds(input({ entries: [[DAY, '2026-12-01'], ['memo', '']], typed: [[DAY, '20261201']] }))).toBe(true);
  });

  it('is true when only the entry date differs', () => {
    expect(holds(input({ entries: [[DAY, '2026-12-01'], ['memo', '']] }))).toBe(true);
  });

  it('is true when only a typed digit field other than the date differs', () => {
    expect(holds(input({ typed: [[DAY, '20261219'], ['other', '1']] }))).toBe(true);
  });

  it('is true for a half-typed date beside another typed digit field', () => {
    const fresh = input({ typed: [[DAY, '20261219'], ['other', '1']] });
    expect(holds(input({ typed: [[DAY, '2026121'], ['other', '1']] }), fresh)).toBe(true);
  });

  it('is false for another typed digit field that has not changed', () => {
    const same = input({ typed: [[DAY, '20261219'], ['other', '1']] });
    expect(holds(same, same)).toBe(false);
  });

  it('is true for a half-typed date', () => {
    expect(holds(input({ typed: [[DAY, '2026121']] }))).toBe(true);
  });

  it('is false when only the day the form filled in has moved on', () => {
    const next = input({ entries: [[DAY, '2026-12-20'], ['memo', '']], typed: [[DAY, '20261220']] });
    expect(holds(next, input(), '2026-12-20')).toBe(false);
  });

  it('stays true for a Memo typed when the filled-in day moves on', () => {
    const next = input({ entries: [[DAY, '2026-12-20'], ['memo', 'lunch']], typed: [[DAY, '20261220']] });
    expect(holds(next, input(), '2026-12-20')).toBe(true);
  });

  it('is false for a form with no date yet before the browser fills one in', () => {
    const empty = input({ entries: [[DAY, ''], ['memo', '']], typed: [[DAY, '']] });
    expect(holds(empty, empty, '')).toBe(false);
  });
});

const field = (parts: Partial<StartingField>): StartingField => ({
  name: 'memo',
  type: 'text',
  defaultValue: '',
  defaultChecked: false,
  ...parts,
});

describe('startingEntries', () => {
  it('takes a text field as its default, never as typed', () => {
    expect(startingEntries([field({ defaultValue: 'kept' })])).toEqual([['memo', 'kept']]);
  });

  it('leaves out a field with no name', () => {
    expect(startingEntries([field({ name: '' })])).toEqual([]);
  });

  it.each(['checkbox', 'radio'])('leaves out a %s that does not start checked', (type) => {
    expect(startingEntries([field({ type })])).toEqual([]);
  });

  it.each(['checkbox', 'radio'])('keeps a %s that starts checked', (type) => {
    expect(startingEntries([field({ type, defaultValue: 'a', defaultChecked: true })])).toEqual([['memo', 'a']]);
  });

  it('keeps a hidden field with its value', () => {
    expect(startingEntries([field({ type: 'hidden', defaultValue: 'two-line' })])).toEqual([['memo', 'two-line']]);
  });
});

const current = (parts: Partial<CurrentField> = {}): CurrentField => ({
  name: 'memo',
  type: 'text',
  value: '',
  checked: false,
  ...parts,
});

describe('currentEntries', () => {
  it('takes a field as it stands now', () => {
    expect(currentEntries([current({ value: 'typed' })])).toEqual([['memo', 'typed']]);
  });

  it('leaves out a field with no name', () => {
    expect(currentEntries([current({ name: '' })])).toEqual([]);
  });

  it.each(['checkbox', 'radio'])('leaves out a %s that is not checked now', (type) => {
    expect(currentEntries([current({ type, value: 'a' })])).toEqual([]);
  });

  it.each(['checkbox', 'radio'])('keeps a %s that is checked now', (type) => {
    expect(currentEntries([current({ type, value: 'a', checked: true })])).toEqual([['memo', 'a']]);
  });
});

describe('differsBesidesDay', () => {
  it('ignores a changed day', () => {
    const moved = input({ entries: [[DAY, '2026-12-25'], ['memo', '']], typed: [[DAY, '20261225']] });
    expect(differsBesidesDay(input(), moved, DAY)).toBe(false);
  });

  it('sees a changed field, a chosen Account and a typed digit run', () => {
    expect(differsBesidesDay(input(), input({ entries: [[DAY, '2026-12-19'], ['memo', 'x']] }), DAY)).toBe(true);
    expect(differsBesidesDay(input(), input({ chosen: ['debit:wallet'] }), DAY)).toBe(true);
    expect(differsBesidesDay(input({ typed: [['amount', '1']] }), input({ typed: [['amount', '12']] }), DAY)).toBe(true);
  });
});
