import { expect, test, type Locator, type Page } from '@playwright/test';
import { BOOKS_OPEN, boxOf } from './accounts';
import {
  DAY,
  entryForm,
  listedEntry,
  memoOf,
  openEditEntry,
  openEntryForm,
  postEntries,
  pressEntryMenuItem,
  twoLine,
} from './entries';
import { openBooksForReset, resetButton } from './entry-form-reset';
import {
  addDialog,
  addTemplateButton,
  editTemplateDialog,
  frequentButton,
  openManaging,
  rowEdit,
  SAVE_AS_FREQUENT_ENTRY,
  saveAsDialog,
  saveTemplates,
  twoLineTemplate,
  uniqueTitle,
} from './entry-templates';
import { chooseLanguageAtSettings, type Language } from './language';
import { ENTRIES_PATH } from './routes';
import { signIn } from './session';
import { setEntryFormMode, type EntryFormMode } from './settings';
import { MODES } from './sheet-tab-places';
import { expectNoSidewaysScroll, PHONE, WIDE } from './viewport';

const WORDING: Readonly<Record<Language, { readonly heading: string; readonly reset: string }>> = {
  en: { heading: 'New entry', reset: 'Reset' },
  ko: { heading: '\uC0C8 \uAC70\uB798', reset: '\uCD08\uAE30\uD654' },
  ja: { heading: '\u4ED5\u8A33\u5165\u529B', reset: '\u30EA\u30BB\u30C3\u30C8' },
};

const LANGUAGES: readonly Language[] = ['en', 'ko', 'ja'];

const WIDTHS = [
  { called: 'a desktop width', viewport: WIDE, mayWrap: false },
  { called: '390px', viewport: PHONE, mayWrap: true },
  { called: '320px', viewport: { width: 320, height: 700 }, mayWrap: true },
] as const;

const following = (button: Locator): Locator => button.locator('xpath=following::button[1]');

async function openFormIn(page: Page, language: Language): Promise<Locator> {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  if (language !== 'en') await chooseLanguageAtSettings(page, language);
  await page.goto(ENTRIES_PATH);
  const form = page.getByRole('form', { name: WORDING[language].heading, exact: true });
  await expect(form).toBeVisible();
  return form;
}

async function expectHeadingRow(page: Page, form: Locator, language: Language, mayWrap: boolean): Promise<void> {
  const wording = WORDING[language];
  const reset = resetButton(form, wording.reset);
  await expect(reset).toBeVisible();
  const [formBox, heading, resetBox, nextBox] = await Promise.all([
    boxOf(form, 'the form'),
    boxOf(form.getByRole('heading', { level: 2, name: wording.heading, exact: true }), 'the heading'),
    boxOf(reset, 'the reset button'),
    boxOf(following(reset), 'the button after it'),
  ]);

  expect(resetBox.width).toBeCloseTo(36, 0);
  expect(resetBox.height).toBeCloseTo(36, 0);
  expect(resetBox.x + resetBox.width, 'the button stands before the next one').toBeLessThanOrEqual(nextBox.x + 0.5);
  expect(resetBox.y, 'both buttons share a line').toBeLessThan(nextBox.y + nextBox.height);
  expect(nextBox.y).toBeLessThan(resetBox.y + resetBox.height);
  const onALineBelow = resetBox.y >= heading.y + heading.height - 0.5;
  if (!mayWrap || !onALineBelow) {
    expect(resetBox.y, 'the buttons stand in the heading row').toBeLessThan(heading.y + heading.height);
    expect(resetBox.y + resetBox.height).toBeGreaterThan(heading.y);
    expect(heading.x + heading.width, 'the heading is not overlapped').toBeLessThanOrEqual(resetBox.x + 0.5);
  }
  for (const box of [heading, resetBox, nextBox]) {
    expect(box.x).toBeGreaterThanOrEqual(formBox.x - 0.5);
    expect(box.x + box.width).toBeLessThanOrEqual(formBox.x + formBox.width + 0.5);
  }
  await expectNoSidewaysScroll(page);
}

for (const language of LANGUAGES) {
  for (const { called, viewport, mayWrap } of WIDTHS) {
    test(`is named ${WORDING[language].reset}, is 36px square and stands in the heading's row without overflow at ${called} in ${language}`, async ({ page }) => {
      const form = await openFormIn(page, language);
      await page.setViewportSize(viewport);

      await expectHeadingRow(page, form, language, mayWrap);
    });
  }
}

for (const { called, viewport } of WIDTHS) {
  test(`stands directly before the frequent entries button at ${called}`, async ({ page }) => {
    const form = await openFormIn(page, 'en');
    await page.setViewportSize(viewport);

    await expect(following(resetButton(form)).and(frequentButton(page))).toHaveCount(1);
  });
}

const DIALOGS: readonly {
  readonly name: string;
  readonly open: (page: Page, mode: EntryFormMode) => Promise<Locator>;
}[] = [
  {
    name: 'Edit entry',
    open: async (page, mode) => {
      await signIn(page, { accountsStartOn: BOOKS_OPEN });
      const memo = memoOf('Edited');
      await postEntries(page, [twoLine({ day: DAY, memo })]);
      await openEntryForm(page, mode);
      return openEditEntry(listedEntry(page, memo));
    },
  },
  {
    name: 'Add frequent entry',
    open: async (page, mode) => {
      await openBooksForReset(page, mode);
      await addTemplateButton(await openManaging(page)).click();
      return addDialog(page);
    },
  },
  {
    name: 'Edit frequent entry',
    open: async (page, mode) => {
      await openBooksForReset(page, mode);
      const title = uniqueTitle('Lunch');
      await saveTemplates(page, mode, [twoLineTemplate(title, '', 'Food', 'Cash', '1000')]);
      await rowEdit(await openManaging(page), title).click();
      return editTemplateDialog(page);
    },
  },
  {
    name: SAVE_AS_FREQUENT_ENTRY,
    open: async (page, mode) => {
      await signIn(page, { accountsStartOn: BOOKS_OPEN });
      const memo = memoOf('Saved as');
      await postEntries(page, [twoLine({ day: DAY, memo })]);
      await setEntryFormMode(page, mode);
      await page.goto(ENTRIES_PATH);
      await expect(entryForm(page)).toBeVisible();
      await pressEntryMenuItem(listedEntry(page, memo), SAVE_AS_FREQUENT_ENTRY);
      return saveAsDialog(page);
    },
  },
];

for (const mode of MODES) {
  for (const dialog of DIALOGS) {
    test(`is not offered in ${dialog.name} in ${mode}`, async ({ page }) => {
      test.slow();
      const shown = await dialog.open(page, mode);
      await expect(shown.getByRole('button', { name: 'Save', exact: true })).toBeVisible();

      await expect(resetButton(shown)).toHaveCount(0);
    });
  }
}
