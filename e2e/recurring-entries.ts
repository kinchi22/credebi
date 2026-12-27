import { expect, type Locator, type Page } from '@playwright/test';
import { BOOKS_OPEN } from './accounts';
import { colourOf } from './colour';
import { fixToday } from './date-presets';
import { shownDay } from './day-input';
import { accountChoice, dateField, entryForm, escaped, openEntryForm, submit, titleField, type Line } from './entries';
import {
  addDialog,
  addTemplateButton,
  closeList,
  fillTemplate,
  frequentButton,
  LIST_NAME,
  reopenList,
  templateRow,
  twoLineTemplate,
  type Template,
} from './entry-templates';
import { signIn } from './session';
import { type EntryFormMode } from './settings';
import { textStyle } from './shares';
import { expectTabSelected, selectTab, tabOf } from './tabs';

export const TODAY = '2026-12-10';

export const FREQUENT_TAB = 'Frequent entries';

export const RECURRING_TAB = 'Recurring entries';

export const TABS = [FREQUENT_TAB, RECURRING_TAB] as const;

export type TabName = (typeof TABS)[number];

export const WARNING = 'rgb(161, 92, 0)';

export type Repeat = 'Does not repeat' | 'Every month' | 'Every year';

export type Weekend = 'Keep the day' | 'Weekday before' | 'Weekday after';

export type MonthEnd = 'Same day number' | 'Last day of the month';

export type Rule = {
  readonly every: Exclude<Repeat, 'Does not repeat'>;
  readonly first: string;
  readonly weekend?: Weekend;
  readonly monthEnd?: MonthEnd;
};

export const monthly = (first: string): Rule => ({ every: 'Every month', first });

export const yearly = (first: string): Rule => ({ every: 'Every year', first });

export const recurring = (title: string, amount = '1000'): Template =>
  twoLineTemplate(title, `memo of ${title}`, 'Food', 'Cash', amount);

export const linesOfTemplate = (amount: string): readonly Line[] => [
  { side: 'Debit', account: 'Food', amount },
  { side: 'Credit', account: 'Cash', amount },
];

export const radioGroup = (dialog: Locator, name: string): Locator =>
  dialog.getByRole('radiogroup', { name, exact: true }).or(dialog.getByRole('group', { name, exact: true }));

export const radio = (dialog: Locator, group: string, choice: string): Locator =>
  radioGroup(dialog, group).getByRole('radio', { name: choice, exact: true });

export const firstDayField = (dialog: Locator): Locator => dialog.getByLabel('First day', { exact: true });

export async function fillRule(dialog: Locator, rule: Rule): Promise<void> {
  await radio(dialog, 'Repeat', rule.every).check();
  await firstDayField(dialog).fill(rule.first);
  if (rule.weekend !== undefined) await radio(dialog, 'On a weekend', rule.weekend).check();
  if (rule.monthEnd !== undefined) await radio(dialog, 'Month end', rule.monthEnd).check();
}

export async function startOn(page: Page, today = TODAY, mode: EntryFormMode = 'Two-line mode'): Promise<Locator> {
  await fixToday(page, today);
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  return openEntryForm(page, mode);
}

export async function showTab(list: Locator, tab: TabName): Promise<void> {
  await selectTab(list, tab);
  await expectTabSelected(list, TABS, tab);
}

export async function openTab(page: Page, tab: TabName): Promise<Locator> {
  const list = await reopenList(page);
  await showTab(list, tab);
  return list;
}

export async function expectOpenOn(list: Locator, tab: TabName): Promise<void> {
  await expect(tabOf(list, tab)).toBeVisible();
  await expectTabSelected(list, TABS, tab);
}

export async function openAddOn(page: Page, tab: TabName): Promise<Locator> {
  await addTemplateButton(await openTab(page, tab)).click();
  const dialog = addDialog(page);
  await expect(dialog).toBeVisible();
  return dialog;
}

export async function saveRecurring(
  page: Page,
  template: Template,
  rule: Rule,
  mode: EntryFormMode = 'Two-line mode',
): Promise<void> {
  const dialog = await openAddOn(page, RECURRING_TAB);
  await fillTemplate(dialog, template, mode);
  await fillRule(dialog, rule);
  await submit(dialog, 'Save');
  await expect(dialog).toBeHidden();
  await closeList(page);
}

export const shownIn = (day: string): RegExp => new RegExp(`${escaped(day)}(?!\\d|, \\d|\\u5E74)`);

export async function expectRowDay(list: Locator, title: string, day: string): Promise<void> {
  await expect(templateRow(list, title)).toContainText(shownIn(day));
}

export async function expectListedRowDay(page: Page, title: string, day: string): Promise<void> {
  await expectRowDay(await openTab(page, RECURRING_TAB), title, day);
  await closeList(page);
}

export async function chooseRecurring(page: Page, title: string): Promise<void> {
  const list = await openTab(page, RECURRING_TAB);
  await list.getByText(title, { exact: true }).click();
}

export async function fillFromRecurring(page: Page, title: string): Promise<void> {
  await chooseRecurring(page, title);
  await expect(page.getByRole('dialog', { name: LIST_NAME, exact: true })).toBeHidden();
}

export const expectFormDay = (page: Page, day: string): Promise<void> =>
  expect(dateField(entryForm(page))).toHaveValue(shownDay(day));

export async function typeByHand(page: Page, day: string, title: string): Promise<void> {
  const form = entryForm(page);
  await dateField(form).fill(day);
  await titleField(form).fill(title);
  await titleField(form).press('Tab');
  await accountChoice(form, 'Debit', 'Transportation').check();
  await accountChoice(form, 'Credit', 'Cash').check();
  await form.getByLabel('Amount').fill('777');
  await submit(form);
}

export const dueCountName = (count: number): string => `${LIST_NAME}, ${String(count)} due`;

export async function expectDueCount(page: Page, count: number): Promise<void> {
  const button = frequentButton(page);
  await expect(button).toHaveAccessibleName(count === 0 ? LIST_NAME : dueCountName(count));
  await expect(button).toContainText(count === 0 ? /^[^\d]*$/ : new RegExp(`(?<!\\d)${String(count)}(?!\\d)`));
}

export const dayOfRow = (list: Locator, title: string, day: string): Locator =>
  templateRow(list, title).getByText(shownIn(day));

export async function expectVisuallyHidden(word: Locator): Promise<void> {
  await expect(word).toHaveCount(1);
  const box = await word.boundingBox();
  expect(box?.width ?? 0, 'the word takes no room on screen').toBeLessThanOrEqual(1);
  expect(box?.height ?? 0, 'the word takes no room on screen').toBeLessThanOrEqual(1);
}

export type DueWord = 'Today' | 'Overdue';

export async function expectDueRow(list: Locator, title: string, day: string, word: DueWord, upcoming: Locator): Promise<void> {
  const shown = dayOfRow(list, title, day);
  await expect(shown).toBeVisible();
  await expect.poll(() => colourOf(shown)).toBe(WARNING);
  const plain = await textStyle(upcoming);
  expect((await textStyle(shown)).fontWeight, 'a due day is heavier than one still to come').toBeGreaterThan(plain.fontWeight);
  await expectVisuallyHidden(templateRow(list, title).getByText(word, { exact: true }));
}

export async function expectUpcomingRow(list: Locator, title: string, day: string): Promise<void> {
  const shown = dayOfRow(list, title, day);
  await expect(shown).toBeVisible();
  expect(await colourOf(shown)).not.toBe(WARNING);
  await expect(templateRow(list, title)).not.toContainText(/Today|Overdue/);
}
