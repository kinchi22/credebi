import { pointerWithin, type CollisionDetection } from '@dnd-kit/core';

export const withinShownList: CollisionDetection = (args) => {
  const hits = pointerWithin(args);
  const { pointerCoordinates } = args;
  const list = args.droppableContainers[0]?.node.current?.parentElement;
  if (pointerCoordinates === null || list === null || list === undefined) {
    return hits;
  }
  const { left, right, top, bottom } = list.getBoundingClientRect();
  const { x, y } = pointerCoordinates;
  return x >= left && x <= right && y >= top && y <= bottom ? hits : [];
};
