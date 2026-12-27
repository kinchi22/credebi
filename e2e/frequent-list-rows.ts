import { expect, type Locator } from '@playwright/test';
import { boxOf } from './accounts';
import { isMistPale, paintedAt } from './account-row-actions';
import { amountShown } from './entries';
import { templateRow } from './entry-templates';
import { shownIn } from './recurring-entries';

type Rect = { readonly left: number; readonly right: number; readonly top: number; readonly bottom: number };

type Fragment = { readonly text: string; readonly rects: readonly Rect[] };

type DomElement = {
  readonly parentElement: DomElement | null;
  readonly getBoundingClientRect: () => { readonly width: number };
};

type DomNode = {
  readonly nodeType: number;
  readonly textContent: string | null;
  readonly parentElement: DomElement | null;
  readonly childNodes: ArrayLike<DomNode>;
  readonly ownerDocument: {
    createRange: () => { selectNodeContents: (node: DomNode) => void; getClientRects: () => ArrayLike<Rect> };
  };
};

const fragmentsOf = (row: DomNode): readonly Fragment[] => {
  const clipped = (node: DomNode): boolean => {
    for (let holder = node.parentElement; holder !== null && holder !== (row as unknown); holder = holder.parentElement) {
      if (holder.getBoundingClientRect().width <= 1) return true;
    }
    return false;
  };
  const walk = (node: DomNode): Fragment[] => {
    if (node.nodeType !== 3) return Array.from(node.childNodes).flatMap(walk);
    const text = (node.textContent ?? '').trim();
    if (text === '' || clipped(node)) return [];
    const range = row.ownerDocument.createRange();
    range.selectNodeContents(node);
    const rects = Array.from(range.getClientRects()).map(({ left, right, top, bottom }) => ({ left, right, top, bottom }));
    return [{ text, rects }];
  };
  return walk(row);
};

const centreY = (rect: Rect): number => (rect.top + rect.bottom) / 2;

const onLineOf = (rect: Rect, line: Rect): boolean => centreY(rect) > line.top && centreY(rect) < line.bottom;

const BADGE_GAP_MAX = 24;

const ROOM_FOR_A_GAP = 16;

export type Shown = {
  readonly title: string;
  readonly every: string;
  readonly day: string;
  readonly amount: string;
};

export async function expectBadgedRow(list: Locator, { title, every, day, amount }: Shown): Promise<void> {
  const row = templateRow(list, title);
  const badge = row.getByText(every, { exact: true });
  await expect(badge).toBeVisible();
  const fragments = await row.evaluate(fragmentsOf);
  const found = (what: string, matches: (text: string) => boolean): Fragment => {
    const fragment = fragments.find(({ text }) => matches(text));
    if (fragment === undefined) throw new Error(`the row of ${title} shows no ${what}: ${JSON.stringify(fragments)}`);
    return fragment;
  };
  const lines = [...found('Title', (text) => text === title).rects].sort((one, other) => one.top - other.top || one.right - other.right);
  const first = lines[0];
  const last = lines.at(-1);
  const [repeat] = found(every, (text) => text === every).rects;
  const [dayRect] = found(day, (text) => shownIn(day).test(text)).rects;
  const [figure] = found(amount, (text) => amountShown(amount).test(text)).rects;
  if (first === undefined || last === undefined || repeat === undefined || dayRect === undefined || figure === undefined) {
    throw new Error(`the row of ${title} has a part that takes no space`);
  }
  const badgeBox = await boxOf(badge, `the ${every} badge of ${title}`);
  const rowBox = await boxOf(row, `the row of ${title}`);
  const menu = await boxOf(row.getByRole('button').last(), `the menu of ${title}`);

  expect(
    onLineOf(repeat, last) || lines.length > 1,
    `${every} is on the line of ${title}, which does not wrap`,
  ).toBe(true);
  if (onLineOf(repeat, last)) {
    expect(repeat.left, `${every} comes after the last word of ${title}`).toBeGreaterThanOrEqual(last.right - 1);
    expect(repeat.left - last.right, `${every} is right after ${title}`).toBeLessThanOrEqual(BADGE_GAP_MAX);
  } else {
    expect(figure.left - last.right, `${every} leaves the last line of ${title} only for want of room`).toBeLessThan(
      badgeBox.width + ROOM_FOR_A_GAP,
    );
    expect(repeat.top, `${every} follows on the next line`).toBeGreaterThanOrEqual(last.bottom - 2);
    expect(repeat.top - last.bottom, `${every} is on the very next line`).toBeLessThan(last.bottom - last.top);
  }
  expect(dayRect.top, `the day of ${title} is below its Title and ${every}`).toBeGreaterThanOrEqual(
    Math.max(last.bottom, repeat.bottom) - 2,
  );
  expect(
    fragments.filter(({ rects }) => rects.some((rect) => onLineOf(rect, dayRect))).map(({ text }) => text),
    `the day of ${title} has its line to itself`,
  ).toEqual([expect.stringMatching(shownIn(day))]);

  expect(onLineOf(figure, first), `the amount of ${title} stays on the Title's first line`).toBe(true);
  expect(figure.left).toBeGreaterThanOrEqual(rowBox.x);
  expect(figure.right, `the amount of ${title} stays in the row, before the menu`).toBeLessThanOrEqual(menu.x + 1);
  expect(badgeBox.x + badgeBox.width, `${every} stays in the row, before the menu`).toBeLessThanOrEqual(menu.x + 1);
  expect(menu.x + menu.width).toBeLessThanOrEqual(rowBox.x + rowBox.width + 1);
}

export async function titleLines(list: Locator, title: string): Promise<number> {
  const fragments = await templateRow(list, title).evaluate(fragmentsOf);
  const rects = fragments.find(({ text }) => text === title)?.rects ?? [];
  return new Set(rects.map(({ top }) => Math.round(top))).size;
}

const EDGE_INSIDE = 2;

async function tintedPoints(row: Locator): Promise<readonly boolean[]> {
  const box = await boxOf(row, 'a row of the list');
  const points = [box.y + EDGE_INSIDE, box.y + box.height - EDGE_INSIDE].flatMap((y) =>
    [box.x + EDGE_INSIDE, box.x + box.width / 2, box.x + box.width - EDGE_INSIDE].map((x) => ({ x, y })),
  );
  return (await paintedAt(row.page(), points)).map(isMistPale);
}

const ALL_SIX = 6;

export async function expectWholeRowTint(row: Locator, tinted: boolean, message: string): Promise<void> {
  await expect.poll(() => tintedPoints(row), { message }).toEqual(Array.from({ length: ALL_SIX }, () => tinted));
}
