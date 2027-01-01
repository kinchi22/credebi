import { describe, expect, it } from 'vitest';
import { answerToKey } from './chart-keys';

const periodsOf = (count: number): readonly string[] => Array.from({ length: count }, (_, month) => `period ${String(month)}`);

describe('answerToKey', () => {
  it.each([
    ['ArrowRight', 'period 0', 1],
    ['ArrowRight', 'period 1', 2],
    ['ArrowLeft', 'period 2', 1],
    ['ArrowLeft', 'period 1', 0],
  ])('moves %s from %s to the next period that way', (key, shown, index) => {
    expect(answerToKey(periodsOf(3), shown, key, true)).toBe(index);
  });

  it.each([
    ['ArrowLeft', 'period 0', 0],
    ['ArrowRight', 'period 2', 2],
  ])('stays on the end period on %s from %s', (key, shown, index) => {
    expect(answerToKey(periodsOf(3), shown, key, false)).toBe(index);
  });

  it.each(['ArrowUp', 'Enter', 'Tab'])('answers nothing for %s', (key) => {
    expect(answerToKey(periodsOf(3), 'period 1', key, false)).toBeUndefined();
  });

  it.each([undefined, 'period 9'])('answers nothing when the period shown is %s', (shown) => {
    expect(answerToKey(periodsOf(3), shown, 'ArrowRight', false)).toBeUndefined();
  });

  it.each(['ArrowLeft', 'ArrowRight'])('reopens the tooltip of a chart with one period on %s', (key) => {
    expect(answerToKey(periodsOf(1), 'period 0', key, false)).toBe('Enter');
  });

  it('leaves the tooltip of a chart with one period open', () => {
    expect(answerToKey(periodsOf(1), 'period 0', 'ArrowRight', true)).toBeUndefined();
  });
});
