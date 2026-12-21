import { type KeyboardCoordinateGetter } from '@dnd-kit/core';
import { type EntryTemplateId, type MoveEntryTemplateInput } from '@repo/contracts';

export function landingOf(
  ids: readonly EntryTemplateId[],
  moving: string,
  over: string | undefined,
): MoveEntryTemplateInput | undefined {
  const from = ids.findIndex((id) => id === moving);
  const to = ids.findIndex((id) => id === over);
  const id = ids[from];
  if (id === undefined || to < 0 || from === to) {
    return undefined;
  }
  return { id, before: to > from ? (ids[to + 1] ?? null) : (ids[to] ?? null) };
}

export const stepBetweenRows: KeyboardCoordinateGetter = (
  event,
  { context: { droppableRects, collisionRect }, currentCoordinates },
) => {
  const step = event.code === 'ArrowDown' ? 1 : event.code === 'ArrowUp' ? -1 : 0;
  if (step === 0 || collisionRect === null) {
    return undefined;
  }
  const rows = [...droppableRects.values()].sort((first, second) => first.top - second.top);
  const middle = collisionRect.top + collisionRect.height / 2;
  const nearest = rows.reduce(
    (best, row, index) =>
      Math.abs(row.top + row.height / 2 - middle) < Math.abs((rows[best]?.top ?? 0) + (rows[best]?.height ?? 0) / 2 - middle)
        ? index
        : best,
    0,
  );
  const target = rows[nearest + step];
  return target === undefined
    ? undefined
    : { x: currentCoordinates.x, y: target.top + target.height / 2 - collisionRect.height / 2 };
};
