import { expect, type Locator, type Page } from '@playwright/test';
import { accountsSection, boxOf, centre, row } from './accounts';
import { CATALOGUE, type Language } from './language';

export const endedButton = (scope: Locator, name: string, shown: Language = 'en'): Locator =>
  scope.getByRole('button', { name: CATALOGUE[shown].accounts.ended(name), exact: true });

export const endedButtons = (page: Page, shown: Language = 'en'): Locator =>
  accountsSection(page, shown).getByRole('button', { name: CATALOGUE[shown].accounts.ended('') });

export const periodPanel = (page: Page, button: Locator, start: string, end: string): Locator =>
  page.locator('*').filter({ hasText: `${start} ~ ${end}` }).filter({ hasNot: button }).first();

export const rowName = (scope: Locator, name: string): Locator => row(scope, name).getByText(name).first();

export const colourOf = async (locator: Locator): Promise<string> =>
  String(await locator.evaluate('(element) => getComputedStyle(element).color'));

export async function expectBesideName(button: Locator, name: Locator, edit: Locator): Promise<void> {
  const buttonBox = await boxOf(button, 'the ended button');
  const nameBox = await boxOf(name, 'the name');
  const editBox = await boxOf(edit, 'the Edit button');
  expect(buttonBox.x, 'the button comes after the start of the name').toBeGreaterThan(nameBox.x);
  expect(buttonBox.x, 'the button comes before Edit').toBeLessThan(editBox.x);
  expect(centre(buttonBox).y, 'the button shares the name\'s line').toBeGreaterThanOrEqual(nameBox.y);
  expect(centre(buttonBox).y, 'the button shares the name\'s line').toBeLessThanOrEqual(nameBox.y + nameBox.height);
}

export async function holdSaves(page: Page): Promise<{ readonly held: () => number; readonly release: () => void }> {
  let held = 0;
  let release: () => void = () => undefined;
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(
    (url) => url.pathname === '/settings',
    async (route) => {
      if (route.request().method() !== 'POST' || (await route.request().headerValue('next-action')) === null) {
        await route.fallback();
        return;
      }
      held += 1;
      await released;
      await route.continue();
    },
  );
  return { held: () => held, release };
}
