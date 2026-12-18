import { expect, type Locator, type Page } from '@playwright/test';
import { accountsSection, row } from './accounts';
import { CATALOGUE, type Language } from './language';

export const endedButton = (scope: Locator, name: string, shown: Language = 'en'): Locator =>
  scope.getByRole('button', { name: CATALOGUE[shown].accounts.ended(name), exact: true });

export const endedButtons = (page: Page, shown: Language = 'en'): Locator =>
  accountsSection(page, shown).getByRole('button', { name: CATALOGUE[shown].accounts.ended('') });

export const period = (page: Page, start: string, end: string): Locator =>
  page.getByText(`${start} ~ ${end}`, { exact: true });

export const nameOfAccount = (scope: Locator, name: string, shown: Language = 'en'): Locator =>
  row(scope, name, shown).getByText(name, { exact: true }).first();

export const colourOf = async (locator: Locator): Promise<string> =>
  String(await locator.evaluate('(element) => getComputedStyle(element).color'));

export async function expectJustAfterName(button: Locator, name: Locator): Promise<void> {
  const buttonBox = await button.boundingBox();
  const nameBox = await name.boundingBox();
  if (buttonBox === null || nameBox === null) throw new Error('the name and its button are not on screen');
  expect(buttonBox.x, 'the button sits to the right of the name').toBeGreaterThanOrEqual(nameBox.x + nameBox.width - 1);
  expect(buttonBox.x - (nameBox.x + nameBox.width), 'the button sits right after the name').toBeLessThanOrEqual(24);
  const buttonMiddle = buttonBox.y + buttonBox.height / 2;
  expect(buttonMiddle).toBeGreaterThanOrEqual(nameBox.y);
  expect(buttonMiddle).toBeLessThanOrEqual(nameBox.y + nameBox.height);
}
