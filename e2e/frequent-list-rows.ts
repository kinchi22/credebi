import { expect, type Locator } from '@playwright/test';
import { boxOf } from './accounts';
import { isMistPale, paintedAt } from './account-row-actions';
import { templateRow, templateTitle } from './entry-templates';
import { expectRightAfterName, firstAndLastLineOfText } from './ended-account-mark';
import { amountShown } from './entries';
import { shownIn } from './recurring-entries';
import { fontsSettled, textBox } from './shares';

const START_SLACK = 1;

const INDENT_MAX = 12;

const ROOM_FOR_GAPS = 16;

export type Shown = {
  readonly title: string;
  readonly every: string;
  readonly day: string;
  readonly amount: string;
  readonly hidden?: string;
};

export async function expectBadgedRow(list: Locator, { title, every, day, amount, hidden }: Shown): Promise<void> {
  const row = templateRow(list, title);
  const name = templateTitle(row, title);
  const badge = row.getByText(every, { exact: true });
  const date = row.getByText(shownIn(day));
  const figure = row.getByText(amountShown(amount));
  for (const part of [name, badge, date, figure]) await expect(part).toBeVisible();
  await fontsSettled(row);
  const lines = await name.evaluate(firstAndLastLineOfText);
  if (lines === null) throw new Error(`the row of ${title} has no Title on screen`);
  const titleBox = await textBox(name);
  const dayBox = await textBox(date);
  const amountBox = await textBox(figure);
  const badgeBox = await boxOf(badge, `the ${every} badge of ${title}`);
  const rowBox = await boxOf(row, `the row of ${title}`);
  const menu = await boxOf(row.getByRole('button').last(), `the menu of ${title}`);
  const badgeMiddle = badgeBox.y + badgeBox.height / 2;

  if (titleBox.lines === 1 || badgeMiddle < lines.end.bottom) {
    await expectRightAfterName(badge, name);
  } else {
    expect(amountBox.left - lines.end.right, `${every} leaves the last line of ${title} only for want of room`).toBeLessThan(
      badgeBox.width + ROOM_FOR_GAPS,
    );
    expect(badgeBox.y, `${every} follows on the next line`).toBeGreaterThanOrEqual(lines.end.bottom - 2);
    expect(badgeBox.y - lines.end.bottom, `${every} is on the very next line`).toBeLessThan(lines.end.bottom - lines.end.top);
    expect(badgeBox.x - titleBox.left, `${every} does not start left of ${title}`).toBeGreaterThanOrEqual(-START_SLACK);
    expect(badgeBox.x - titleBox.left, `${every} starts where ${title} starts`).toBeLessThanOrEqual(INDENT_MAX);
  }

  expect(dayBox.top, `the day of ${title} is below its Title`).toBeGreaterThanOrEqual(titleBox.bottom - 2);
  expect(dayBox.top, `the day of ${title} is below ${every}`).toBeGreaterThanOrEqual(badgeBox.y + badgeBox.height - 2);
  expect(amountBox.bottom, `the day of ${title} is below its amount`).toBeLessThanOrEqual(dayBox.top + 2);
  const unaccounted = [title, every, amount, day, ...(hidden === undefined ? [] : [hidden])].reduce(
    (text, part) => text.replace(part, ''),
    await row.innerText(),
  );
  expect(unaccounted.replace(/[\s\p{P}]/gu, ''), `the line of ${day} holds the day alone`).toBe('');

  const amountMiddle = (amountBox.top + amountBox.bottom) / 2;
  expect(amountMiddle, `the amount of ${title} stays on the Title's first line`).toBeGreaterThan(lines.start.top);
  expect(amountMiddle, `the amount of ${title} stays on the Title's first line`).toBeLessThan(lines.start.bottom);
  expect(amountBox.left).toBeGreaterThanOrEqual(rowBox.x);
  expect(amountBox.right, `the amount of ${title} stays in the row, before the menu`).toBeLessThanOrEqual(menu.x + 1);
  expect(badgeBox.x + badgeBox.width, `${every} stays in the row, before the menu`).toBeLessThanOrEqual(menu.x + 1);
  expect(menu.x + menu.width).toBeLessThanOrEqual(rowBox.x + rowBox.width + 1);
}

const EDGE_INSIDE = 2;

const PAST_THE_CORNER = 8;

async function tintedPoints(row: Locator): Promise<readonly boolean[]> {
  const box = await boxOf(row, 'a row of the list');
  const alongTopAndBottom = [box.y + EDGE_INSIDE, box.y + box.height - EDGE_INSIDE].flatMap((y) =>
    [box.x + PAST_THE_CORNER, box.x + box.width / 2, box.x + box.width - PAST_THE_CORNER].map((x) => ({ x, y })),
  );
  const atBothEnds = [box.x + EDGE_INSIDE, box.x + box.width - EDGE_INSIDE].map((x) => ({ x, y: box.y + box.height / 2 }));
  return (await paintedAt(row.page(), [...alongTopAndBottom, ...atBothEnds])).map(isMistPale);
}

const PROBED = 8;

export async function expectWholeRowTint(row: Locator, tinted: boolean, message: string): Promise<void> {
  await expect.poll(() => tintedPoints(row), { message }).toEqual(Array.from({ length: PROBED }, () => tinted));
}
