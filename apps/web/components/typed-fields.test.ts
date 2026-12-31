import { describe, expect, it } from 'vitest';
import { nothingTyped } from './typed-fields';

describe('nothingTyped', () => {
  it('holds when every field is empty', () => {
    expect(nothingTyped(['', ''])).toBe(true);
  });

  it.each([
    ['the first is typed in part', ['2026', '']],
    ['the second is typed in part', ['', '2']],
    ['both are typed in part', ['2026', '20260']],
    ['one is complete and the other empty', ['202606', '']],
  ])('does not hold when %s', (_case, typed) => {
    expect(nothingTyped(typed)).toBe(false);
  });
});
