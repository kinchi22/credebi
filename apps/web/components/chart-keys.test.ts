import { describe, expect, it } from 'vitest';
import { answerToKey, createKeyTooltip } from './chart-keys';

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

const heardFrom = () => {
  const tooltip = createKeyTooltip();
  const heard: unknown[] = [];
  const stop = tooltip.subscribe(() => heard.push(tooltip.read()));
  return { tooltip, heard, stop };
};

describe('createKeyTooltip', () => {
  it('has shown nothing at first, and leaves the chart to the pointer', () => {
    const tooltip = createKeyTooltip();

    expect(tooltip.read()).toEqual({ session: 0, turn: 0, open: false, height: 0 });
    expect(tooltip.keysDrive()).toBe(false);
  });

  it('opens a session on the first show, and takes a turn in it on each later one', () => {
    const { tooltip, heard } = heardFrom();

    tooltip.show(200);
    tooltip.show(240);

    expect(heard).toEqual([
      { session: 1, turn: 1, open: true, height: 200 },
      { session: 1, turn: 2, open: true, height: 240 },
    ]);
  });

  it('closes what is open once, and nothing when nothing is open', () => {
    const { tooltip, heard } = heardFrom();

    tooltip.close();
    tooltip.show(200);
    tooltip.close();
    tooltip.close();

    expect(heard).toEqual([
      { session: 1, turn: 1, open: true, height: 200 },
      { session: 1, turn: 1, open: false, height: 200 },
    ]);
  });

  it('lets the keys drive once they take over', () => {
    const tooltip = createKeyTooltip();

    tooltip.takeOver();

    expect(tooltip.keysDrive()).toBe(true);
  });

  it('closes what the keys showed once the pointer takes over, and starts a new session on the next key', () => {
    const { tooltip, heard } = heardFrom();

    tooltip.takeOver();
    tooltip.show(200);
    tooltip.yieldToPointer();

    expect(tooltip.keysDrive()).toBe(false);
    expect(tooltip.read()).toEqual({ session: 1, turn: 1, open: false, height: 200 });

    tooltip.show(200);

    expect(heard.at(-1)).toEqual({ session: 2, turn: 2, open: true, height: 200 });
  });

  it('is heard no more once the listener stops', () => {
    const { tooltip, heard, stop } = heardFrom();

    stop();
    tooltip.show(200);

    expect(heard).toEqual([]);
  });
});
