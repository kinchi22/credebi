import { describe, expect, it } from 'vitest';
import { isArrowKey, keysToPeriod } from './chart-keys';

type Position = { readonly index: number | undefined; readonly shown: boolean };

const press = (count: number, from: Position, key: string): Position => {
  if (key !== 'ArrowLeft' && key !== 'ArrowRight') {
    return from;
  }
  const movement = key === 'ArrowRight' ? 1 : -1;
  const next = from.index === undefined ? (movement > 0 ? 0 : count - 1) : from.index + movement;
  return next < 0 || next >= count ? from : { index: next, shown: true };
};

const pressAll = (count: number, from: Position): ((keys: readonly string[]) => Position) => (keys) =>
  keys.reduce((position, key) => press(count, position, key), from);

const positions = (count: number): readonly (number | undefined)[] => [undefined, ...Array(count).keys()];

describe('keysToPeriod', () => {
  it.each([2, 3, 12])('shows the wanted one of %i periods from any keyboard position', (count) => {
    for (const start of positions(count)) {
      for (const wanted of Array(count).keys()) {
        expect(pressAll(count, { index: start, shown: false })(keysToPeriod(wanted, count))).toEqual({
          index: wanted,
          shown: true,
        });
      }
    }
  });

  it('presses nothing on a chart with one period, which has nowhere to move', () => {
    expect(keysToPeriod(0, 1)).toEqual([]);
  });
});

describe('isArrowKey', () => {
  it.each(['ArrowLeft', 'ArrowRight'])('takes %s as moving along the periods', (key) => {
    expect(isArrowKey(key)).toBe(true);
  });

  it.each(['ArrowUp', 'Enter', 'Tab'])('leaves %s alone', (key) => {
    expect(isArrowKey(key)).toBe(false);
  });
});
