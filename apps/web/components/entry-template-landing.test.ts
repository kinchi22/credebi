import { describe, expect, it } from 'vitest';
import { entryTemplateIdSchema, type EntryTemplateId } from '@repo/contracts';
import { landingOf, rowKeyOf, steppedRow } from './entry-template-landing';

const idOf = (n: number): EntryTemplateId =>
  entryTemplateIdSchema.parse(`01920000-0000-7000-8000-00000000000${String(n)}`);
const [A, B, C, D] = [idOf(1), idOf(2), idOf(3), idOf(4)] as const;
const IDS = [A, B, C, D];

describe('landingOf', () => {
  it('lands a template dropped on a row above it before that row', () => {
    expect(landingOf(IDS, D, B)).toEqual({ id: D, before: B });
    expect(landingOf(IDS, B, A)).toEqual({ id: B, before: A });
  });

  it('lands a template dropped on a row below it after that row', () => {
    expect(landingOf(IDS, A, B)).toEqual({ id: A, before: C });
    expect(landingOf(IDS, A, C)).toEqual({ id: A, before: D });
  });

  it('lands a template dropped on the last row last', () => {
    expect(landingOf(IDS, A, D)).toEqual({ id: A, before: null });
  });

  it('lands nowhere when dropped on itself, on nothing or on an unknown row', () => {
    expect(landingOf(IDS, B, B)).toBeUndefined();
    expect(landingOf(IDS, B, undefined)).toBeUndefined();
    expect(landingOf(IDS, B, 'unknown')).toBeUndefined();
    expect(landingOf(IDS, 'unknown', B)).toBeUndefined();
  });
});

describe('rowKeyOf', () => {
  it('steps down and up with the arrows', () => {
    expect(rowKeyOf('ArrowDown')).toEqual({ kind: 'step', by: 1 });
    expect(rowKeyOf('ArrowUp')).toEqual({ kind: 'step', by: -1 });
  });

  it('drops with Space, Enter and Tab and puts back with Escape', () => {
    expect(rowKeyOf('Space')).toEqual({ kind: 'drop' });
    expect(rowKeyOf('Enter')).toEqual({ kind: 'drop' });
    expect(rowKeyOf('Tab')).toEqual({ kind: 'drop' });
    expect(rowKeyOf('Escape')).toEqual({ kind: 'cancel' });
  });

  it('ignores every other key', () => {
    expect(rowKeyOf('ArrowLeft')).toBeUndefined();
    expect(rowKeyOf('KeyA')).toBeUndefined();
  });
});

describe('steppedRow', () => {
  it('moves one row at a time', () => {
    expect(steppedRow(1, 1, 4)).toBe(2);
    expect(steppedRow(2, -1, 4)).toBe(1);
  });

  it('stops at the first and the last row', () => {
    expect(steppedRow(0, -1, 4)).toBe(0);
    expect(steppedRow(3, 1, 4)).toBe(3);
  });
});
