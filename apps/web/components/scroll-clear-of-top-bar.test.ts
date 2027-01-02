import { describe, expect, it } from 'vitest';
import { scrollClearOfTopBar } from './scroll-clear-of-top-bar';
import { CLEAR_OF_TOP_BAR } from './top-bar-classes';

function fakeRow() {
  const classes = new Set<string>(['row']);
  const scrolls: { classes: string[]; options: unknown }[] = [];
  const row = {
    classList: {
      add: (name: string) => classes.add(name),
      remove: (name: string) => classes.delete(name),
    },
    scrollIntoView: (options: unknown) => {
      scrolls.push({ classes: [...classes], options });
    },
  } as unknown as Element;
  return { row, classes, scrolls };
}

describe('scrollClearOfTopBar', () => {
  it('brings the row just into view with the clearance from the Top bar', () => {
    const { row, scrolls } = fakeRow();

    scrollClearOfTopBar(row);

    expect(scrolls).toEqual([{ classes: ['row', CLEAR_OF_TOP_BAR], options: { block: 'nearest' } }]);
  });

  it('leaves the row without the clearance for every later scroll', () => {
    const { row, classes } = fakeRow();

    scrollClearOfTopBar(row);

    expect([...classes]).toEqual(['row']);
  });

  it('does nothing when there is no row', () => {
    expect(() => {
      scrollClearOfTopBar(null);
    }).not.toThrow();
  });
});
