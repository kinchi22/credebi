import { describe, expect, it } from 'vitest';
import { keysToReplay } from './chart-keys';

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

const periodsOf = (count: number): readonly string[] => Array.from({ length: count }, (_, month) => `period ${String(month)}`);

describe('keysToReplay', () => {
  it.each([2, 3, 12])('puts the keyboard on the shown one of %i periods from any position', (count) => {
    const periods = periodsOf(count);
    for (const start of positions(count)) {
      for (const [wanted, shown] of periods.entries()) {
        for (const key of ['ArrowLeft', 'ArrowRight']) {
          expect(pressAll(count, { index: start, shown: false })(keysToReplay(periods, shown, key, false))).toEqual({
            index: wanted,
            shown: true,
          });
        }
      }
    }
  });

  it.each(['ArrowUp', 'Enter', 'Tab'])('replays nothing for %s', (key) => {
    expect(keysToReplay(periodsOf(3), 'period 1', key, false)).toEqual([]);
  });

  it.each([undefined, 'period 9'])('replays nothing when the period shown is %s', (shown) => {
    expect(keysToReplay(periodsOf(3), shown, 'ArrowRight', false)).toEqual([]);
  });

  it.each(['ArrowLeft', 'ArrowRight'])('opens the tooltip of a chart with one period on %s', (key) => {
    expect(keysToReplay(periodsOf(1), 'period 0', key, false)).toEqual(['Enter']);
  });

  it('leaves the tooltip of a chart with one period open', () => {
    expect(keysToReplay(periodsOf(1), 'period 0', 'ArrowRight', true)).toEqual([]);
  });
});
