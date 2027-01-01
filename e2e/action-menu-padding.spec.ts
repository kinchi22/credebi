import { randomUUID } from 'node:crypto';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { boxOf, BOOKS_OPEN } from './accounts';
import {
  entryMenu,
  entryMenuButton,
  entryMenuItem,
  listedEntry,
  memoOf,
  openEntryForm,
  openEntryMenu,
  postEntries,
  titled,
} from './entries';
import { openList, rowMenuButton, saveTemplates, uniqueTitle } from './entry-templates';
import { arrowDownTo, languageSwitch, switchChoice, switchMenu } from './language';
import { recurring } from './recurring-entries';
import { SIGN_IN_PATH } from './routes';
import { LATE_FRAMES } from './search-pending';
import { signIn } from './session';
import { waitFrames } from './viewport';

const INSIDE_THE_PADDING = 2;

async function expectPaddingKeepsFocus(page: Page, menu: Locator, item: Locator, button: Locator): Promise<void> {
  await arrowDownTo(page, item);
  const box = await boxOf(menu, 'the open menu');

  await menu.click({ position: { x: box.width / 2, y: INSIDE_THE_PADDING } });

  await waitFrames(page, LATE_FRAMES);
  await expect(item).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(button).toBeFocused();
}

test('keeps the focus on its item after a press on the padding of a menu in an Entry\'s row and in the frequent entries list', async ({ page }) => {
  test.slow();
  const title = uniqueTitle('Often');
  const memo = memoOf(`Row ${randomUUID()}`);
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await openEntryForm(page, 'Two-line mode');
  await saveTemplates(page, 'Two-line mode', [recurring(title)]);
  await postEntries(page, [titled(uniqueTitle('Posted'), memo, '2026-09-15')]);
  await page.goto('/entries');

  await test.step('in an Entry\'s row', async () => {
    const entry = listedEntry(page, memo);
    await openEntryMenu(entry);
    await expectPaddingKeepsFocus(page, entryMenu(page), entryMenuItem(page, 'Delete'), entryMenuButton(entry));
  });

  await test.step('in the frequent entries list, which stays open', async () => {
    const list = await openList(page);
    const button = rowMenuButton(list, title);
    await button.click();
    await expect(entryMenu(page)).toBeVisible();
    await expectPaddingKeepsFocus(page, entryMenu(page), entryMenuItem(page, 'Delete'), button);
    await expect(list).toBeVisible();
  });
});

test('keeps the focus on its item after a press on the padding of the Language switch\'s menu', async ({ page }) => {
  await page.goto(SIGN_IN_PATH);
  const button = languageSwitch(page, 'en');
  await button.click();
  await expect(switchMenu(page)).toBeVisible();

  await expectPaddingKeepsFocus(page, switchMenu(page), switchChoice(page, 'ja'), button);
});
