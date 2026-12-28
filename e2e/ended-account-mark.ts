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

type Rect = { readonly left: number; readonly right: number; readonly top: number; readonly bottom: number };

type Lines = {
  readonly start: { readonly left: number; readonly top: number; readonly bottom: number };
  readonly end: { readonly right: number; readonly top: number; readonly bottom: number };
};

type Textual = {
  readonly nodeType: number;
  readonly localName?: string;
  readonly textContent: string | null;
  readonly childNodes: ArrayLike<Textual>;
  readonly ownerDocument: {
    createRange(): { selectNodeContents(node: Textual): void; getClientRects(): ArrayLike<Rect> };
  };
};

export function firstAndLastLineOfText(element: Textual, only?: string): Lines | null {
  const TEXT_NODE = 3;
  const texts: Textual[] = [];
  const collect = (node: Textual): void => {
    for (const child of Array.from(node.childNodes)) {
      if (child.localName === 'button') continue;
      const text = (child.textContent ?? '').trim();
      if (child.nodeType !== TEXT_NODE) collect(child);
      else if (text !== '' && text === (only ?? text)) texts.push(child);
    }
  };
  collect(element);
  const first = texts.at(0);
  const last = texts.at(-1);
  if (first === undefined || last === undefined) return null;
  const rectsOf = (node: Textual): Rect[] => {
    const range = element.ownerDocument.createRange();
    range.selectNodeContents(node);
    return Array.from(range.getClientRects());
  };
  const start = rectsOf(first).at(0);
  const end = rectsOf(last).at(-1);
  if (start === undefined || end === undefined) return null;
  return {
    start: { left: start.left, top: start.top, bottom: start.bottom },
    end: { right: end.right, top: end.top, bottom: end.bottom },
  };
}

const NAME_TO_BUTTON = 12;

type AfterName = { readonly what?: string; readonly only?: string; readonly within?: number };

export async function expectRightAfterName(
  button: Locator,
  name: Locator,
  { what = 'the ended button', only, within = NAME_TO_BUTTON }: AfterName = {},
): Promise<void> {
  const buttonBox = await boxOf(button, what);
  const lines = await name.evaluate(firstAndLastLineOfText, only);
  if (lines === null) throw new Error('the name has no text on screen');
  const line = lines.end;
  const gap = buttonBox.x - line.right;
  expect(gap, `${what} does not overlap the end of the name`).toBeGreaterThanOrEqual(-1);
  expect(gap, `${what} comes right after the end of the name`).toBeLessThanOrEqual(within);
  expect(centre(buttonBox).y, `${what} shares the last line of the name`).toBeGreaterThanOrEqual(line.top);
  expect(centre(buttonBox).y, `${what} shares the last line of the name`).toBeLessThanOrEqual(line.bottom);
}

export async function expectEvenSpaceAroundDays(panel: Locator): Promise<void> {
  await panel.page().evaluate('document.fonts.ready');
  const box = await boxOf(panel, 'the period panel');
  const lines = await panel.evaluate(firstAndLastLineOfText);
  if (lines === null) throw new Error('the period has no text on screen');
  expect(lines.start.top, 'the days are on one line').toBeCloseTo(lines.end.top, 0);
  expect(lines.start.bottom, 'the days are on one line').toBeCloseTo(lines.end.bottom, 0);
  const before = lines.start.left - box.x;
  const after = box.x + box.width - lines.end.right;
  expect(Math.abs(before - after), 'the space beside the days is the same on both sides').toBeLessThanOrEqual(1);
}
