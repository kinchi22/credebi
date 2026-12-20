import { expect, test, type Locator, type Page } from '@playwright/test';
import { BOOKS_OPEN } from './accounts';
import { entryForm, entrySearchForm, findAnAccount, titleField } from './entries';
import { accountField, fromField, searchButton, toField } from './entry-search';
import {
  FRAME_MS,
  FRAMES_OF_SLACK,
  frameTimes,
  holdScripts,
  HELD_MESSAGE,
  indicatorLooks,
  loadingIndicator,
  loadingStatus,
  SHOWN_AFTER_MS,
  statusesInsideInert,
  typeWhereClicked,
  watchFrames,
  type HeldScripts,
} from './hydration';
import { chooseLanguageAtSettings } from './language';
import { ENTRY_SEARCH_PATH } from './routes';
import { signIn } from './session';
import { setEntryFormMode, type EntryFormMode } from './settings';

type FormFields = { readonly typed: readonly Locator[]; readonly dates: readonly Locator[] };

type FormUnderTest = {
  readonly name: string;
  readonly path: string;
  readonly formName: string;
  readonly form: (page: Page) => Locator;
  readonly mode?: EntryFormMode;
  readonly fields: (page: Page) => FormFields;
};

const entryFields = (page: Page, amount: boolean): FormFields => {
  const form = entryForm(page);
  const find = findAnAccount(form);
  return {
    typed: [
      titleField(form),
      ...(amount ? [form.getByLabel('Amount', { exact: true })] : []),
      form.getByLabel('Memo', { exact: true }),
      find,
    ],
    dates: [form.getByLabel('Date', { exact: true })],
  };
};

const FORMS: readonly FormUnderTest[] = [
  {
    name: 'entry form in Two-line mode',
    path: '/entries',
    formName: 'New entry',
    form: entryForm,
    mode: 'Two-line mode',
    fields: (page) => entryFields(page, true),
  },
  {
    name: 'entry form in Multi-line mode',
    path: '/entries',
    formName: 'New entry',
    form: entryForm,
    mode: 'Multi-line mode',
    fields: (page) => entryFields(page, false),
  },
  {
    name: 'Entry search form',
    path: ENTRY_SEARCH_PATH,
    formName: 'Search entries',
    form: entrySearchForm,
    fields: (page) => ({
      typed: [titleField(entrySearchForm(page)), accountField(page), entrySearchForm(page).getByLabel('Memo', { exact: true })],
      dates: [fromField(page), toField(page)],
    }),
  },
];

async function presentFields(fields: FormFields): Promise<FormFields> {
  const present = async (all: readonly Locator[]): Promise<Locator[]> => {
    const found: Locator[] = [];
    for (const field of all) if ((await field.count()) > 0) found.push(field);
    return found;
  };
  return { typed: await present(fields.typed), dates: await present(fields.dates) };
}

async function openHeld(page: Page, under: FormUnderTest): Promise<HeldScripts> {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  if (under.mode !== undefined) await setEntryFormMode(page, under.mode);
  await watchFrames(page, under.formName);
  const scripts = await holdScripts(page);
  await page.goto(under.path, { waitUntil: 'commit' });
  await expect(under.form(page)).toBeVisible();
  return scripts;
}

async function expectNoFocusByTab(page: Page, form: Locator): Promise<void> {
  for (let press = 0; press < 60; press += 1) {
    await page.keyboard.press('Tab');
    await expect(form.locator(':focus')).toHaveCount(0);
  }
}

async function valuesOf(fields: readonly Locator[]): Promise<string[]> {
  return Promise.all(fields.map((field) => field.inputValue()));
}

for (const under of FORMS) {
  test.describe(under.name, () => {
    test('takes no input by pointer, by keyboard or by fill while held, and has every field as it was once hydrated', async ({ page }) => {
      const scripts = await openHeld(page, under);
      const form = under.form(page);
      const { typed, dates } = await presentFields(under.fields(page));
      expect(typed.length).toBeGreaterThanOrEqual(2);
      expect(dates.length).toBeGreaterThanOrEqual(1);
      const all = [...typed, ...dates];
      const before = await valuesOf(all);

      for (const field of all) {
        await expect(field).toBeVisible();
        await typeWhereClicked(page, field, 'typed too early');
        await expect(field).not.toBeFocused();
      }
      for (const field of typed) await field.fill('filled too early');
      await expectNoFocusByTab(page, form);
      expect(await valuesOf(all)).toEqual(before);

      await scripts.release();
      await expect(loadingIndicator(page)).toHaveCount(0);
      await expect(dates[0] ?? form).toBeEditable();
      expect(await valuesOf(all)).toEqual(before);
    });

    test('shows one loading indicator, after a delay of 300 ms from the form being shown, over the whole form, with the status outside the inert content', async ({ page }) => {
      const scripts = await openHeld(page, under);
      const form = under.form(page);

      await expect.poll(async () => (await frameTimes(page)).indicatorVisible, { timeout: 10000 }).not.toBeNull();
      const { formShown, indicatorVisible } = await frameTimes(page);
      expect(formShown).not.toBeNull();
      expect((indicatorVisible ?? 0) - (formShown ?? 0)).toBeGreaterThanOrEqual(SHOWN_AFTER_MS - FRAMES_OF_SLACK * FRAME_MS);

      await expect(loadingIndicator(page)).toHaveCount(1);
      await expect(loadingStatus(page)).toHaveCount(1);
      const layer = await loadingIndicator(page).boundingBox();
      const covered = await form.boundingBox();
      expect(layer).not.toBeNull();
      expect(covered).not.toBeNull();
      if (layer !== null && covered !== null) {
        expect(layer.x).toBeLessThanOrEqual(covered.x + 1);
        expect(layer.y).toBeLessThanOrEqual(covered.y + 1);
        expect(layer.x + layer.width).toBeGreaterThanOrEqual(covered.x + covered.width - 1);
        expect(layer.y + layer.height).toBeGreaterThanOrEqual(covered.y + covered.height - 1);
      }
      expect(await statusesInsideInert(page)).toBe(0);

      await scripts.release();
    });

    test('drops the indicator and the status once hydrated, and keeps the text typed from then on', async ({ page }) => {
      const scripts = await openHeld(page, under);
      await expect(loadingIndicator(page)).toHaveCount(1);

      await scripts.release();
      await expect(loadingIndicator(page)).toHaveCount(0);
      await expect(loadingStatus(page)).toHaveCount(0);

      const { typed } = await presentFields(under.fields(page));
      for (const field of typed) {
        await field.fill('typed after hydration');
        await expect(field).toHaveValue('typed after hydration');
      }
    });
  });
}

test('does not submit the Entry search form while held, even when its button is pressed', async ({ page }) => {
  const scripts = await openHeld(page, FORMS[2] as FormUnderTest);
  const held = page.url();

  await searchButton(page).click({ force: true });
  await scripts.release();
  await expect(loadingIndicator(page)).toHaveCount(0);
  await page.waitForLoadState('networkidle');

  expect(page.url()).toBe(held);
});

test('shows no indicator at any moment of a visit where the scripts load promptly, and takes input once hydrated', async ({ page }) => {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await watchFrames(page, 'New entry');
  await page.goto('/entries');
  const form = entryForm(page);
  await expect(form).toBeVisible();
  await expect(form.getByLabel('Date', { exact: true })).toBeEditable();

  await titleField(form).fill('typed at once');
  await expect(titleField(form)).toHaveValue('typed at once');
  await expect(loadingIndicator(page)).toHaveCount(0);
  await expect(loadingStatus(page)).toHaveCount(0);
  const times = await frameTimes(page);
  expect(times.formShown).not.toBeNull();
  expect(times.indicatorVisible).toBeNull();
});

test('turns the loading icon, and keeps it still under reduced motion', async ({ page }) => {
  const looksOver = async (): Promise<Set<string>> => {
    const seen = new Set<string>();
    for (let sample = 0; sample < 8; sample += 1) {
      seen.add(await indicatorLooks(page));
      await page.waitForTimeout(75);
    }
    return seen;
  };

  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await watchFrames(page, 'New entry');
  const scripts = await holdScripts(page);
  await page.goto('/entries', { waitUntil: 'commit' });
  await expect.poll(async () => (await frameTimes(page)).indicatorVisible, { timeout: 10000 }).not.toBeNull();
  expect((await looksOver()).size).toBeGreaterThan(1);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect((await looksOver()).size).toBe(1);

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
