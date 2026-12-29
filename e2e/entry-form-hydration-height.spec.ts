import { expect, test, type Locator, type Page } from '@playwright/test';
import { addAccount, boxOf, dayInBrowser } from './accounts';
import { fixToday } from './date-presets';
import { shownDay } from './day-input';
import {
  ACCOUNT_TYPES,
  ACCOUNTS,
  accountChoices,
  accountSheet,
  accountTicks,
  addAccountButton,
  chooseAccountButton,
  dateField,
  entryForm,
  entryOn,
  memoOf,
  postEntries,
  SIDES,
  typeGroupName,
  type PickRole,
  type Side,
} from './entries';
import { holdScripts } from './hydration';
import { loadingIndicator } from './loading-indicator';
import { BOOKS_OPEN, signIn } from './session';
import { setEntryFormMode, type EntryFormMode } from './settings';
import { PHONE, WIDE } from './viewport';

const WIDTHS = [390, 768, 1024, 1280] as const;

const HEIGHT = 900;

const LONG_ENDED = Array.from({ length: 8 }, (_, index) => `Long ended ${String(index + 1)}`);

const NOT_STARTED = 'Not yet started';

type ModeUnderTest = {
  readonly mode: EntryFormMode;
  readonly role: PickRole;
  readonly picker: (scope: Page | Locator, side: Side) => Locator;
  readonly openSheet: (form: Locator) => Locator;
};

const MODES: readonly ModeUnderTest[] = [
  {
    mode: 'Two-line mode',
    role: 'radio',
    picker: accountChoices,
    openSheet: (form) => chooseAccountButton(form, 'Debit'),
  },
  {
    mode: 'Multi-line mode',
    role: 'checkbox',
    picker: accountTicks,
    openSheet: (form) => addAccountButton(form, 'Debit'),
  },
];

async function signInWithEndedAndNotStartedAccounts(page: Page, mode: EntryFormMode): Promise<string> {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  const today = await dayInBrowser(page);
  await fixToday(page, today);
  for (const name of LONG_ENDED) {
    await addAccount(page, 'Expenses', { name, activeFrom: BOOKS_OPEN, activeUntil: '2000-12-31' });
  }
  await addAccount(page, 'Expenses', { name: NOT_STARTED, activeFrom: '2099-01-01' });
  await setEntryFormMode(page, mode);
  return today;
}

async function topOfTheFirstEntry(page: Page): Promise<number> {
  await page.evaluate('document.fonts.ready.then(() => true)');
  return (await boxOf(page.getByTestId('entry').first(), 'the first Entry')).y;
}

async function expectHydratedWithTheDayKnown(page: Page, today: string): Promise<void> {
  await expect(loadingIndicator(page)).toHaveCount(0);
  await expect(dateField(entryForm(page))).toHaveValue(shownDay(today));
}

async function expectOffers(picker: Locator, role: PickRole, names: readonly string[]): Promise<void> {
  const chart = picker.getByRole('group', { name: typeGroupName(ACCOUNT_TYPES) });
  await expect(chart.getByRole(role)).toHaveCount(names.length);
  for (const name of names) await expect(chart.getByRole(role, { name, exact: true })).toHaveCount(1);
}

for (const under of MODES) {
  test(`keeps the first Entry in place when the entry form hydrates in ${under.mode}`, async ({ page }) => {
    const today = await signInWithEndedAndNotStartedAccounts(page, under.mode);
    await postEntries(page, [entryOn(today, memoOf('Listed'), 'Food', 'Cash', '12500')]);

    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: HEIGHT });
      const scripts = await holdScripts(page);
      await page.goto('/entries', { waitUntil: 'commit' });
      await expect(entryForm(page)).toBeVisible();
      await expect(page.getByTestId('entry').first()).toBeVisible();
      await expect(loadingIndicator(page)).toHaveCount(1);
      const before = await topOfTheFirstEntry(page);

      await scripts.release();
      await expectHydratedWithTheDayKnown(page, today);
      await page.waitForLoadState('networkidle');

      const moved = (await topOfTheFirstEntry(page)) - before;
      expect.soft(Math.abs(moved), `moved ${String(moved)}px at ${String(width)}px`).toBeLessThanOrEqual(1);
    }
  });

  test(`offers the Accounts active on the browser's day and no others once hydrated in ${under.mode}`, async ({ page }) => {
    const today = await signInWithEndedAndNotStartedAccounts(page, under.mode);
    const yesterday = await dayInBrowser(page, -1);
    const tomorrow = await dayInBrowser(page, 1);
    await addAccount(page, 'Expenses', { name: 'Ended yesterday', activeFrom: BOOKS_OPEN, activeUntil: yesterday });
    await addAccount(page, 'Expenses', { name: 'Ends today', activeFrom: BOOKS_OPEN, activeUntil: today });
    await addAccount(page, 'Expenses', { name: 'Starts today', activeFrom: today });
    await addAccount(page, 'Expenses', { name: 'Starts tomorrow', activeFrom: tomorrow });
    const active = [...ACCOUNTS, 'Ends today', 'Starts today'];

    await page.setViewportSize(WIDE);
    await page.goto('/entries');
    await expectHydratedWithTheDayKnown(page, today);
    for (const side of SIDES) {
      await expectOffers(under.picker(entryForm(page), side), under.role, active);
    }

    await page.setViewportSize(PHONE);
    await page.goto('/entries');
    await expectHydratedWithTheDayKnown(page, today);
    await under.openSheet(entryForm(page)).click();
    await expectOffers(under.picker(accountSheet(page), 'Debit'), under.role, active);
  });
}
