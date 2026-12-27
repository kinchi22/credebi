import { expect, test, type Locator, type Page } from '@playwright/test';
import { dayInBrowser } from './accounts';
import { discardDialog } from './dialog';
import { accountTick, dateField, entryForm, titleField } from './entries';
import {
  addEntryOnPastDay,
  expectAsFirstOpened,
  openBooksForReset,
  pressReset,
  typeSomething,
} from './entry-form-reset';
import {
  chooseTemplate,
  fillFormFrom,
  memoField,
  saveTemplates,
  twoLineTemplate,
  uniqueTitle,
} from './entry-templates';
import { warningsRaisedBy } from './leaving';
import { SETTINGS_URL } from './routes';
import { type EntryFormMode } from './settings';
import { MODES } from './sheet-tab-places';
import { settingsLinkInSidebar } from './sidebar';

async function followSettingsInSidebar(page: Page): Promise<void> {
  await (await settingsLinkInSidebar(page)).click();
}

async function typeInput(page: Page, form: Locator, mode: EntryFormMode): Promise<void> {
  await dateField(form).fill(await dayInBrowser(page, -3));
  await titleField(form).fill('Discarded title');
  await memoField(form).fill('Discarded memo');
  if (mode === 'Multi-line mode') await accountTick(form, 'Debit', 'Food').check();
  else await form.getByLabel('Amount').fill('500');
}

for (const mode of MODES) {
  test(`leaves without a question after a reset in ${mode}, and the input does not come back`, async ({ page }) => {
    const form = await openBooksForReset(page, mode);
    await typeInput(page, form, mode);
    await pressReset(form);

    await followSettingsInSidebar(page);

    await expect(page).toHaveURL(SETTINGS_URL);
    await expect(discardDialog(page)).toHaveCount(0);
    await page.goBack();
    await expectAsFirstOpened(entryForm(page), mode);
  });

  test(`leaves without a question after resetting the day kept after Add entry in ${mode}`, async ({ page }) => {
    const form = await openBooksForReset(page, mode);
    await addEntryOnPastDay(form, mode);
    await pressReset(form);
    await expectAsFirstOpened(form, mode);

    await followSettingsInSidebar(page);

    await expect(page).toHaveURL(SETTINGS_URL);
    await expect(discardDialog(page)).toHaveCount(0);
  });

  test(`reloads without a warning after a reset in ${mode}, and the input does not come back`, async ({ page }) => {
    const form = await openBooksForReset(page, mode);
    await typeInput(page, form, mode);
    await pressReset(form);

    expect(await warningsRaisedBy(page, 'reloading the page')).toEqual([]);

    await expectAsFirstOpened(entryForm(page), mode);
  });

  test(`guards input typed after a reset in ${mode}`, async ({ page }) => {
    const form = await openBooksForReset(page, mode);
    await typeInput(page, form, mode);
    await pressReset(form);
    await typeSomething(form);

    await followSettingsInSidebar(page);

    await expect(discardDialog(page)).toBeVisible();
    await discardDialog(page).getByRole('button', { name: 'Keep editing', exact: true }).click();
    expect(await warningsRaisedBy(page, 'reloading the page')).toEqual(['beforeunload']);
  });

  test(`asks nothing when a frequent entry is chosen right after a reset in ${mode}, and asks again once input is typed`, async ({ page }) => {
    test.slow();
    const first = uniqueTitle('Alpha');
    const second = uniqueTitle('Bravo');
    const form = await openBooksForReset(page, mode);
    await saveTemplates(page, mode, [
      twoLineTemplate(first, 'Alpha memo', 'Food', 'Cash', '1000'),
      twoLineTemplate(second, 'Bravo memo', 'Transportation', 'Cash', '2000'),
    ]);
    await typeSomething(form);
    await pressReset(form);

    await fillFormFrom(page, first);
    await expect(memoField(form)).toHaveValue('Alpha memo');
    await expect(discardDialog(page)).toHaveCount(0);

    await memoField(form).fill('Changed after the fill');
    await pressReset(form);
    await fillFormFrom(page, second);
    await expect(memoField(form)).toHaveValue('Bravo memo');
    await expect(discardDialog(page)).toHaveCount(0);

    await pressReset(form);
    await typeSomething(form);
    await chooseTemplate(page, first);
    await expect(discardDialog(page)).toBeVisible();
  });
}
