import { describe, expect, it } from 'vitest';
import { answerToKey, createTooltipSender } from './chart-keys';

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
  const sender = createTooltipSender();
  const heard: unknown[] = [];
  const stop = sender.subscribe(() => heard.push(sender.read()));
  return { sender, heard, stop };
};

describe('createTooltipSender', () => {
  it('has sent nothing at first', () => {
    expect(createTooltipSender().read()).toEqual({ session: 0, turn: 0, open: false, height: 0 });
  });

  it('opens a session on a starting send, and takes a turn in it on each later one', () => {
    const { sender, heard } = heardFrom();

    sender.send(true, 200);
    sender.send(false, 240);
    sender.send(true, 200);

    expect(heard).toEqual([
      { session: 1, turn: 1, open: true, height: 200 },
      { session: 1, turn: 2, open: true, height: 240 },
      { session: 2, turn: 3, open: true, height: 200 },
    ]);
  });

  it('closes what is open once, and nothing when nothing is open', () => {
    const { sender, heard } = heardFrom();

    sender.close();
    sender.send(true, 200);
    sender.close();
    sender.close();

    expect(heard).toEqual([
      { session: 1, turn: 1, open: true, height: 200 },
      { session: 1, turn: 1, open: false, height: 200 },
    ]);
  });

  it('is heard no more once the listener stops', () => {
    const { sender, heard, stop } = heardFrom();

    stop();
    sender.send(true, 200);

    expect(heard).toEqual([]);
  });
});
