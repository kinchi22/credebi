import { expect, test, type Locator } from '@playwright/test';
import { expectOrder, grip } from './accounts';
import { shownDay } from './day-input';
import { listedEntry, submit, titleField } from './entries';
import {
  editTemplateDialog,
  fillTemplate,
  frequentList,
  expectTwoLineFilled,
  memoField,
  openList,
  pressRowMenu,
  saveTemplates,
  titlesShown,
  uniqueTitle,
} from './entry-templates';
import {
  enterTitled,
  expectListedRowDay,
  expectOpenOn,
  fillRule,
  firstDayField,
  FREQUENT_TAB,
  monthly,
  openAddOn,
  openTab,
  radio,
  radioGroup,
  recurring,
  RECURRING_TAB,
  saveRecurring,
  showTab,
  startOn,
  TODAY,
  yearly,
  type Rule,
} from './recurring-entries';

const MONTH_HINT = "An entry with the same description counts as that month's.";

const YEAR_HINT = "An entry with the same description counts as that year's.";

const HINT = /An entry with the same description counts/;

async function expectNoRuleFields(dialog: Locator): Promise<void> {
  await expect(radio(dialog, 'Repeat', 'Does not repeat')).toBeChecked();
  await expect(firstDayField(dialog)).toBeHidden();
  await expect(radioGroup(dialog, 'On a weekend')).toBeHidden();
  await expect(radioGroup(dialog, 'Month end')).toBeHidden();
  await expect(dialog.getByText(HINT)).toBeHidden();
}

test('starts Add on Frequent entries with Does not repeat and no other repeat field', async ({ page }) => {
  await startOn(page);

  const dialog = await openAddOn(page, FREQUENT_TAB);

  await expect(radioGroup(dialog, 'Repeat').getByRole('radio')).toHaveCount(3);
  await expectNoRuleFields(dialog);
});

test('starts Add on Recurring entries with Every month, today as the first day and Keep the day', async ({ page }) => {
  await startOn(page);

  const dialog = await openAddOn(page, RECURRING_TAB);

  await expect(radio(dialog, 'Repeat', 'Every month')).toBeChecked();
  await expect(firstDayField(dialog)).toHaveValue(shownDay(TODAY));
  await expect(radio(dialog, 'On a weekend', 'Keep the day')).toBeChecked();
});

test('says that an Entry with the same Description counts as that month\'s, or that year\'s, only while it repeats', async ({ page }) => {
  await startOn(page);
  const dialog = await openAddOn(page, RECURRING_TAB);

  await expect(dialog.getByText(MONTH_HINT, { exact: true })).toBeVisible();
  await radio(dialog, 'Repeat', 'Every year').check();
  await expect(dialog.getByText(YEAR_HINT, { exact: true })).toBeVisible();
  await expect(dialog.getByText(MONTH_HINT, { exact: true })).toBeHidden();
  await radio(dialog, 'Repeat', 'Does not repeat').check();
  await expectNoRuleFields(dialog);
});

for (const [every, offered, days] of [
  ['Every month', 'the last day of a month shorter than 31 days', [['2026-11-30', true], ['2027-02-28', true], ['2027-01-31', false], ['2026-12-15', false], ['2028-02-28', false], ['2028-02-29', true]]],
  ['Every year', 'February 28 of a common year', [['2027-02-28', true], ['2028-02-28', false], ['2028-02-29', false], ['2026-11-30', false]]],
] as const) {
  test(`offers the Month end choice ${every.toLowerCase()} for ${offered} alone`, async ({ page }) => {
    await startOn(page);
    const dialog = await openAddOn(page, RECURRING_TAB);
    await radio(dialog, 'Repeat', every).check();

    for (const [day, shown] of days) {
      await firstDayField(dialog).fill(day);
      await firstDayField(dialog).press('Tab');
      if (shown) await expect(radio(dialog, 'Month end', 'Same day number'), day).toBeChecked();
      else await expect(radioGroup(dialog, 'Month end'), day).toBeHidden();
    }
  });
}

for (const [monthEnd, next] of [['Same day number', 'Dec 30'], ['Last day of the month', 'Dec 31']] as const) {
  test(`follows a first day of November 30 with ${next} for ${monthEnd}`, async ({ page }) => {
    test.slow();
    const title = uniqueTitle('Month end');
    await startOn(page);
    await saveRecurring(page, recurring(title), { ...monthly('2026-11-30'), monthEnd });
    await expectListedRowDay(page, title, 'Nov 30');

    await enterTitled(page, title, '2026-11-30');

    await expectListedRowDay(page, title, next);
  });
}

for (const [monthEnd, next] of [['Same day number', 'Feb 28, 2028'], ['Last day of the month', 'Feb 29, 2028']] as const) {
  test(`follows a yearly first day of February 28, 2027 with ${next} for ${monthEnd}`, async ({ page }) => {
    test.slow();
    const title = uniqueTitle('Year end');
    await startOn(page);
    await saveRecurring(page, recurring(title), { ...yearly('2027-02-28'), monthEnd });
    await expectListedRowDay(page, title, 'Feb 28, 2027');

    await enterTitled(page, title, '2027-02-28');

    await expectListedRowDay(page, title, next);
  });
}

test('uses a shorter month\'s last day, and the User\'s own day again after it', async ({ page }) => {
  test.slow();
  const title = uniqueTitle('The 31st');
  await startOn(page);
  await saveRecurring(page, recurring(title), monthly('2027-01-31'));
  await expectListedRowDay(page, title, 'Jan 31, 2027');

  await enterTitled(page, title, '2027-01-31');
  await expectListedRowDay(page, title, 'Feb 28, 2027');
  await enterTitled(page, title, '2027-02-28');
  await expectListedRowDay(page, title, 'Mar 31, 2027');
});

test('puts a yearly February 29 on February 28 in other years', async ({ page }) => {
  test.slow();
  const title = uniqueTitle('Leap');
  await startOn(page);
  await saveRecurring(page, recurring(title), yearly('2028-02-29'));
  await expectListedRowDay(page, title, 'Feb 29, 2028');

  await enterTitled(page, title, '2028-02-29');

  await expectListedRowDay(page, title, 'Feb 28, 2029');
});

test('takes a first day in the past and shows it', async ({ page }) => {
  test.slow();
  const title = uniqueTitle('Old');
  await startOn(page);

  await saveRecurring(page, recurring(title), monthly('2025-03-14'));

  await expectListedRowDay(page, title, 'Mar 14, 2025');
});

const WEEKEND_CASES: readonly (readonly [string, Rule, string])[] = [
  ['keeps a Saturday', { ...monthly('2026-12-12'), weekend: 'Keep the day' }, 'Dec 12'],
  ['moves a Saturday to the weekday before', { ...monthly('2026-12-12'), weekend: 'Weekday before' }, 'Dec 11'],
  ['moves a Saturday to the weekday after', { ...monthly('2026-12-12'), weekend: 'Weekday after' }, 'Dec 14'],
  ['moves May 1, 2027 forward rather than into April', { ...monthly('2027-05-01'), weekend: 'Weekday before' }, 'May 3, 2027'],
  ['moves January 31, 2027 back rather than into February', { ...monthly('2027-01-31'), weekend: 'Weekday after' }, 'Jan 29, 2027'],
];

for (const [name, rule, day] of WEEKEND_CASES) {
  test(`${name}, as the weekend choice says`, async ({ page }) => {
    test.slow();
    const title = uniqueTitle('Weekend');
    await startOn(page);

    await saveRecurring(page, recurring(title), rule);

    await expectListedRowDay(page, title, day);
  });
}

test('keeps the unmoved day for the Occurrence after a weekend move', async ({ page }) => {
  test.slow();
  const title = uniqueTitle('Moved');
  await startOn(page);
  await saveRecurring(page, recurring(title), { ...monthly('2026-12-12'), weekend: 'Weekday before' });

  await enterTitled(page, title, '2026-12-11');

  await expectListedRowDay(page, title, 'Jan 12, 2027');
});

test('opens Edit with the saved rule, shows the Occurrence a changed rule gives and changes no Entry', async ({ page }) => {
  test.slow();
  const title = uniqueTitle('Changed');
  await startOn(page);
  await saveRecurring(page, recurring(title), { ...monthly('2026-11-30'), weekend: 'Weekday after', monthEnd: 'Last day of the month' });
  const memo = await enterTitled(page, title, '2026-10-01');
  const list = await openTab(page, RECURRING_TAB);
  await pressRowMenu(list, title, 'Edit');
  const dialog = editTemplateDialog(page);

  await expect(radio(dialog, 'Repeat', 'Every month')).toBeChecked();
  await expect(firstDayField(dialog)).toHaveValue(shownDay('2026-11-30'));
  await expect(radio(dialog, 'On a weekend', 'Weekday after')).toBeChecked();
  await expect(radio(dialog, 'Month end', 'Last day of the month')).toBeChecked();
  await fillRule(dialog, yearly('2027-03-02'));
  await submit(dialog, 'Save');
  await expect(dialog).toBeHidden();

  await expectListedRowDay(page, title, 'Mar 2, 2027');
  await expect(listedEntry(page, memo)).toContainText('2026-10-01');
});

test('moves a frequent entry between the tabs as its repeat changes, keeping what it holds and its place in the User\'s order', async ({ page }) => {
  test.slow();
  const [first, second, third] = [uniqueTitle('Alpha'), uniqueTitle('Bravo'), uniqueTitle('Charlie')];
  await startOn(page);
  await saveTemplates(page, 'Two-line mode', [recurring(first), recurring(second, '2500'), recurring(third)]);
  const list = await openList(page);

  await pressRowMenu(list, second, 'Edit');
  const dialog = editTemplateDialog(page);
  await fillRule(dialog, monthly('2026-12-15'));
  await submit(dialog, 'Save');
  await expect(dialog).toBeHidden();

  await expectOpenOn(list, RECURRING_TAB);
  await expect(titlesShown(list)).toContainText([second]);
  await showTab(list, FREQUENT_TAB);
  await expectOrder(list, [first, third]);

  await showTab(list, RECURRING_TAB);
  await pressRowMenu(list, second, 'Edit');
  await expect(titleField(dialog)).toHaveValue(second);
  await expect(memoField(dialog)).toHaveValue(`memo of ${second}`);
  await expectTwoLineFilled(dialog, { debit: 'Food', credit: 'Cash', amount: '2500' });
  await radio(dialog, 'Repeat', 'Does not repeat').check();
  await submit(dialog, 'Save');
  await expect(dialog).toBeHidden();

  await expectOpenOn(list, FREQUENT_TAB);
  await expectOrder(list, [first, second, third]);
  await expect(grip(list, second)).toBeVisible();
  await showTab(list, RECURRING_TAB);
  await expect(titlesShown(list)).toHaveCount(0);
});

test('shows the Recurring entries tab after adding a repeating template from Frequent entries, in Multi-line mode too', async ({ page }) => {
  test.slow();
  const title = uniqueTitle('Lines');
  await startOn(page, TODAY, 'Multi-line mode');
  const dialog = await openAddOn(page, FREQUENT_TAB);
  await fillTemplate(dialog, { title, memo: '', lines: recurring(title, '900').lines }, 'Multi-line mode');
  await fillRule(dialog, monthly('2026-12-15'));
  await submit(dialog, 'Save');
  await expect(dialog).toBeHidden();

  const list = frequentList(page);
  await expectOpenOn(list, RECURRING_TAB);
  await expect(titlesShown(list)).toContainText([title]);
});
