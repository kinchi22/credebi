import type { AccountGroupId, AccountId, ChartNodeRef } from '@repo/contracts';
import { describe, expect, it } from 'vitest';
import { collide } from './chart-collision';
import { measuredOf, type ChartDropTarget } from './chart-drop';

const CASH = '01920000-0000-7000-8000-00000000c001' as AccountId;
const BANK = '01920000-0000-7000-8000-00000000c002' as AccountId;
const CARD = '01920000-0000-7000-8000-00000000c003' as AccountId;
const FUNDS = '01920000-0000-7000-8000-00000000b001' as AccountGroupId;
const LOANS = '01920000-0000-7000-8000-00000000b002' as AccountGroupId;

const asset = { accountType: 'asset', groupId: null } as const;
const inFunds = { accountType: 'asset', groupId: FUNDS } as const;
const liability = { accountType: 'liability', groupId: null } as const;

type Box = { readonly left: number; readonly top: number; readonly width: number; readonly height: number };

const rectOf = ({ left, top, width, height }: Box) => ({
  left,
  top,
  width,
  height,
  right: left + width,
  bottom: top + height,
});

const droppable = (id: string, target: ChartDropTarget, box: Box) => ({
  id,
  data: { current: { target } },
  rect: { current: rectOf(box) },
  disabled: false,
  node: { current: null },
});

const accountRow = (id: AccountId, place: typeof asset | typeof inFunds | typeof liability, box: Box) =>
  droppable(id, { on: 'row', place, node: { kind: 'account', id }, next: null }, box);

const SCENE = [
  { id: 'bare', data: { current: undefined }, rect: { current: rectOf({ left: 300, top: 0, width: 100, height: 100 }) }, disabled: false, node: { current: null } },
  accountRow(CASH, asset, { left: 0, top: 0, width: 100, height: 40 }),
  droppable('funds-row', { on: 'row', place: asset, node: { kind: 'group', id: FUNDS }, next: null }, {
    left: 0,
    top: 40,
    width: 100,
    height: 80,
  }),
  droppable('funds-heading', { on: 'heading', accountType: 'asset', groupId: FUNDS }, {
    left: 0,
    top: 40,
    width: 100,
    height: 20,
  }),
  accountRow(BANK, inFunds, { left: 0, top: 60, width: 100, height: 30 }),
  droppable('funds-end', { on: 'end', place: inFunds }, { left: 0, top: 60, width: 100, height: 60 }),
  droppable('asset-end', { on: 'end', place: asset }, { left: 0, top: 120, width: 100, height: 24 }),
  droppable('loans-heading', { on: 'heading', accountType: 'liability', groupId: LOANS }, {
    left: 120,
    top: 0,
    width: 100,
    height: 20,
  }),
  accountRow(CARD, liability, { left: 120, top: 20, width: 100, height: 40 }),
  droppable('liability-end', { on: 'end', place: liability }, { left: 120, top: 60, width: 100, height: 24 }),
];

const detect = (moving: ChartNodeRef, place: typeof asset, x: number, y: number) => {
  const rects = new Map(SCENE.map((container) => [container.id, container.rect.current]));
  return collide({
    active: { id: moving.id, data: { current: { node: moving, place } } },
    collisionRect: rectOf({ left: x, top: y, width: 10, height: 10 }),
    droppableRects: rects,
    droppableContainers: SCENE,
    pointerCoordinates: { x, y },
  } as unknown as Parameters<typeof collide>[0]);
};

const account: ChartNodeRef = { kind: 'account', id: CASH };
const group: ChartNodeRef = { kind: 'group', id: FUNDS };

const ids = (hits: readonly { readonly id: string | number }[]): string[] => hits.map((hit) => String(hit.id));

describe('collide for an Account', () => {
  it('finds the Account row under the pointer', () => {
    expect(ids(detect(account, asset, 50, 20))).toEqual([CASH]);
  });

  it('finds an Account row in a group', () => {
    expect(ids(detect(account, asset, 50, 80))).toEqual([BANK]);
  });

  it('prefers a group heading to the group row it sits on', () => {
    expect(ids(detect(account, asset, 50, 50))).toEqual(['funds-heading']);
  });

  it('finds the end of a group below its last Account', () => {
    expect(ids(detect(account, asset, 50, 100))).toEqual(['funds-end']);
  });

  it('finds the drop zone after the Account type', () => {
    expect(ids(detect(account, asset, 50, 130))).toEqual(['asset-end']);
  });

  it('finds nothing over a row, heading or drop zone of the Account type beside it', () => {
    expect(detect(account, asset, 150, 40)).toEqual([]);
    expect(detect(account, asset, 150, 10)).toEqual([]);
    expect(detect(account, asset, 150, 70)).toEqual([]);
  });

  it('finds nothing where no droppable lies, however near a row of its own type is', () => {
    expect(detect(account, asset, 110, 20)).toEqual([]);
    expect(detect(account, asset, 50, 200)).toEqual([]);
  });

  it('finds nothing over a droppable that is no drop target', () => {
    expect(detect(account, asset, 350, 50)).toEqual([]);
  });

  it('carries where the pointer is over the found droppable', () => {
    const [hit] = detect(account, asset, 50, 20);
    expect(measuredOf(hit)).toEqual({ span: { top: 0, height: 40 }, pointer: 20 });
  });
});

describe('collide for an Account group', () => {
  it('finds the top level row under the pointer, group rows included', () => {
    expect(ids(detect(group, asset, 50, 20))).toEqual([CASH]);
    expect(ids(detect(group, asset, 50, 110))).toEqual(['funds-row']);
  });

  it('finds the drop zone after the Account type', () => {
    expect(ids(detect(group, asset, 50, 130))).toEqual(['asset-end']);
  });

  it('never finds a heading or a group row of another Account type', () => {
    expect(detect(group, asset, 150, 10)).toEqual([]);
    expect(detect(group, asset, 150, 40)).toEqual([]);
  });
});

describe('collide for something that is not dragged from the chart', () => {
  it('finds nothing', () => {
    const rects = new Map(SCENE.map((container) => [container.id, container.rect.current]));
    const hits = collide({
      active: { id: 'x', data: { current: undefined } },
      collisionRect: rectOf({ left: 50, top: 20, width: 10, height: 10 }),
      droppableRects: rects,
      droppableContainers: SCENE,
      pointerCoordinates: { x: 50, y: 20 },
    } as unknown as Parameters<typeof collide>[0]);
    expect(hits).toEqual([]);
  });
});
