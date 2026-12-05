import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nameForExpansion } from './entry-expansion-names';

class FakeElement {
  readonly style = { viewTransitionName: '', viewTransitionClass: '' };
  nextElementSibling: FakeElement | null = null;
  constructor(
    private readonly top = 0,
    private readonly height = 0,
    private readonly lines: readonly FakeElement[] = [],
  ) {}
  getBoundingClientRect(): { top: number; height: number } {
    return { top: this.top, height: this.height };
  }
  querySelectorAll(selector: string): FakeElement[] {
    return selector === 'li' ? [...this.lines] : [];
  }
}

function listOf(tops: readonly number[], lines: readonly FakeElement[] = [], height = 0): FakeElement[] {
  const entries = tops.map((top, index) => new FakeElement(top, height, index === 0 ? lines : []));
  entries.forEach((entry, index) => {
    entry.nextElementSibling = entries[index + 1] ?? null;
  });
  return entries;
}

const named = (elements: readonly FakeElement[]): FakeElement[] =>
  elements.filter((element) => element.style.viewTransitionName !== '');

beforeEach(() => {
  vi.stubGlobal('HTMLElement', FakeElement);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('nameForExpansion', () => {
  it('names the Entry, its lines and the Entries on screen below it with distinct names', () => {
    const lines = [new FakeElement(), new FakeElement()];
    const list = listOf([0, 300, 600, 900, 1200], lines);

    nameForExpansion(list[0] as unknown as HTMLElement, 800, false);

    const names = [...named(list), ...lines].map((element) => element.style.viewTransitionName);
    expect(names).toHaveLength(5);
    expect(new Set(names).size).toBe(5);
  });

  it('names nothing off screen below the Entry', () => {
    const list = listOf([0, 300, 800, 1200]);

    nameForExpansion(list[0] as unknown as HTMLElement, 800, false);

    expect(named(list)).toEqual([list[0], list[1]]);
  });

  it('names no Entry above the one that expands', () => {
    const list = listOf([-300, 0, 300]);

    nameForExpansion(list[1] as unknown as HTMLElement, 800, false);

    expect(named(list)).toEqual([list[1], list[2]]);
  });

  it('classes the Entries and the lines apart', () => {
    const lines = [new FakeElement()];
    const list = listOf([0, 300], lines);

    nameForExpansion(list[0] as unknown as HTMLElement, 800, false);

    expect(list.map((entry) => entry.style.viewTransitionClass)).toEqual(['entry-expansion', 'entry-expansion']);
    expect(lines[0]?.style.viewTransitionClass).toBe('entry-expansion-line');
  });

  it('leaves nothing named once cleared', () => {
    const lines = [new FakeElement()];
    const list = listOf([0, 300, 600], lines);

    nameForExpansion(list[0] as unknown as HTMLElement, 800, false)();

    expect(named([...list, ...lines])).toEqual([]);
    expect([...list, ...lines].map((element) => element.style.viewTransitionClass)).toEqual(['', '', '', '']);
  });

  it('names the Entries that a collapse brings onto the screen', () => {
    const list = listOf([0, 300, 800, 1000, 1400], [], 300);

    nameForExpansion(list[0] as unknown as HTMLElement, 800, true);

    expect(named(list)).toEqual([list[0], list[1], list[2], list[3]]);
  });

  it('keeps the names of the latest transition when an earlier one settles late', () => {
    const list = listOf([0, 300, 600]);
    const earlier = nameForExpansion(list[0] as unknown as HTMLElement, 800, false);

    nameForExpansion(list[1] as unknown as HTMLElement, 800, false);
    earlier();

    expect(named(list)).toEqual([list[1], list[2]]);
    expect(list[1]?.style.viewTransitionName).toBe('entry-expansion-toggled');
  });

  it('names the toggled Entry once when it is toggled again mid-transition', () => {
    const list = listOf([0, 300]);
    const first = nameForExpansion(list[0] as unknown as HTMLElement, 800, false);

    nameForExpansion(list[0] as unknown as HTMLElement, 800, true);
    first();

    expect(list[0]?.style.viewTransitionName).toBe('entry-expansion-toggled');
  });
});
