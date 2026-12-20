import { expect, test, type Locator, type Page } from '@playwright/test';
import { BOOKS_OPEN } from './accounts';
import { entryForm, entrySearchForm, titleField } from './entries';
import { holdScripts, loadingIndicator, loadingStatus, msBetweenFirstPaintAndIndicator, SHOWN_AFTER_MS, typeWhereClicked } from './hydration';
import { chooseLanguageAtSettings, type Language } from './language';
import { ENTRY_SEARCH_PATH } from './routes';
import { signIn } from './session';
import { setEntryFormMode, type EntryFormMode } from './settings';

type Held = {
  readonly name: string;
  readonly path: string;
  readonly form: (page: Page) => Locator;
  readonly mode?: EntryFormMode;
  readonly fields: (form: Locator) => readonly Locator[];
  readonly submit: string;
};

const FORMS: readonly Held[] = [
  {
    name: 'entry form in Two-line mode',
    path: '/entries',
    form: entryForm,
    mode: 'Two-line mode',
    fields: (form) => [titleField(form), form.getByLabel('Amount', { exact: true }), form.getByLabel('Memo', { exact: true })],
    submit: 'Add entry',
  },
  {
    name: 'entry form in Multi-line mode',
    path: '/entries',
    form: entryForm,
    mode: 'Multi-line mode',
    fields: (form) => [titleField(form), form.getByLabel('Memo', { exact: true })],
    submit: 'Add entry',
  },
  {
    name: 'Entry search form',
    path: ENTRY_SEARCH_PATH,
    form: entrySearchForm,
    fields: (form) => [titleField(form), form.getByRole('combobox', { name: 'Account', exact: true }), form.getByLabel('Memo', { exact: true })],
    submit: 'Search',
  },
];

async function openHeld(page: Page, held: Held): Promise<ReturnType<typeof holdScripts>> {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  if (held.mode !== undefined) await setEntryFormMode(page, held.mode);
  const scripts = await holdScripts(page);
  await page.goto(held.path, { waitUntil: 'commit' });
  await expect(held.form(page)).toBeVisible();
  return scripts;
}

for (const held of FORMS) {
  test.describe(held.name, () => {
    test('takes no input, and cannot be submitted, until it has hydrated', async ({ page }) => {
      const scripts = await openHeld(page, held);
      const form = held.form(page);
      const url = page.url();

      for (const field of held.fields(form)) {
        await expect(field).toBeVisible();
        await typeWhereClicked(page, field, 'typed too early');
        await expect(field).not.toBeFocused();
        await expect(field).toHaveValue('');
      }

      await form.getByRole('button', { name: held.submit, exact: true }).click({ force: true });
      await page.keyboard.press('Enter');
      expect(page.url()).toBe(url);

      await scripts.release();
      await expect(loadingIndicator(page)).toHaveCount(0);
      for (const field of held.fields(form)) await expect(field).toHaveValue('');
    });

    test('shows one loading indicator over the whole form only once it has waited 300 ms, with one Loading\u2026 status', async ({ page }) => {
      const scripts = await openHeld(page, held);
      const form = held.form(page);

      await expect(loadingIndicator(form)).toHaveCount(1);
      await expect(loadingStatus(form)).toHaveCount(1);
      await expect(loadingIndicator(form)).toHaveCSS('opacity', '1');
      expect(await msBetweenFirstPaintAndIndicator(page)).toBeGreaterThanOrEqual(SHOWN_AFTER_MS - 50);
      await expect(loadingStatus(form)).not.toBeInViewport({ ratio: 0.5 });
      await expect(held.form(page)).toBeVisible();

      await scripts.release();
    });

    test('drops the indicator and takes input that then stays, once it has hydrated', async ({ page }) => {
      const scripts = await openHeld(page, held);
      const form = held.form(page);
      await expect(loadingIndicator(form)).toHaveCount(1);

      await scripts.release();
      await expect(loadingIndicator(page)).toHaveCount(0);
      await expect(loadingStatus(page)).toHaveCount(0);

      for (const field of held.fields(form)) {
        await field.fill('typed after hydration');
        await expect(field).toHaveValue('typed after hydration');
      }
      await expect(loadingIndicator(page)).toHaveCount(0);
    });
  });
}

test('shows no indicator and holds nothing on a visit where the scripts load promptly', async ({ page }) => {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await page.goto('/entries');
  const form = entryForm(page);
  await expect(form).toBeVisible();
  await titleField(form).fill('typed at once');
  await expect(titleField(form)).toHaveValue('typed at once');
  await expect(loadingIndicator(page)).toHaveCount(0);
  await expect(loadingStatus(page)).toHaveCount(0);
});

for (const language of ['ko', 'ja'] as const satisfies readonly Language[]) {
  test(`says Loading\u2026 in ${language} on a form still held`, async ({ page }) => {
    await signIn(page, { accountsStartOn: BOOKS_OPEN });
    await chooseLanguageAtSettings(page, language);
    const scripts = await holdScripts(page);
    await page.goto('/entries', { waitUntil: 'commit' });
    await expect(loadingStatus(page)).toHaveCount(1);
    await scripts.release();
    await expect(loadingStatus(page)).toHaveCount(0);
  });
}
