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

type Line = { readonly right: number; readonly top: number; readonly bottom: number };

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
  return end === undefined ? null : { right: end.right, top: end.top, bottom: end.bottom };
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
