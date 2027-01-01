import { expect, test, type Locator, type Page } from '@playwright/test';
import { BOOKS_OPEN, bottom, boxOf } from './accounts';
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
import { resetButton } from './entry-form-reset';
import { arrangeTemplate, fillAmounts, STARTING_AMOUNTS } from './amount-clear';
import { openFrequentEntry } from './amount-expressions';
import {
  editTemplateDialog,
  frequentButton,
  SAVE_AS_FREQUENT_ENTRY,
  saveAsDialog,
  uniqueTitle,
} from './entry-templates';
import { chooseLanguageAtSettings, type Language } from './language';
import { monthly, recurring, saveRecurring, startOn } from './recurring-entries';
import { ENTRIES_PATH } from './routes';
import { signIn } from './session';
import { setEntryFormMode, type EntryFormMode } from './settings';
import { MODES } from './sheet-tab-places';
import { expectNoSidewaysScroll, PHONE, WIDE } from './viewport';

type Wording = { readonly heading: string; readonly reset: string; readonly addEntry: string };

const WORDING: Readonly<Record<Language, Wording>> = {
  en: { heading: 'New entry', reset: 'Reset', addEntry: 'Add entry' },
  ko: { heading: '\uC0C8 \uAC70\uB798', reset: '\uCD08\uAE30\uD654', addEntry: '\uAC70\uB798 \uCD94\uAC00' },
  ja: { heading: '\u4ED5\u8A33\u5165\u529B', reset: '\u30EA\u30BB\u30C3\u30C8', addEntry: '\u4ED5\u8A33\u3092\u8FFD\u52A0' },
};

const LANGUAGES: readonly Language[] = ['en', 'ko', 'ja'];

const WIDTHS = [
  { called: 'a desktop width', viewport: WIDE, mayWrap: false },
  { called: '390px', viewport: PHONE, mayWrap: true },
  { called: '320px', viewport: { width: 320, height: 700 }, mayWrap: true },
] as const;

const following = (button: Locator): Locator => button.locator('xpath=following::button[1]');

const formIn = (page: Page, language: Language): Locator =>
  page.getByRole('form', { name: WORDING[language].heading, exact: true });

const headingIn = (form: Locator, language: Language): Locator =>
  form.getByRole('heading', { level: 2, name: WORDING[language].heading, exact: true });

const contentRightOf = (form: Locator): Promise<number> =>
  form.evaluate((node) => {
    const element = node as unknown as { getBoundingClientRect(): { readonly right: number } };
    const view = globalThis as unknown as {
      getComputedStyle(shown: unknown): { readonly paddingRight: string; readonly borderRightWidth: string };
    };
    const style = view.getComputedStyle(element);
    return element.getBoundingClientRect().right - parseFloat(style.paddingRight) - parseFloat(style.borderRightWidth);
  });

async function openFormIn(page: Page, language: Language): Promise<Locator> {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  if (language !== 'en') await chooseLanguageAtSettings(page, language);
  await page.goto(ENTRIES_PATH);
  const form = formIn(page, language);
  await expect(form).toBeVisible();
  return form;
}

async function expectHeadingRow(page: Page, form: Locator, language: Language, mayWrap: boolean): Promise<void> {
  const wording = WORDING[language];
  const reset = resetButton(form, wording.reset);
  await expect(reset).toBeVisible();
  const [formBox, heading, resetBox, nextBox] = await Promise.all([
    boxOf(form, 'the form'),
    boxOf(headingIn(form, language), 'the heading'),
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

const PHONE_WIDTHS = [
  { width: 390, goesBelowIn: ['ko', 'ja'] },
  { width: 320, goesBelowIn: ['en', 'ko', 'ja'] },
] as const satisfies readonly { readonly width: number; readonly goesBelowIn: readonly Language[] }[];

async function expectButtonsUnderTheHeading(form: Locator, language: Language): Promise<void> {
  const reset = resetButton(form, WORDING[language].reset);
  const [formBox, heading, resetBox, nextBox, addBox, contentRight] = await Promise.all([
    boxOf(form, 'the form'),
    boxOf(headingIn(form, language), 'the heading'),
    boxOf(reset, 'the reset button'),
    boxOf(following(reset), 'the frequent entries button'),
    boxOf(form.getByRole('button', { name: WORDING[language].addEntry, exact: true }), 'Add entry'),
    contentRightOf(form),
  ]);
  for (const box of [resetBox, nextBox]) {
    const under = box.y - bottom(heading);
    expect(under, 'directly under the heading').toBeLessThanOrEqual(24);
    expect(addBox.y - bottom(box), 'away from Add entry').toBeGreaterThan(under);
    expect(box.x, 'starts within the form').toBeGreaterThanOrEqual(formBox.x - 0.5);
  }
  expect(nextBox.x + nextBox.width, "ends at the right edge of the form's content").toBeCloseTo(contentRight, 0);
}

for (const language of LANGUAGES) {
  test(`holds the heading's row with the due count at 390px and 320px in ${language}`, async ({ page }) => {
    test.slow();
    await startOn(page);
    await saveRecurring(page, recurring(uniqueTitle('Rent')), monthly('2026-12-01'));
    if (language !== 'en') await chooseLanguageAtSettings(page, language);

    for (const { width, goesBelowIn } of PHONE_WIDTHS) {
      await page.setViewportSize({ width, height: PHONE.height });
      await page.goto(ENTRIES_PATH);
      const form = formIn(page, language);
      const button = following(resetButton(form, WORDING[language].reset));
      await expect(button).toContainText('1');
      const mayGoBelow = (goesBelowIn as readonly Language[]).includes(language);

      await expectHeadingRow(page, form, language, mayGoBelow);

      const heading = await boxOf(headingIn(form, language), 'the heading');
      const shown = await boxOf(button, 'the frequent entries button');
      expect(shown.x + shown.width).toBeLessThanOrEqual(width);
      if (mayGoBelow && shown.y >= bottom(heading) - 0.5) {
        if (width === 320) await expectButtonsUnderTheHeading(form, language);
      } else {
        expect(Math.abs(shown.y + shown.height / 2 - (heading.y + heading.height / 2)), "on the heading's row").toBeLessThan(heading.height);
        expect(shown.x).toBeGreaterThanOrEqual(heading.x + heading.width - 1);
      }
    }
  });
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
      return openFrequentEntry(page, mode, uniqueTitle('Added'));
    },
  },
  {
    name: 'Edit frequent entry',
    open: async (page, mode) => {
      const added = await arrangeTemplate(page, mode);
      await fillAmounts(added.fields, STARTING_AMOUNTS[mode]);
      await added.save.click();
      await added.expectSaved(STARTING_AMOUNTS[mode]);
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
