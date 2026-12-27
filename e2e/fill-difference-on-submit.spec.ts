import { randomUUID } from 'node:crypto';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { addOldWallet, OLD_WALLET, row, WALLET_ENDED, WALLET_IN_USE } from './accounts';
import { fillButton, LARGEST_AMOUNT } from './difference-fill';
import {
  addLine,
  addLines,
  amountShown,
  DAY,
  expectListed,
  fillHeading,
  lineAmount,
  lineGroups,
  listedEntry,
  notActiveAlert,
  openEditEntry,
  openMultiLineForm,
  saveEdit,
  submit,
  tickEmpty,
  titleField,
  TITLE_MAX,
  type Line,
  type LineAccount,
  type Listed,
  type Side,
} from './entries';
import { ENTRY_LOG } from './entry-surfaces';
import {
  addEntryButton,
  editTemplateDialog,
  expectLinesFilled,
  fillFormFrom,
  reopenList,
  pressRowMenu,
  saveTemplates,
  uniqueTitle,
} from './entry-templates';
import { holdServerActions, recordServerActionIds } from './routes';

async function startEntry(page: Page, lines: readonly Line[]): Promise<{ form: Locator; memo: string }> {
  const memo = `Fill on submit ${randomUUID()}`;
  const form = await openMultiLineForm(page);
  await fillHeading(form, { day: DAY, memo });
  await addLines(form, lines);
  return { form, memo };
}

async function expectPosted(page: Page, form: Locator, memo: string, lines: readonly Listed[]): Promise<void> {
  await expectListed(page, memo, DAY, lines);
  await expect(lineGroups(form)).toHaveCount(0);
}

async function expectEmptyLogAfterReload(page: Page): Promise<void> {
  await page.reload();
  await expect(ENTRY_LOG.empty(page)).toBeVisible();
}

const TWO_DEBITS: readonly Line[] = [
  { side: 'Debit', account: 'Food', amount: '500' },
  { side: 'Debit', account: 'Transportation', amount: '1000' },
];

const TWO_DEBITS_LISTED: readonly Listed[] = [
  { account: 'Food', amount: '500' },
  { account: 'Transportation', amount: '1,000' },
];

const BALANCED_LISTED: readonly Listed[] = [...TWO_DEBITS_LISTED, { account: 'Cash', amount: '1,500' }];

async function expectNothingSentOrListed(page: Page, sent: () => ReadonlySet<string>): Promise<void> {
  expect(sent().size).toBe(0);
  await expectEmptyLogAfterReload(page);
}

type FilledCase = {
  readonly name: string;
  readonly lines: readonly Line[];
  readonly blank: { readonly side: Side; readonly account: LineAccount; readonly typed: string };
  readonly listed: readonly Listed[];
};

const FILLED: readonly FilledCase[] = [
  {
    name: 'a blank credit with the total of two debits',
    lines: TWO_DEBITS,
    blank: { side: 'Credit', account: 'Cash', typed: '' },
    listed: BALANCED_LISTED,
  },
  {
    name: 'a blank debit when the debits fall short',
    lines: [
      { side: 'Debit', account: 'Food', amount: '700' },
      { side: 'Credit', account: 'Cash', amount: '2000' },
    ],
    blank: { side: 'Debit', account: 'Transportation', typed: '' },
    listed: [
      { account: 'Food', amount: '700' },
      { account: 'Transportation', amount: '1,300' },
      { account: 'Cash', amount: '2,000' },
    ],
  },
  {
    name: 'only what a partly filled short Side still lacks',
    lines: [...TWO_DEBITS, { side: 'Credit', account: 'Cash', amount: '1000' }],
    blank: { side: 'Credit', account: 'Credit card payable', typed: '' },
    listed: [
      ...TWO_DEBITS_LISTED,
      { account: 'Cash', amount: '1,000' },
      { account: 'Credit card payable', amount: '500' },
    ],
  },
  {
    name: 'an amount of only spaces',
    lines: TWO_DEBITS,
    blank: { side: 'Credit', account: 'Cash', typed: '   ' },
    listed: BALANCED_LISTED,
  },
  {
    name: 'a large amount to the exact unit',
    lines: [
      { side: 'Debit', account: 'Food', amount: String(Number(LARGEST_AMOUNT) - 991) },
      { side: 'Debit', account: 'Transportation', amount: '991' },
    ],
    blank: { side: 'Credit', account: 'Cash', typed: '' },
    listed: [
      { account: 'Food', amount: '9,007,199,254,740,000' },
      { account: 'Transportation', amount: '991' },
      { account: 'Cash', amount: '9,007,199,254,740,991' },
    ],
  },
];

for (const { name, lines, blank, listed } of FILLED) {
  test(`fills ${name} and posts the balanced Entry with one press of Add entry`, async ({ page }) => {
    const { form, memo } = await startEntry(page, lines);
    await tickEmpty(form, blank.side, blank.account);
    await lineAmount(form, blank.side, blank.account).fill(blank.typed);

    await submit(form);

    await expectPosted(page, form, memo, listed);
  });
}

for (const field of ['the memo', 'another amount', 'the blank amount'] as const) {
  test(`fills the blank amount and posts the Entry on Enter in ${field}`, async ({ page }) => {
    const { form, memo } = await startEntry(page, TWO_DEBITS);
    await tickEmpty(form, 'Credit', 'Cash');

    const pressedIn = {
      'the memo': form.getByLabel('Memo'),
      'another amount': lineAmount(form, 'Debit', 'Food'),
      'the blank amount': lineAmount(form, 'Credit', 'Cash'),
    }[field];
    await pressedIn.press('Enter');

    await expectPosted(page, form, memo, BALANCED_LISTED);
  });
}

for (const saved of ['Save', 'Enter in the memo'] as const) {
  test(`fills the blank amount and saves the Entry on ${saved} in Edit entry`, async ({ page }) => {
    const { form, memo } = await startEntry(page, [...TWO_DEBITS, { side: 'Credit', account: 'Cash', amount: '1500' }]);
    await submit(form);
    await expect(listedEntry(page, memo)).toHaveCount(1);

    const dialog = await openEditEntry(listedEntry(page, memo));
    await lineAmount(dialog, 'Debit', 'Food').fill('800');
    await tickEmpty(dialog, 'Credit', 'Credit card payable');
    if (saved === 'Save') {
      await saveEdit(dialog);
    } else {
      await dialog.getByLabel('Memo').press('Enter');
      await expect(dialog).toBeHidden();
    }

    await expectListed(page, memo, DAY, [
      { account: 'Food', amount: '800' },
      { account: 'Transportation', amount: '1,000' },
      { account: 'Cash', amount: '1,500' },
      { account: 'Credit card payable', amount: '300' },
    ]);
  });
}

for (const typed of ['', '   ']) {
  const shown = typed === '' ? 'blank' : 'spaces-only';

  test(`points at another blank amount on the larger Side, leaving the ${shown} fillable amount as it is and posting nothing`, async ({ page }) => {
    const { form } = await startEntry(page, [
      { side: 'Debit', account: 'Food', amount: '700' },
      { side: 'Credit', account: 'Cash', amount: '2000' },
    ]);
    await tickEmpty(form, 'Debit', 'Transportation');
    await lineAmount(form, 'Debit', 'Transportation').fill(typed);
    await tickEmpty(form, 'Credit', 'Credit card payable');
    const sent = recordServerActionIds(page);

    await submit(form);

    await expect(lineAmount(form, 'Credit', 'Credit card payable')).toBeFocused();
    await expect(lineAmount(form, 'Debit', 'Transportation')).toHaveValue(typed);
    await expectNothingSentOrListed(page, sent);
  });

  test(`points at text that is not an amount, leaving the ${shown} fillable amount as it is and posting nothing`, async ({ page }) => {
    const { form } = await startEntry(page, [{ side: 'Credit', account: 'Cash', amount: '2000' }]);
    await tickEmpty(form, 'Debit', 'Food');
    await lineAmount(form, 'Debit', 'Food').fill(typed);
    await addLine(form, { side: 'Credit', account: 'Credit card payable', amount: '1,5oo' });
    const sent = recordServerActionIds(page);

    await submit(form);

    await expect(lineAmount(form, 'Credit', 'Credit card payable')).toBeFocused();
    await expect(lineAmount(form, 'Debit', 'Food')).toHaveValue(typed);
    await expectNothingSentOrListed(page, sent);
  });
}

test('points at the day when none is given, leaving the fillable amount blank and posting nothing', async ({ page }) => {
  const { form } = await startEntry(page, TWO_DEBITS);
  await tickEmpty(form, 'Credit', 'Cash');
  await form.getByLabel('Date').fill('');
  const sent = recordServerActionIds(page);

  await submit(form);

  await expect(form.getByLabel('Date')).toBeFocused();
  await expect(lineAmount(form, 'Credit', 'Cash')).toHaveValue('');
  await expectNothingSentOrListed(page, sent);
});

test('refuses a line whose Account is not active on the form\'s day, filling and posting nothing', async ({ page }) => {
  const form = await openMultiLineForm(page, addOldWallet);
  await form.getByLabel('Date').fill(WALLET_IN_USE);
  await addLine(form, { side: 'Debit', account: 'Food', amount: '1500' });
  await tickEmpty(form, 'Credit', OLD_WALLET);
  await tickEmpty(form, 'Credit', 'Cash');
  await form.getByLabel('Date').fill(WALLET_ENDED);
  const sent = recordServerActionIds(page);

  await submit(form);

  await expect(notActiveAlert(form, 'Credit', OLD_WALLET)).toBeVisible();
  await expect(lineAmount(form, 'Credit', 'Cash')).toHaveValue('');
  await expect(lineAmount(form, 'Credit', OLD_WALLET)).toHaveValue('');
  await expectNothingSentOrListed(page, sent);
});

test('posts nothing and points at a blank amount when the short Side has two of them', async ({ page }) => {
  const { form } = await startEntry(page, [{ side: 'Debit', account: 'Food', amount: '1500' }]);
  await tickEmpty(form, 'Credit', 'Cash');
  await tickEmpty(form, 'Credit', 'Credit card payable');
  const sent = recordServerActionIds(page);

  await submit(form);

  await expect(lineAmount(form, 'Credit', 'Cash')).toBeFocused();
  await expect(lineAmount(form, 'Credit', 'Cash')).toHaveValue('');
  await expect(lineAmount(form, 'Credit', 'Credit card payable')).toHaveValue('');
  await expect(addEntryButton(form)).toBeEnabled();
  await expectNothingSentOrListed(page, sent);
});

test('posts nothing and points at the blank amount when the only one is on the larger Side', async ({ page }) => {
  const { form } = await startEntry(page, [
    { side: 'Debit', account: 'Food', amount: '1500' },
    { side: 'Credit', account: 'Cash', amount: '1000' },
  ]);
  await tickEmpty(form, 'Debit', 'Transportation');
  const sent = recordServerActionIds(page);

  await submit(form);

  await expect(lineAmount(form, 'Debit', 'Transportation')).toBeFocused();
  await expect(lineAmount(form, 'Debit', 'Transportation')).toHaveValue('');
  await expectNothingSentOrListed(page, sent);
});

test('refuses typed amounts that do not balance and leaves every one as typed', async ({ page }) => {
  const { form } = await startEntry(page, [...TWO_DEBITS, { side: 'Credit', account: 'Cash', amount: '1000' }]);

  await submit(form);

  await expect(form.getByRole('alert')).toContainText(/balance/i);
  await expect(lineAmount(form, 'Debit', 'Food')).toHaveValue('500');
  await expect(lineAmount(form, 'Debit', 'Transportation')).toHaveValue('1000');
  await expect(lineAmount(form, 'Credit', 'Cash')).toHaveValue('1000');
  await expectEmptyLogAfterReload(page);
});

test('posts an Entry that is already balanced with the amounts typed', async ({ page }) => {
  const { form, memo } = await startEntry(page, [...TWO_DEBITS, { side: 'Credit', account: 'Cash', amount: '1500' }]);

  await submit(form);

  await expectPosted(page, form, memo, BALANCED_LISTED);
});

test('shows the filled amount while the Entry is saving', async ({ page }) => {
  const { form, memo } = await startEntry(page, TWO_DEBITS);
  await tickEmpty(form, 'Credit', 'Cash');
  const saving = await holdServerActions(page, ENTRY_LOG.path);

  await submit(form);

  await expect(form.getByRole('button', { name: 'Adding...', exact: true })).toBeVisible();
  await expect(lineAmount(form, 'Credit', 'Cash')).toHaveValue('1500');
  saving.release();
  await expectPosted(page, form, memo, BALANCED_LISTED);
});

test('keeps the filled amount after the server refuses, leaves it alone when another amount changes, and posts one Entry on the corrected retry', async ({ page }) => {
  const { form, memo } = await startEntry(page, TWO_DEBITS);
  await titleField(form).fill('T'.repeat(TITLE_MAX + 1));
  await tickEmpty(form, 'Credit', 'Cash');

  await submit(form);

  await expect(form.getByRole('alert')).toContainText(/description/i);
  await expect(lineAmount(form, 'Credit', 'Cash')).toHaveValue('1500');
  await expect(lineAmount(form, 'Debit', 'Food')).toHaveValue('500');
  await expect(lineAmount(form, 'Debit', 'Transportation')).toHaveValue('1000');
  await expect(form.getByLabel('Memo')).toHaveValue(memo);
  await expect(titleField(form)).toHaveValue('T'.repeat(TITLE_MAX + 1));

  await lineAmount(form, 'Debit', 'Food').fill('600');
  await expect(lineAmount(form, 'Credit', 'Cash')).toHaveValue('1500');
  await expect(form.getByTestId('difference')).toHaveText(amountShown('100'));
  await titleField(form).fill('Groceries');
  await submit(form);
  await expect(form.getByRole('alert')).toContainText(/balance/i);
  await expect(lineAmount(form, 'Credit', 'Cash')).toHaveValue('1500');

  await lineAmount(form, 'Debit', 'Food').fill('500');
  await submit(form);

  await expectPosted(page, form, memo, BALANCED_LISTED);
  await page.reload();
  await expect(listedEntry(page, memo)).toHaveCount(1);
});

test('posts one Entry when Add entry is pressed twice quickly', async ({ page }) => {
  const { form, memo } = await startEntry(page, TWO_DEBITS);
  await tickEmpty(form, 'Credit', 'Cash');
  const saving = await holdServerActions(page, ENTRY_LOG.path);

  await addEntryButton(form).dblclick();
  await expect(form.getByRole('button', { name: 'Adding...', exact: true })).toBeDisabled();
  saving.release();

  await expectPosted(page, form, memo, BALANCED_LISTED);
  await page.reload();
  await expect(listedEntry(page, memo)).toHaveCount(1);
});

test('fills the blank amount on Fill difference and sends and posts nothing by itself', async ({ page }) => {
  const { form } = await startEntry(page, TWO_DEBITS);
  await tickEmpty(form, 'Credit', 'Cash');
  const sent = recordServerActionIds(page);

  await fillButton(form).click();

  await expect(lineAmount(form, 'Credit', 'Cash')).toHaveValue('1500');
  await expect(addEntryButton(form)).toBeEnabled();
  await expectNothingSentOrListed(page, sent);
});

const ONE_BLANK_TEMPLATE: readonly Line[] = [...TWO_DEBITS, { side: 'Credit', account: 'Cash', amount: '' }];

async function openWithOneBlankTemplate(page: Page): Promise<{ form: Locator; title: string; memo: string }> {
  const title = uniqueTitle('Shared bill');
  const memo = `Shared bill memo ${randomUUID()}`;
  const form = await openMultiLineForm(page);
  await saveTemplates(page, 'Multi-line mode', [{ title, memo, lines: ONE_BLANK_TEMPLATE }]);
  return { form, title, memo };
}

test('keeps the blank amount of an Entry template that is saved, and saved again, with one', async ({ page }) => {
  test.slow();
  const { form, title } = await openWithOneBlankTemplate(page);

  const list = await reopenList(page);
  await expect(row(list, title)).toBeVisible();
  await pressRowMenu(list, title, 'Edit');
  const dialog = editTemplateDialog(page);
  await expect(lineAmount(dialog, 'Credit', 'Cash')).toHaveValue('');
  await submit(dialog, 'Save');
  await expect(dialog).toBeHidden();
  await page.reload();

  await fillFormFrom(page, title);

  await expectLinesFilled(form, ONE_BLANK_TEMPLATE);
});

test('fills the single blank amount of a form filled from an Entry template and posts it with one press of Add entry', async ({ page }) => {
  test.slow();
  const { form, title, memo } = await openWithOneBlankTemplate(page);
  await fillHeading(form, { day: DAY, memo: '' });
  await fillFormFrom(page, title);
  await expectLinesFilled(form, ONE_BLANK_TEMPLATE);

  await submit(form);

  await expectPosted(page, form, memo, BALANCED_LISTED);
});
