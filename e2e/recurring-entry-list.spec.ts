import { expect, test } from '@playwright/test';
import { BOOKS_OPEN, boxOf, grip } from './accounts';
import {
  amountShown,
  entryForm,
  entryMenu,
  entryMenuItem,
  listedEntry,
  openEntryForm,
  openEntryMenu,
  titleField,
} from './entries';
import { resetButton } from './entry-form-reset';
import { expectFormTakesInput } from './loading-indicator';
import {
  addDialog,
  addTemplateButton,
  deleteTemplateDialog,
  EMPTY_RECURRING,
  editTemplateDialog,
  expectFormEmpty,
  expectListedInOrder,
  expectRowAmount,
  frequentButton,
  frequentList,
  LIST_NAME,
  NO_AMOUNT,
  openList,
  pressRowMenu,
  rowMenuButton,
  saveTemplates,
  templateRow,
  titlesShown,
  uniqueTitle,
} from './entry-templates';
import {
  enterTitled,
  expectOpenOn,
  FREQUENT_TAB,
  monthly,
  openTab,
  recurring,
  RECURRING_TAB,
  saveRecurring,
  showTab,
  startOn,
  TABS,
  yearly,
  expectRowDay,
} from './recurring-entries';
import { arrowDownTo } from './language';
import { signIn } from './session';
import { expectTabSelected, tabOf, tabpanelOf } from './tabs';
import { expectNoSidewaysScroll, PHONE, WIDE } from './viewport';

test('names the button and the list Frequent & recurring, with two tabs, open on Frequent entries while none is due', async ({ page }) => {
  await signIn(page);
  await page.goto('/entries');

  await expect(frequentButton(page)).toHaveAccessibleName(LIST_NAME);
  await expect(frequentButton(page)).toContainText(LIST_NAME);
  const list = await openList(page);

  await expect(list.getByRole('tab')).toHaveText([...TABS]);
  await expectOpenOn(list, FREQUENT_TAB);
  await expect(tabOf(list, FREQUENT_TAB)).toBeFocused();
});

test('moves between the two tabs with the arrows', async ({ page }) => {
  await signIn(page);
  await page.goto('/entries');
  const list = await openList(page);

  await tabOf(list, FREQUENT_TAB).focus();
  await page.keyboard.press('ArrowRight');
  await expect(tabOf(list, RECURRING_TAB)).toBeFocused();
  await expectTabSelected(list, TABS, RECURRING_TAB);
  await page.keyboard.press('ArrowLeft');
  await expect(tabOf(list, FREQUENT_TAB)).toBeFocused();
  await expectTabSelected(list, TABS, FREQUENT_TAB);
});

test('explains the empty Recurring entries tab: what it is for', async ({ page }) => {
  await signIn(page);
  await page.goto('/entries');

  const list = await openTab(page, RECURRING_TAB);

  await expect(titlesShown(list)).toHaveCount(0);
  await expect(tabpanelOf(list).getByText(EMPTY_RECURRING.en, { exact: true })).toBeVisible();
  await expect(addTemplateButton(list)).toBeVisible();
});

for (const [name, viewport] of [['a popover under the button from the wide width up', WIDE], ['a sheet at the foot of a phone', PHONE]] as const) {
  test(`shows both tabs in ${name}`, async ({ page }) => {
    await signIn(page);
    await page.setViewportSize(viewport);
    await page.goto('/entries');

    const list = await openList(page);

    for (const tab of TABS) await expect(tabOf(list, tab)).toBeVisible();
    await expect(tabOf(list, FREQUENT_TAB)).toBeFocused();
    const box = await boxOf(list, 'the list');
    if (viewport === PHONE) {
      expect(box.y + box.height).toBeCloseTo(PHONE.height, 0);
      return;
    }
    const button = await boxOf(frequentButton(page), 'the button');
    expect(box.y).toBeGreaterThanOrEqual(button.y + button.height);
    expect(box.y + box.height).toBeLessThan(WIDE.height);
  });
}

const HEADING_ROW_FITS = [
  { width: 390, where: 'beside the heading', mayGoBelow: false },
  { width: 320, where: 'beside the heading or below it with Reset', mayGoBelow: true },
] as const;

for (const { width, where, mayGoBelow } of HEADING_ROW_FITS) {
  test(`fits the button, with its count, ${where} at ${String(width)}px`, async ({ page }) => {
    test.slow();
    const title = uniqueTitle('Rent');
    await startOn(page);
    await saveRecurring(page, recurring(title), monthly('2026-12-01'));
    await page.setViewportSize({ width, height: PHONE.height });
    await page.goto('/entries');

    const button = frequentButton(page);
    await expect(button).toContainText('1');
    const heading = await boxOf(page.getByRole('heading', { name: 'New entry', exact: true }), 'the heading');
    const shown = await boxOf(button, 'the button');
    if (mayGoBelow && shown.y >= heading.y + heading.height - 0.5) {
      const reset = await boxOf(resetButton(entryForm(page)), 'the reset button');
      expect(reset.y, 'on a line with Reset').toBeLessThan(shown.y + shown.height);
      expect(shown.y).toBeLessThan(reset.y + reset.height);
    } else {
      expect(Math.abs(shown.y + shown.height / 2 - (heading.y + heading.height / 2)), "on the heading's row").toBeLessThan(heading.height);
      expect(shown.x).toBeGreaterThanOrEqual(heading.x + heading.width - 1);
    }
    expect(shown.x + shown.width).toBeLessThanOrEqual(width);
    await expectNoSidewaysScroll(page);
  });
}

test('shows each Recurring entry with its Title, amount or dash, monthly or yearly and its day, earliest day first, and lists it in no other tab', async ({ page }) => {
  test.slow();
  const [upcoming, missed, nextYear, blank] = [uniqueTitle('Upcoming'), uniqueTitle('Missed'), uniqueTitle('Next year'), uniqueTitle('Blank')];
  await startOn(page);
  await saveRecurring(page, recurring(upcoming, '2000'), monthly('2026-12-15'));
  await saveRecurring(page, recurring(nextYear, '3000'), yearly('2027-03-02'));
  await saveRecurring(page, recurring(blank, ''), yearly('2026-12-21'));
  await saveRecurring(page, recurring(missed, '1000'), monthly('2026-11-05'));

  const list = await openTab(page, RECURRING_TAB);

  await expectListedInOrder(list, [missed, upcoming, blank, nextYear]);
  await expectRowAmount(list, missed, amountShown('1,000'));
  await expect(templateRow(list, blank)).toContainText(NO_AMOUNT);
  for (const [title, every, day] of [
    [missed, 'Monthly', 'Nov 5'],
    [upcoming, 'Monthly', 'Dec 15'],
    [blank, 'Yearly', 'Dec 21'],
    [nextYear, 'Yearly', 'Mar 2, 2027'],
  ] as const) {
    await expect(templateRow(list, title)).toContainText(every);
    await expectRowDay(list, title, day);
  }
  await expect(list).not.toContainText('Food');
  await expect(list.getByRole('button', { name: /^Move /})).toHaveCount(0);
  for (const title of [missed, upcoming, blank, nextYear]) await expect(rowMenuButton(list, title)).toBeVisible();
  await expect(addTemplateButton(list)).toBeVisible();

  await showTab(list, FREQUENT_TAB);
  await expect(titlesShown(list)).toHaveCount(0);
});

const SURFACES = [['popover', WIDE], ['sheet', PHONE]] as const;

for (const [tab, [surface, viewport]] of TABS.flatMap((tab) => SURFACES.map((shown) => [tab, shown] as const))) {
  test(`opens a row's menu of Edit and Delete on ${tab} in the ${surface}, which neither Escape nor choosing from it dismisses`, async ({ page }) => {
    test.slow();
    const title = uniqueTitle('Menu');
    await startOn(page);
    if (tab === RECURRING_TAB) await saveRecurring(page, recurring(title), monthly('2026-12-15'));
    else await saveTemplates(page, 'Two-line mode', [recurring(title)]);
    await page.setViewportSize(viewport);
    await page.goto('/entries');
    await expectFormTakesInput(entryForm(page));
    const list = await openTab(page, tab);
    const button = rowMenuButton(list, title);

    await button.focus();
    await page.keyboard.press('Enter');
    await expect(entryMenu(page).getByRole('menuitem')).toHaveText(['Edit', 'Delete']);
    await arrowDownTo(page, entryMenuItem(page, 'Delete'));
    await page.keyboard.press('Escape');

    await expect(entryMenu(page)).toBeHidden();
    await expect(list).toBeVisible();
    await expect(button).toBeFocused();

    await page.keyboard.press('Enter');
    await arrowDownTo(page, entryMenuItem(page, 'Edit'));
    await page.keyboard.press('Enter');
    await expect(editTemplateDialog(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(editTemplateDialog(page)).toBeHidden();
    await expect(button).toBeFocused();
    await expect(list).toBeVisible();

    await pressRowMenu(list, title, 'Delete');
    await deleteTemplateDialog(page).getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(deleteTemplateDialog(page)).toBeHidden();
    await expect(list).toBeVisible();
  });
}

for (const tab of TABS) {

  test(`opens Delete from a row's menu on ${tab}, keeps the row on Cancel, and once it is deleted keeps focus in the list and the Entry of its Title`, async ({ page }) => {
    test.slow();
    const [gone, kept] = [uniqueTitle('Gone'), uniqueTitle('Kept')];
    await startOn(page);
    for (const title of [gone, kept]) {
      if (tab === RECURRING_TAB) await saveRecurring(page, recurring(title), monthly('2026-12-15'));
      else await saveTemplates(page, 'Two-line mode', [recurring(title)]);
    }
    const memo = await enterTitled(page, gone, '2026-12-01');
    const list = await openTab(page, tab);
    const confirm = deleteTemplateDialog(page);

    await pressRowMenu(list, gone, 'Delete');
    await confirm.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(confirm).toBeHidden();
    await expect(list.getByText(gone, { exact: true })).toBeVisible();

    await pressRowMenu(list, gone, 'Delete');
    await confirm.getByRole('button', { name: 'Delete', exact: true }).click();

    await expect(confirm).toBeHidden();
    await expect(list.getByText(gone, { exact: true })).toHaveCount(0);
    await expect(list.getByText(kept, { exact: true })).toBeVisible();
    await expect(list.locator(':focus')).toHaveCount(1);
    await page.goto('/entries');
    await expect(listedEntry(page, memo)).toBeVisible();
  });
}

test('keeps the menu of the last row of a long list wholly usable', async ({ page }) => {
  test.slow();
  const titles = Array.from({ length: 10 }, (_, index) => uniqueTitle(`Row ${String(index)}`));
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await openEntryForm(page, 'Two-line mode');
  await saveTemplates(page, 'Two-line mode', titles.map((title) => recurring(title)));
  const list = await openList(page);
  const last = titles.at(-1) ?? '';

  await openEntryMenu(templateRow(list, last));

  for (const item of ['Edit', 'Delete']) await entryMenuItem(page, item).click({ trial: true });
  await expect(list).toBeVisible();
});

test('fills nothing when the menu of a Recurring row is pressed', async ({ page }) => {
  test.slow();
  const title = uniqueTitle('Rent');
  await startOn(page);
  await saveRecurring(page, recurring(title), monthly('2026-12-15'));
  const form = entryForm(page);
  const list = await openTab(page, RECURRING_TAB);

  await openEntryMenu(templateRow(list, title));
  await page.keyboard.press('Escape');

  await expect(list).toBeVisible();
  await expectFormEmpty(form);
  await expect(titleField(form)).toHaveValue('');
});

test('shows Add on both tabs, the grip on Frequent entries alone, with nothing to switch on first', async ({ page }) => {
  test.slow();
  const [often, monthlyTitle] = [uniqueTitle('Often'), uniqueTitle('Monthly one')];
  await startOn(page);
  await saveTemplates(page, 'Two-line mode', [recurring(often)]);
  await saveRecurring(page, recurring(monthlyTitle), monthly('2026-12-15'));
  const list = await openTab(page, FREQUENT_TAB);

  await expect(grip(list, often)).toBeVisible();
  await expect(addTemplateButton(list)).toBeVisible();
  await expect(list.getByRole('button', { name: 'Manage', exact: true })).toHaveCount(0);
  await showTab(list, RECURRING_TAB);
  await expect(list.getByText(monthlyTitle, { exact: true })).toBeVisible();
  await expect(list.getByRole('button', { name: /^Move /})).toHaveCount(0);
  await expect(list.getByRole('button', { name: 'Manage', exact: true })).toHaveCount(0);

  await addTemplateButton(list).click();
  await expect(addDialog(page)).toBeVisible();
  await expect(frequentList(page)).toBeVisible();
});
