import { randomUUID } from 'node:crypto';
import { expect, type Locator, type Page } from '@playwright/test';
import { grip } from './accounts';
import {
  ENTRY_FORM_NAMES,
  accountChoice,
  accountChoices,
  accountTicks,
  addLine,
  entryMenuButton,
  pressEntryMenuItem,
  type AddedAccount,
  type Line,
  lineAmount,
  lineGroup,
  lineGroups,
  nameOf,
  submit,
  titleField,
  type LineAccount,
  ADD_ENTRY_NAME,
  AMOUNT_NAME,
  SAVE_NAME,
} from './entries';
import { liveRegions, type EntryFormMode } from './settings';
import { selectTab } from './tabs';
import { waitFrames } from './viewport';

export const LIST_NAME = 'Frequent & recurring';

export const EMPTY_FREQUENT = /post often/i;

export const EMPTY_RECURRING = /post regularly/i;

export const OUT_OF_DATE = 'out of date';

export const outOfDateNotice = (list: Locator): Locator => list.getByRole('alert').filter({ hasText: OUT_OF_DATE });

export const listTryAgain = (list: Locator): Locator => list.getByRole('button', { name: 'Try again', exact: true });

export const NO_LONGER_HERE = /no longer here/i;

export const RELOAD_THE_PAGE = /reload/i;

export const TITLE_TAKEN = /\balready\b/i;

export const CHOOSE_ANOTHER = /\b(different|another one|a new one)\b/i;

const BUTTON_NAME = /^Frequent & recurring(, \d+ due)?$/;

export const SAVE_AS_FREQUENT_ENTRY = 'Save as frequent entry';

export const TEMPLATE_LIMIT = 50;

export const SALARY_LINES: readonly Line[] = [
  { side: 'Debit', account: 'Cash', amount: '9000' },
  { side: 'Debit', account: 'Food', amount: '3500' },
  { side: 'Credit', account: 'Salary', amount: '12500' },
];

export const memoField = (scope: Locator): Locator => scope.getByLabel(ENTRY_FORM_NAMES.en.memo, { exact: true });

export type Template = {
  readonly title: string;
  readonly memo: string;
  readonly lines: readonly Line[];
};

export const uniqueTitle = (label: string): string => `${label} ${randomUUID().slice(0, 8)}`;

export const twoLineTemplate = (
  title: string,
  memo: string,
  debit: LineAccount,
  credit: LineAccount,
  amount: string,
): Template => ({
  title,
  memo,
  lines: [
    { side: 'Debit', account: debit, amount },
    { side: 'Credit', account: credit, amount },
  ],
});

export const frequentButton = (page: Page): Locator =>
  page.getByRole('button', { name: BUTTON_NAME });

export const frequentList = (page: Page): Locator =>
  page.getByRole('dialog', { name: LIST_NAME, exact: true });

export const NO_AMOUNT = '\u2014';

export const titlesShown = (list: Locator): Locator => list.getByRole('listitem');

export const templateRow = (list: Locator, title: string): Locator =>
  titlesShown(list).filter({ hasText: title });

async function amountTextOf(list: Locator, title: string): Promise<string> {
  const text = (await templateRow(list, title).textContent()) ?? '';
  return text.replace(title, '');
}

export async function expectRowAmount(list: Locator, title: string, amount: RegExp): Promise<void> {
  await expect.poll(() => amountTextOf(list, title)).toMatch(amount);
}

export async function expectRowWithoutAmount(list: Locator, title: string): Promise<void> {
  await expect.poll(() => amountTextOf(list, title)).toMatch(new RegExp(`^[^\\d]*${NO_AMOUNT}[^\\d]*$`));
}

export async function expectRowLacksAmount(list: Locator, title: string, amount: RegExp): Promise<void> {
  await expect(templateRow(list, title)).toBeVisible();
  await expect.poll(() => amountTextOf(list, title)).not.toMatch(amount);
}

export const ADD_TEMPLATE_NAME = 'Add';
export const ADD_DIALOG_NAME = 'Add frequent entry';
export const EDIT_DIALOG_NAME = 'Edit frequent entry';
export const EDIT_ROW_NAME = 'Edit';

export const addTemplateButton = (list: Locator): Locator =>
  list.getByRole('button', { name: ADD_TEMPLATE_NAME, exact: true });

export const templateTitle = (list: Locator, title: string): Locator =>
  list.getByText(title, { exact: true });

export const rowMenuButton = (list: Locator, title: string): Locator => entryMenuButton(templateRow(list, title));

export const pressRowMenu = (list: Locator, title: string, name: typeof EDIT_ROW_NAME | 'Delete'): Promise<void> =>
  pressEntryMenuItem(templateRow(list, title), name);

export const addDialog = (page: Page): Locator =>
  page.getByRole('dialog', { name: ADD_DIALOG_NAME, exact: true });

export const editTemplateDialog = (page: Page): Locator =>
  page.getByRole('dialog', { name: EDIT_DIALOG_NAME, exact: true });

export const saveAsDialog = (page: Page): Locator =>
  page.getByRole('dialog', { name: SAVE_AS_FREQUENT_ENTRY, exact: true });

export const deleteTemplateDialog = (page: Page): Locator =>
  page.getByRole('dialog', { name: 'Delete frequent entry', exact: true });

export const savedAnnouncement = (page: Page): Locator =>
  liveRegions(page.locator('body')).filter({ hasText: /saved/i }).filter({ hasText: /frequent/i });

export async function openList(page: Page): Promise<Locator> {
  await frequentButton(page).click();
  const list = frequentList(page);
  await expect(list).toBeVisible();
  return list;
}

export async function closeList(page: Page): Promise<void> {
  const list = frequentList(page);
  if (await list.isVisible()) {
    await page.keyboard.press('Escape');
  }
  await expect(list).toBeHidden();
}

export async function reopenList(page: Page): Promise<Locator> {
  await waitFrames(page, 10);
  const list = frequentList(page);
  if (!(await list.isVisible())) await frequentButton(page).click();
  await expect(list).toBeVisible();
  return list;
}

export async function expectMoveSaved(list: Locator): Promise<void> {
  await expect(list.getByRole('list')).not.toHaveAttribute('aria-busy', 'true');
}

export async function pickUp(list: Locator, title: string): Promise<() => Promise<string>> {
  const page = list.page();
  const regions = liveRegions(page.locator('body')).filter({ hasText: title });
  const announced = async (): Promise<string> => (await regions.allTextContents()).join('|');
  await grip(list, title).focus();
  const before = await announced();
  await page.keyboard.press('Space');
  await expect.poll(announced, { message: 'picking up announces the template' }).not.toBe(before);
  return announced;
}

export async function stepDown(page: Page, announced: () => Promise<string>): Promise<void> {
  const before = await announced();
  await page.keyboard.press('ArrowDown');
  await expect.poll(announced, { message: 'the step announces where the template will land' }).not.toBe(before);
}

export async function fillTemplate(dialog: Locator, template: Template, mode: EntryFormMode): Promise<void> {
  await titleField(dialog).fill(template.title);
  await memoField(dialog).fill(template.memo);
  if (mode === 'Multi-line mode') {
    for (const line of template.lines) await addLine(dialog, line);
    return;
  }
  const [debit, credit] = [template.lines.find(({ side }) => side === 'Debit'), template.lines.find(({ side }) => side === 'Credit')];
  if (debit !== undefined) await accountChoice(dialog, 'Debit', nameOf(debit.account)).check();
  if (credit !== undefined) await accountChoice(dialog, 'Credit', nameOf(credit.account)).check();
  await dialog.getByLabel(AMOUNT_NAME).fill(debit?.amount ?? credit?.amount ?? '');
}

export async function expectRefusedTemplate(dialog: Locator): Promise<void> {
  await expect(dialog.getByRole('alert')).toBeVisible();
  await expect(dialog).toBeVisible();
}

export async function saveTemplate(page: Page, template: Template, mode: EntryFormMode): Promise<void> {
  const list = await reopenList(page);
  await selectTab(list, 'Frequent entries');
  await addTemplateButton(list).click();
  const dialog = addDialog(page);
  await expect(dialog).toBeVisible();
  await fillTemplate(dialog, template, mode);
  await submit(dialog, SAVE_NAME);
  await expect(dialog).toBeHidden();
}

export async function saveTemplates(
  page: Page,
  mode: EntryFormMode,
  templates: readonly Template[],
): Promise<void> {
  for (const template of templates) await saveTemplate(page, template, mode);
  await closeList(page);
}

export async function expectListedInOrder(list: Locator, titles: readonly string[]): Promise<void> {
  await expect(titlesShown(list)).toHaveCount(titles.length);
  await expect(titlesShown(list)).toContainText([...titles]);
}

export async function chooseTemplate(page: Page, title: string): Promise<void> {
  const list = await openList(page);
  await templateTitle(list, title).click();
}

export async function fillFormFrom(page: Page, title: string): Promise<void> {
  await chooseTemplate(page, title);
  await expect(frequentList(page)).toBeHidden();
}

export async function expectTwoLineFilled(
  form: Locator,
  expected: {
    readonly debit: LineAccount | undefined;
    readonly credit: LineAccount | undefined;
    readonly amount: string;
  },
): Promise<void> {
  for (const [side, account] of [['Debit', expected.debit], ['Credit', expected.credit]] as const) {
    await expect(accountChoices(form, side)).toBeVisible();
    const checked = accountChoices(form, side).getByRole('radio', { checked: true });
    if (account === undefined) {
      await expect(checked).toHaveCount(0);
    } else {
      await expect(accountChoice(form, side, nameOf(account))).toBeChecked();
    }
  }
  await expect(form.getByLabel(AMOUNT_NAME)).toHaveValue(expected.amount);
}

export async function expectLinesFilled(
  form: Locator,
  lines: readonly Line[],
  ...extra: readonly AddedAccount[]
): Promise<void> {
  await expect(accountTicks(form, 'Debit')).toBeVisible();
  await expect(lineGroups(form, ...extra)).toHaveCount(lines.length);
  for (const line of lines) {
    await expect(lineGroup(form, line.side, line.account)).toBeVisible();
    await expect(lineAmount(form, line.side, line.account)).toHaveValue(line.amount);
  }
}

export async function expectFormEmpty(form: Locator): Promise<void> {
  await expect(titleField(form)).toHaveValue('');
  await expect(form.getByLabel(ENTRY_FORM_NAMES.en.memo, { exact: true })).toHaveValue('');
}

export const addEntryButton = (form: Locator): Locator =>
  form.getByRole('button', { name: ADD_ENTRY_NAME, exact: true });
