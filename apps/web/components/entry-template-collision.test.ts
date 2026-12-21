import { describe, expect, it } from 'vitest';
import { withinShownList } from './entry-template-collision';

type Rect = { top: number; left: number; right: number; bottom: number; width: number; height: number };

const rect = (top: number, bottom: number): Rect => ({ top, bottom, left: 0, right: 100, width: 100, height: bottom - top });

const LIST: Rect = { top: 10, bottom: 70, left: 10, right: 90, width: 80, height: 60 };

type Parent = { getBoundingClientRect: () => Rect } | null;

function detect(
  pointer: { x: number; y: number } | null,
  parent: Parent = { getBoundingClientRect: () => LIST },
  containers = 3,
): readonly string[] {
  const rows = [rect(0, 40), rect(40, 80), rect(80, 120)];
  const held = rows.slice(0, containers).map((_, index) => ({
    id: String(index),
    disabled: false,
    node: { current: { parentElement: parent } },
  }));
  const droppableRects = new Map(rows.map((each, index) => [String(index), each]));
  const found = withinShownList({
    active: {},
    collisionRect: rect(0, 40),
    droppableRects,
    droppableContainers: held,
    pointerCoordinates: pointer,
  } as never);
  return found.map(({ id }) => String(id));
}

describe('withinShownList', () => {
  it('answers the row under the pointer when the pointer is in what the list shows', () => {
    expect(detect({ x: 50, y: 60 })).toEqual(['1']);
  });

  it('answers nothing for a row scrolled out of the shown list, however the pointer is over it', () => {
    expect(detect({ x: 50, y: 100 })).toEqual([]);
    expect(detect({ x: 50, y: 71 })).toEqual([]);
  });

  it('answers nothing when the pointer is to the side of the list, over a row', () => {
    expect(detect({ x: 91, y: 30 })).toEqual([]);
    expect(detect({ x: 9, y: 30 })).toEqual([]);
  });

  it('answers nothing above the list, over a row', () => {
    expect(detect({ x: 50, y: 9 })).toEqual([]);
  });

  it('answers the row at every edge of the list', () => {
    expect(detect({ x: 10, y: 10 })).toEqual(['0']);
    expect(detect({ x: 90, y: 10 })).toEqual(['0']);
    expect(detect({ x: 10, y: 70 })).toEqual(['1']);
    expect(detect({ x: 90, y: 70 })).toEqual(['1']);
  });

  it('answers what the pointer finds when there is no list to measure', () => {
    expect(detect({ x: 50, y: 100 }, null)).toEqual(['2']);
    expect(detect({ x: 50, y: 100 }, null, 0)).toEqual([]);
  });

  it('answers what the pointer finds when the first row is not in the page', () => {
    const rows = [rect(80, 120)];
    const found = withinShownList({
      active: {},
      collisionRect: rect(0, 40),
      droppableRects: new Map([['0', rows[0]]]),
      droppableContainers: [{ id: '0', disabled: false, node: { current: null } }],
      pointerCoordinates: { x: 50, y: 100 },
    } as never);

    expect(found.map(({ id }) => String(id))).toEqual(['0']);
  });

  it('answers nothing without a pointer', () => {
    expect(detect(null)).toEqual([]);
  });
});
