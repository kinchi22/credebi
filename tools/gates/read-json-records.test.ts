import { describe, expect, it } from 'vitest';
import { isRecord } from '../read-json-records.ts';

describe('isRecord', () => {
  it.each([
    ['a plain object', { a: 1 }],
    ['an empty object', {}],
  ])('accepts %s', (_name, value) => {
    expect(isRecord(value)).toBe(true);
  });

  it.each([
    ['null', null],
    ['an array', [1]],
    ['an empty array', []],
    ['a string', 'text'],
    ['a number', 1],
    ['a boolean', true],
    ['undefined', undefined],
  ])('rejects %s', (_name, value) => {
    expect(isRecord(value)).toBe(false);
  });
});
