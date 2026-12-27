import { expect, test } from '@playwright/test';
import { fixToday } from './date-presets';
import { entryForm, submit } from './entries';
import { frequentButton, LIST_NAME, openList, saveTemplates, uniqueTitle } from './entry-templates';
import { holdScripts } from './hydration';
import { expectFormTakesInput } from './loading-indicator';
import {
  dayOfRow,
  expectDueCount,
  expectDueRow,
  expectOpenOn,
  expectUpcomingRow,
  fillFromRecurring,
  FREQUENT_TAB,
  monthly,
  openTab,
  recurring,
  RECURRING_TAB,
  saveRecurring,
  showTab,
  startOn,
} from './recurring-entries';

test('counts on the button the Recurring entries due today or earlier, and opens the list on Recurring entries each time', async ({ page }) => {
  test.slow();
  const [past, today, later, often] = [uniqueTitle('Past'), uniqueTitle('Today'), uniqueTitle('Later'), uniqueTitle('Often')];
  await startOn(page);
  await saveTemplates(page, 'Two-line mode', [recurring(often)]);
  await saveRecurring(page, recurring(past), monthly('2026-11-05'));
  await saveRecurring(page, recurring(today), monthly('2026-12-10'));
  await saveRecurring(page, recurring(later), monthly('2026-12-15'));
  await page.goto('/entries');

  await expectDueCount(page, 2);
  const list = await openList(page);
  await expectOpenOn(list, RECURRING_TAB);

  await showTab(list, FREQUENT_TAB);
  await page.keyboard.press('Escape');
  await expect(list).toBeHidden();
  await expectOpenOn(await openList(page), RECURRING_TAB);
});

test('shows no count, and opens on Frequent entries, when none is due', async ({ page }) => {
  test.slow();
  const title = uniqueTitle('Later');
  await startOn(page);
  await saveRecurring(page, recurring(title), monthly('2026-12-15'));
  await page.goto('/entries');

  await expectDueCount(page, 0);
  await expectOpenOn(await openList(page), FREQUENT_TAB);
});

test('lowers the count as due ones are entered, and drops it with the last', async ({ page }) => {
  test.slow();
  const [first, second] = [uniqueTitle('First'), uniqueTitle('Second')];
  await startOn(page);
  await saveRecurring(page, recurring(first), monthly('2026-12-02'));
  await saveRecurring(page, recurring(second), monthly('2026-12-03'));
  await page.goto('/entries');
  await expectFormTakesInput(entryForm(page));
  await expectDueCount(page, 2);

  await fillFromRecurring(page, first);
  await submit(entryForm(page));
  await expectDueCount(page, 1);

  await fillFromRecurring(page, second);
  await submit(entryForm(page));
  await expectDueCount(page, 0);
});

test('marks a day that is today or past with the warning colour, a heavier weight and words for a screen reader alone', async ({ page }) => {
  test.slow();
  const [past, today, later] = [uniqueTitle('Past'), uniqueTitle('Today'), uniqueTitle('Later')];
  await startOn(page);
  await saveRecurring(page, recurring(past), monthly('2026-11-05'));
  await saveRecurring(page, recurring(today), monthly('2026-12-10'));
  await saveRecurring(page, recurring(later), monthly('2026-12-15'));
  const list = await openTab(page, RECURRING_TAB);

  const upcoming = dayOfRow(list, later, 'Dec 15');
  await expectUpcomingRow(list, later, 'Dec 15');
  await expectDueRow(list, past, 'Nov 5', 'Overdue', upcoming);
  await expectDueRow(list, today, 'Dec 10', 'Today', upcoming);
});

test('takes today from the browser, so a day becomes due and then overdue as it moves', async ({ page }) => {
  test.slow();
  const [title, later] = [uniqueTitle('Rent'), uniqueTitle('Later')];
  await startOn(page);
  await saveRecurring(page, recurring(title), monthly('2026-12-11'));
  await saveRecurring(page, recurring(later), monthly('2026-12-20'));
  await page.goto('/entries');
  await expectDueCount(page, 0);

  for (const [today, word] of [['2026-12-11', 'Today'], ['2026-12-12', 'Overdue']] as const) {
    await fixToday(page, today);
    await page.reload();
    await expectDueCount(page, 1);
    const list = await openTab(page, RECURRING_TAB);
    await expectDueRow(list, title, 'Dec 11', word, dayOfRow(list, later, 'Dec 20'));
  }
});

test('shows no count until the browser knows today, and hydrates without a mismatch', async ({ page }) => {
  test.slow();
  const title = uniqueTitle('Rent');
  await startOn(page);
  await saveRecurring(page, recurring(title), monthly('2026-12-02'));
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  const scripts = await holdScripts(page);

  await page.goto('/entries', { waitUntil: 'commit' });
  await expect(frequentButton(page)).toHaveAccessibleName(LIST_NAME);
  await scripts.release();

  await expectDueCount(page, 1);
  expect(errors).toEqual([]);
});
