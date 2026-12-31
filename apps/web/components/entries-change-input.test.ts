import { describe, expect, it } from 'vitest';
import { changeOf, tooLong } from './entries-change-input';

const set = (text: string) => ({ clears: false, text });

describe('changeOf', () => {
  it('leaves both unchanged while nothing is opened', () => {
    expect(changeOf({})).toStrictEqual({ entryDate: undefined, title: undefined, memo: undefined });
  });

  it('moves to the day entered, and leaves the day unchanged while its field has no value', () => {
    expect(changeOf({ entryDate: '2026-08-20' }).entryDate).toBe('2026-08-20');
    expect(changeOf({ entryDate: '' }).entryDate).toBeUndefined();
  });

  it('leaves the day unchanged while its field holds only part of one, keeping the other changes', () => {
    const change = changeOf({ entryDate: '2026-08-20', title: set('Grocer') }, true);

    expect(change).toStrictEqual({ entryDate: undefined, title: 'Grocer', memo: undefined });
  });

  it('sets the text typed for the Title and for the memo', () => {
    expect(changeOf({ title: set('Grocer'), memo: set('Paper') })).toStrictEqual({ entryDate: undefined, title: 'Grocer', memo: 'Paper' });
  });

  it.each(['', '   '])('leaves a change unchanged while its field holds %j', (text) => {
    expect(changeOf({ title: set(text), memo: set(text) })).toStrictEqual({ entryDate: undefined, title: undefined, memo: undefined });
  });

  it('clears by the explicit choice, whatever the field still holds', () => {
    expect(changeOf({ title: { clears: true, text: 'Grocer' }, memo: { clears: true, text: '' } })).toStrictEqual({
      entryDate: undefined,
      title: '',
      memo: '',
    });
  });
});

describe('tooLong', () => {
  it.each([
    ['title', 40],
    ['memo', 200],
  ] as const)('refuses a %s only past %i characters, surrounding space aside', (part, limit) => {
    expect(tooLong(part, { [part]: ` ${'x'.repeat(limit)} ` })).toBe(false);
    expect(tooLong(part, { [part]: 'x'.repeat(limit + 1) })).toBe(true);
  });

  it('refuses nothing that is unchanged or cleared', () => {
    expect(tooLong('title', {})).toBe(false);
    expect(tooLong('memo', { memo: '' })).toBe(false);
  });

  it('judges each field by its own text', () => {
    const change = { title: 'x'.repeat(41), memo: 'Paper' };

    expect(tooLong('title', change)).toBe(true);
    expect(tooLong('memo', change)).toBe(false);
  });
});
