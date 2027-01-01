import { expect, test, type Page } from '@playwright/test';
import { BOOKS_OPEN } from './accounts';
import { shownDay } from './day-input';
import { fixToday } from './date-presets';
import { entryForm, entrySearchForm, findAnAccount, titleField, ADD_ENTRY_NAME, ENTRY_FORM_NAMES } from './entries';
import { accountField, fromField, searchButton, toField } from './entry-search';
import {
  expectFieldsOnceHydrated,
  expectIndicatorAfterTheDelay,
  expectNoFlash,
  expectNoInputWhileHeld,
  expectNotSubmittedWhileHeld,
  expectOneIndicatorOverTheForm,
  expectStillIconShowing,
  expectTypedTextStaysOnceHydrated,
  looksOver,
  type HeldForm,
} from './held-form';
import { frameTimes, HELD_MESSAGE, holdScripts, loadingStatus, watchFrames, type HeldScripts } from './hydration';
import { chooseLanguageAtSettings } from './language';
import { expectFormTakesInput, loadingIndicator } from './loading-indicator';
import { ENTRY_SEARCH_PATH } from './routes';
import { signIn } from './session';
import { setEntryFormMode, type EntryFormMode } from './settings';

const TODAY = '2026-09-15';

type FormUnderTest = HeldForm & {
  readonly name: string;
  readonly path: string;
  readonly mode?: EntryFormMode;
};

const entryFormOf = (mode: EntryFormMode): FormUnderTest => ({
  name: `entry form in ${mode}`,
  path: '/entries',
  mode,
  formName: ENTRY_FORM_NAMES.en.form,
  form: entryForm,
  typed: (page) => [
    titleField(entryForm(page)),
    ...(mode === 'Two-line mode' ? [entryForm(page).getByLabel('Amount', { exact: true })] : []),
    entryForm(page).getByLabel('Memo', { exact: true }),
    findAnAccount(entryForm(page)),
  ],
  dates: (page) => [entryForm(page).getByLabel('Date', { exact: true })],
  defaultDates: [shownDay(TODAY)],
  submit: (page) => entryForm(page).getByRole('button', { name: ADD_ENTRY_NAME, exact: true }),
  requiredFieldBlocksSubmit: mode === 'Two-line mode',
});

const ENTRY_SEARCH: FormUnderTest = {
  name: 'Entry search form',
  path: ENTRY_SEARCH_PATH,
  formName: 'Search entries',
  form: entrySearchForm,
  typed: (page) => [
    titleField(entrySearchForm(page)),
    accountField(page),
    entrySearchForm(page).getByLabel('Memo', { exact: true }),
  ],
  dates: (page) => [fromField(page), toField(page)],
  defaultDates: [shownDay('2026-08-16'), shownDay(TODAY)],
  submit: searchButton,
  requiredFieldBlocksSubmit: false,
};

const FORMS: readonly FormUnderTest[] = [entryFormOf('Two-line mode'), entryFormOf('Multi-line mode'), ENTRY_SEARCH];

async function openHeld(page: Page, under: FormUnderTest, fixedToday = true): Promise<HeldScripts> {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  if (under.mode !== undefined) await setEntryFormMode(page, under.mode);
  if (fixedToday) await fixToday(page, TODAY);
  await watchFrames(page, under.formName);
  const scripts = await holdScripts(page);
  await page.goto(under.path, { waitUntil: 'commit' });
  await expect(under.form(page)).toBeVisible();
  return scripts;
}

for (const under of FORMS) {
  test.describe(under.name, () => {
    test('takes no input by pointer, by keyboard or by fill while held, and shows its fields as a hydrated page does once released', async ({ page }) => {
      const scripts = await openHeld(page, under);
      const typedBefore = await expectNoInputWhileHeld(page, under);

      await scripts.release();
      await expectFieldsOnceHydrated(page, under, typedBefore);
    });

    test('is not submitted by its button while held', async ({ page }) => {
      const scripts = await openHeld(page, under);

      await expectNotSubmittedWhileHeld(page, under, scripts.release);
    });

    test('shows one loading indicator, after the delay from the form being shown, over the whole form, with the status outside the inert content', async ({ page }) => {
      const scripts = await openHeld(page, under, false);

      await expectIndicatorAfterTheDelay(page);
      await expectOneIndicatorOverTheForm(page, under);

      await scripts.release();
    });

    test('drops the indicator and the status once hydrated, and keeps the text typed from then on', async ({ page }) => {
      const scripts = await openHeld(page, under);
      await expect(loadingIndicator(page)).toHaveCount(1);

      await scripts.release();
      await expectTypedTextStaysOnceHydrated(page, under);
    });
  });
}

test('shows no indicator before the delay in a visit where the scripts load promptly, and takes input once hydrated', async ({ page }) => {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await watchFrames(page, ENTRY_FORM_NAMES.en.form);
  await page.goto('/entries');
  const form = entryForm(page);
  await expect(form.getByLabel('Date', { exact: true })).toBeEditable();
  await expectFormTakesInput(form);

  await titleField(form).fill('typed at once');
  await expect(titleField(form)).toHaveValue('typed at once');
  await expect(loadingIndicator(page)).toHaveCount(0);
  await expect(loadingStatus(page)).toHaveCount(0);
  expectNoFlash(await frameTimes(page));
});

test('turns the loading icon', async ({ page }) => {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await watchFrames(page, ENTRY_FORM_NAMES.en.form);
  const scripts = await holdScripts(page);
  await page.goto('/entries', { waitUntil: 'commit' });
  await expectIndicatorAfterTheDelay(page);

  expect((await looksOver(page)).size).toBeGreaterThan(1);

  await scripts.release();
});

test('keeps the loading icon still, and showing, under reduced motion', async ({ page }) => {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await watchFrames(page, ENTRY_FORM_NAMES.en.form);
  const scripts = await holdScripts(page);
  await page.goto('/entries', { waitUntil: 'commit' });
  await expectIndicatorAfterTheDelay(page);

  await expectStillIconShowing(page);

  await scripts.release();
});

for (const language of ['en', 'ko', 'ja'] as const) {
  test(`says ${HELD_MESSAGE[language]} in ${language} on a form still held`, async ({ page }) => {
    await signIn(page, { accountsStartOn: BOOKS_OPEN });
    await chooseLanguageAtSettings(page, language);
    const scripts = await holdScripts(page);
    await page.goto('/entries', { waitUntil: 'commit' });
    await expect(loadingStatus(page, language)).toHaveCount(1);
    await scripts.release();
    await expect(loadingStatus(page, language)).toHaveCount(0);
  });
}
