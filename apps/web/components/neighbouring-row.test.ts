import { describe, expect, it } from 'vitest';
import { neighbouringRow } from './neighbouring-row';

const BEFORE = ['a', 'b', 'c', 'd', 'e'];

describe('neighbouringRow', () => {
  it('is the row below', () => {
    expect(neighbouringRow(BEFORE, ['a', 'b', 'd', 'e'], 'c')).toBe('d');
  });

  it('passes over rows below that have gone too', () => {
    expect(neighbouringRow(BEFORE, ['a', 'b', 'e'], 'c')).toBe('e');
  });

  it('is the nearest row above when none is below', () => {
    expect(neighbouringRow(BEFORE, ['a', 'b'], 'd')).toBe('b');
  });

  it('is the first row shown when no former row is left', () => {
    expect(neighbouringRow(BEFORE, ['x', 'y'], 'c')).toBe('x');
  });

  it('is nothing when no row is shown', () => {
    expect(neighbouringRow(BEFORE, [], 'c')).toBeUndefined();
  });
});
