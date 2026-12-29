import { expect, test, type Locator, type Page } from '@playwright/test';
import { addAccount, boxOf, dayInBrowser } from './accounts';
import { fixToday } from './date-presets';
import { shownDay } from './day-input';
import {
  accountChart,
  accountChoices,
  ACCOUNTS,
  accountTicks,
  dateField,
  entryForm,
  entryOn,
  listedEntry,
  memoOf,
  openAccountSheet,
  openTwoLineAccountSheet,
  postEntries,
  SIDES,
  type PickRole,
  type Side,
} from './entries';
import { holdScripts } from './hydration';
import { loadingIndicator } from './loading-indicator';
import { ENTRIES_PATH } from './routes';
import { BOOKS_OPEN, signIn } from './session';
import { setEntryFormMode, type EntryFormMode } from './settings';
import { selectTab } from './tabs';

const VIEWPORTS = [
  { width: 390, inSheet: true, sidesTabbed: true },
  { width: 768, inSheet: false, sidesTabbed: true },
  { width: 1024, inSheet: false, sidesTabbed: true },
  { width: 1280, inSheet: false, sidesTabbed: false },
] as const;

const HEIGHT = 900;

const LONG_ENDED = Array.from({ length: 8 }, (_, index) => `Long ended ${String(index + 1)}`);

const NOT_STARTED = 'Not yet started';

type ModeUnderTest = {
  readonly mode: EntryFormMode;
  readonly role: PickRole;
  readonly picker: (scope: Page | Locator, side: Side) => Locator;
  readonly openSheet: (form: Locator, side: Side) => Promise<Locator>;
};

const MODES: readonly ModeUnderTest[] = [
  { mode: 'Two-line mode', role: 'radio', picker: accountChoices, openSheet: openTwoLineAccountSheet },
  { mode: 'Multi-line mode', role: 'checkbox', picker: accountTicks, openSheet: openAccountSheet },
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

async function topOf(entry: Locator): Promise<number> {
  await entry.page().evaluate('document.fonts.ready.then(() => true)');
  return (await boxOf(entry, 'the listed Entry')).y;
}

async function expectHydratedWithTheDayKnown(page: Page, today: string): Promise<void> {
  await expect(loadingIndicator(page)).toHaveCount(0);
  await expect(dateField(entryForm(page))).toHaveValue(shownDay(today));
}

async function expectOffers(picker: Locator, role: PickRole, names: readonly string[]): Promise<void> {
  const chart = accountChart(picker);
  await expect(chart.getByRole(role)).toHaveCount(names.length);
  for (const name of names) await expect(chart.getByRole(role, { name, exact: true })).toHaveCount(1);
}

for (const under of MODES) {
  test(`keeps the listed Entry in place when the entry form hydrates in ${under.mode}`, async ({ page }) => {
    const today = await signInWithEndedAndNotStartedAccounts(page, under.mode);
    const memo = memoOf('Listed');
    await postEntries(page, [entryOn(today, memo, 'Food', 'Cash', '12500')]);
    const entry = listedEntry(page, memo);

    for (const { width } of VIEWPORTS) {
      await page.setViewportSize({ width, height: HEIGHT });
      const scripts = await holdScripts(page);
      await page.goto(ENTRIES_PATH, { waitUntil: 'commit' });
      await expect(entryForm(page)).toBeVisible();
      await expect(entry).toBeVisible();
      await expect(loadingIndicator(page)).toHaveCount(1);
      const before = await topOf(entry);

      await scripts.release();
      await expectHydratedWithTheDayKnown(page, today);
      await page.waitForLoadState('networkidle');

      const moved = (await topOf(entry)) - before;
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

    for (const { width, inSheet, sidesTabbed } of VIEWPORTS) {
      await page.setViewportSize({ width, height: HEIGHT });
      await page.goto(ENTRIES_PATH);
      await expectHydratedWithTheDayKnown(page, today);
      const form = entryForm(page);
      const scope = inSheet ? await under.openSheet(form, 'Debit') : form;
      for (const side of SIDES) {
        if (sidesTabbed) await selectTab(scope, side);
        await expectOffers(under.picker(scope, side), under.role, active);
      }
    }
  });
}
