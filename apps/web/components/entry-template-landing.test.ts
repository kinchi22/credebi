import { describe, expect, it } from 'vitest';
import { entryTemplateIdSchema, type EntryTemplateId } from '@repo/contracts';
import { landingOf, stepBetweenRows } from './entry-template-landing';

const idOf = (n: number): EntryTemplateId =>
  entryTemplateIdSchema.parse(`01920000-0000-7000-8000-00000000000${String(n)}`);
const [A, B, C, D] = [idOf(1), idOf(2), idOf(3), idOf(4)] as const;
const IDS = [A, B, C, D];

describe('landingOf', () => {
  it('lands a template dropped on a row above it before that row', () => {
    expect(landingOf(IDS, D, B)).toEqual({ id: D, before: B });
    expect(landingOf(IDS, B, A)).toEqual({ id: B, before: A });
  });

  it('lands a template dropped on a row below it after that row', () => {
    expect(landingOf(IDS, A, B)).toEqual({ id: A, before: C });
    expect(landingOf(IDS, A, C)).toEqual({ id: A, before: D });
  });

  it('lands a template dropped on the last row last', () => {
    expect(landingOf(IDS, A, D)).toEqual({ id: A, before: null });
  });

  it('lands nowhere when dropped on itself, on nothing or on an unknown row', () => {
    expect(landingOf(IDS, B, B)).toBeUndefined();
    expect(landingOf(IDS, B, undefined)).toBeUndefined();
    expect(landingOf(IDS, B, 'unknown')).toBeUndefined();
    expect(landingOf(IDS, 'unknown', B)).toBeUndefined();
  });
});

type Rect = { top: number; height: number };

const ROWS: readonly Rect[] = [
  { top: 0, height: 40 },
  { top: 40, height: 40 },
  { top: 80, height: 40 },
];

function step(code: string, held: Rect): { x: number; y: number } | undefined {
  const droppableRects = new Map([...ROWS].reverse().map((row, index) => [String(index), row]));
  const call = stepBetweenRows as unknown as (
    event: { code: string },
    args: { context: { droppableRects: Map<string, Rect>; collisionRect: Rect | null }; currentCoordinates: { x: number; y: number } },
  ) => { x: number; y: number } | undefined;
  return call({ code }, { context: { droppableRects, collisionRect: held }, currentCoordinates: { x: 7, y: held.top } });
}

describe('stepBetweenRows', () => {
  it('centres a row held over the first one on the second when the down arrow is pressed', () => {
    expect(step('ArrowDown', { top: 0, height: 40 })).toEqual({ x: 7, y: 40 });
  });

  it('steps from wherever the held row is, one row at a time', () => {
    expect(step('ArrowDown', { top: 40, height: 40 })).toEqual({ x: 7, y: 80 });
    expect(step('ArrowUp', { top: 80, height: 40 })).toEqual({ x: 7, y: 40 });
  });

  it('allows for a held row of another height than the row it centres on', () => {
    expect(step('ArrowDown', { top: 5, height: 30 })).toEqual({ x: 7, y: 45 });
  });

  it('counts a held row whose middle is on the top edge of a row as over that row', () => {
    expect(step('ArrowDown', { top: 20, height: 40 })).toEqual({ x: 7, y: 80 });
  });

  it('does not step past the first or the last row', () => {
    expect(step('ArrowUp', { top: 0, height: 40 })).toBeUndefined();
    expect(step('ArrowDown', { top: 80, height: 40 })).toBeUndefined();
  });

  it('ignores every other key and a held row not measured yet', () => {
    expect(step('ArrowLeft', { top: 40, height: 40 })).toBeUndefined();
    expect(step('ArrowRight', { top: 40, height: 40 })).toBeUndefined();
    const call = stepBetweenRows as unknown as (event: { code: string }, args: unknown) => unknown;
    expect(
      call({ code: 'ArrowDown' }, { context: { droppableRects: new Map(), collisionRect: null }, currentCoordinates: { x: 0, y: 0 } }),
    ).toBeUndefined();
  });
});
