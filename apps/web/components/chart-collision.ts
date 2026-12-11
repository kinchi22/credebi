import { pointerWithin, type Collision, type CollisionDetection, type DroppableContainer } from '@dnd-kit/core';
import type { AccountType, ChartNodeRef, ChartPlace } from '@repo/contracts';
import { measuredHits, type ChartDropTarget } from './chart-drop';

export type NodeData = {
  readonly node: ChartNodeRef;
  readonly place: ChartPlace;
};

export type TargetData = {
  readonly target: ChartDropTarget;
};

type Holder = { readonly data: { readonly current?: unknown } };

export const nodeData = (holder: Holder): NodeData | undefined => {
  const data = holder.data.current as Partial<NodeData> | undefined;
  return data?.node === undefined ? undefined : (data as NodeData);
};

export const targetOf = (holder: Holder): ChartDropTarget | undefined =>
  (holder.data.current as Partial<TargetData> | undefined)?.target;

const typeOf = (target: ChartDropTarget): AccountType =>
  target.on === 'heading' ? target.accountType : target.place.accountType;

const topLevel = (target: ChartDropTarget): boolean =>
  target.on !== 'heading' && target.place.groupId === null;

type Keep = (target: ChartDropTarget) => boolean;

const firstHit = (
  args: Parameters<CollisionDetection>[0],
  detect: CollisionDetection,
  keep: Keep,
): Collision[] =>
  detect({
    ...args,
    droppableContainers: args.droppableContainers.filter((container: DroppableContainer) => {
      const target = targetOf(container);
      return target !== undefined && keep(target);
    }),
  });

const accountRowOrHeading: Keep = (target) =>
  target.on === 'heading' || (target.on === 'row' && target.node.kind === 'account');

export const collide: CollisionDetection = (args) => {
  const moving = nodeData(args.active);
  if (moving === undefined) {
    return [];
  }
  const ofType = (keep: Keep): Keep => (target) =>
    typeOf(target) === moving.place.accountType && keep(target);

  const searches: readonly [CollisionDetection, Keep][] =
    moving.node.kind === 'group'
      ? [
          [pointerWithin, ofType(topLevel)],
        ]
      : [
          [pointerWithin, ofType(accountRowOrHeading)],
          [pointerWithin, ofType((target) => target.on === 'end')],
        ];
  for (const [detect, keep] of searches) {
    const hit = firstHit(args, detect, keep);
    if (hit.length > 0) {
      return measuredHits(hit, args.pointerCoordinates, args.droppableRects);
    }
  }
  return [];
};
