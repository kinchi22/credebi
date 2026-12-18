import { expect, type Locator, type Page } from '@playwright/test';
import { accountsSection, boxOf, centre, row } from './accounts';
import { CATALOGUE, type Language } from './language';

export const endedButton = (scope: Locator, name: string, shown: Language = 'en'): Locator =>
  scope.getByRole('button', { name: CATALOGUE[shown].accounts.ended(name), exact: true });

export const endedButtons = (page: Page, shown: Language = 'en'): Locator =>
  accountsSection(page, shown).getByRole('button', { name: CATALOGUE[shown].accounts.ended('') });

export const periodPanel = (
  page: Page,
  account: string,
  start: string,
  end: string,
  shown: Language = 'en',
): Locator =>
  page
    .locator('*')
    .filter({ hasText: `${start} ~ ${end}` })
    .filter({ hasNot: page.getByRole('button', { name: CATALOGUE[shown].accounts.ended(account), exact: true }) })
    .filter({ visible: true })
    .first();

export const rowName = (scope: Locator, name: string): Locator => row(scope, name).getByText(name).first();

type Line = { readonly left: number; readonly right: number; readonly top: number; readonly bottom: number };

type Textual = {
  readonly nodeType: number;
  readonly localName?: string;
  readonly textContent: string | null;
  readonly childNodes: ArrayLike<Textual>;
  readonly ownerDocument: {
    createRange(): { selectNodeContents(node: Textual): void; getClientRects(): ArrayLike<Line> };
  };
};

function lastLineOfText(element: Textual): Line | null {
  const TEXT_NODE = 3;
  const texts: Textual[] = [];
  const collect = (node: Textual): void => {
    for (const child of Array.from(node.childNodes)) {
      if (child.localName === 'button') continue;
      if (child.nodeType === TEXT_NODE && (child.textContent ?? '').trim() !== '') texts.push(child);
      else collect(child);
    }
  };
  collect(element);
  const last = texts.at(-1);
  if (last === undefined) return null;
  const range = element.ownerDocument.createRange();
  range.selectNodeContents(last);
  const rects = Array.from(range.getClientRects());
  const end = rects.at(-1);
  return end === undefined ? null : { left: end.left, right: end.right, top: end.top, bottom: end.bottom };
}

function firstLineOfText(element: Textual): Line | null {
  const TEXT_NODE = 3;
  const find = (node: Textual): Textual | null => {
    for (const child of Array.from(node.childNodes)) {
      if (child.localName === 'button') continue;
      if (child.nodeType === TEXT_NODE && (child.textContent ?? '').trim() !== '') return child;
      const inner = find(child);
      if (inner !== null) return inner;
    }
    return null;
  };
  const first = find(element);
  if (first === null) return null;
  const range = element.ownerDocument.createRange();
  range.selectNodeContents(first);
  const start = Array.from(range.getClientRects())[0];
  return start === undefined ? null : { left: start.left, right: start.right, top: start.top, bottom: start.bottom };
}

const NAME_TO_BUTTON = 12;

export async function expectRightAfterName(button: Locator, name: Locator): Promise<void> {
  const buttonBox = await boxOf(button, 'the ended button');
  const line = await name.evaluate(lastLineOfText);
  if (line === null) throw new Error('the name has no text on screen');
  const gap = buttonBox.x - line.right;
  expect(gap, 'the button does not overlap the end of the name').toBeGreaterThanOrEqual(-1);
  expect(gap, 'the button comes right after the end of the name').toBeLessThanOrEqual(NAME_TO_BUTTON);
  expect(centre(buttonBox).y, 'the button shares the last line of the name').toBeGreaterThanOrEqual(line.top);
  expect(centre(buttonBox).y, 'the button shares the last line of the name').toBeLessThanOrEqual(line.bottom);
}

export async function expectPeriodFillsPanel(panel: Locator): Promise<void> {
  const box = await boxOf(panel, 'the period panel');
  const line = await panel.evaluate(lastLineOfText);
  if (line === null) throw new Error('the period has no text on screen');
  const first = await panel.evaluate(firstLineOfText);
  if (first === null) throw new Error('the period has no text on screen');
  expect(first.top, 'the days are on one line').toBeCloseTo(line.top, 0);
  expect(first.bottom, 'the days are on one line').toBeCloseTo(line.bottom, 0);
  const before = first.left - box.x;
  const after = box.x + box.width - line.right;
  expect(Math.abs(before - after), 'the space beside the days is the same on both sides').toBeLessThanOrEqual(1);
}
