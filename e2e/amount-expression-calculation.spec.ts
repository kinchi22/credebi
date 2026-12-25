import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  amountAnnounced,
  AT_THE_LIMIT,
  chooseLines,
  expectVisuallyHidden,
  fieldOf,
  grouped,
  MULTI_LINE_AMOUNTS,
  onlyAmount,
  openForm,
  startTwoLineEntry,
  TWO_LINE_AMOUNT,
} from './amount-expressions';
import { BOOKS_OPEN } from './accounts';
import { amountField, budgetTable, expectFigure, expectView, JUNE, openPlan, saveButton, signInForBudget } from './budget';
import {
  accountChoice,
  DAY,
  expectListed,
  listedEntry,
  memoOf,
  openEditEntry,
  openEntryForm,
  postEntries,
  titleField,
} from './entries';
import {
  addDialog,
  addTemplateButton,
  editTemplateDialog,
  openManaging,
  rowEdit,
  uniqueTitle,
} from './entry-templates';
import { holdServerActions, recordServerActionIds } from './routes';
import { ENTRY_LOG } from './entry-surfaces';
import { signIn } from './session';
import { type EntryFormMode } from './settings';

type Amount = {
  readonly typed: string;
  readonly amount: string;
  readonly field: (scope: Locator | Page) => Locator;
};

type Arranged = {
  readonly scope: Locator | Page;
  readonly amounts: readonly [Amount, ...Amount[]];
  readonly save: Locator;
  readonly memo: Locator | undefined;
  readonly expectSaved: () => Promise<void>;
};

type Surface = {
  readonly name: string;
  readonly arrange: (page: Page) => Promise<Arranged>;
};

const inForm = (locate: (form: Locator) => Locator): ((scope: Locator | Page) => Locator) =>
  (scope) => locate(scope as Locator);

const TWO_LINE: readonly [Amount] = [{ ...TWO_LINE_AMOUNT, field: inForm(onlyAmount) }];

const multiLine = (): readonly [Amount, ...Amount[]] => {
  const [first, ...rest] = MULTI_LINE_AMOUNTS.map((line) => ({
    typed: line.typed,
    amount: line.amount,
    field: inForm((form) => fieldOf(form, line)),
  }));
  if (first === undefined) throw new Error('an Entry in Multi-line mode has lines');
  return [first, ...rest];
};

const listedLines = (mode: EntryFormMode): readonly { account: string; amount: string }[] =>
  mode === 'Two-line mode'
    ? [
        { account: 'Food', amount: grouped(TWO_LINE_AMOUNT.amount) },
        { account: 'Cash', amount: grouped(TWO_LINE_AMOUNT.amount) },
      ]
    : MULTI_LINE_AMOUNTS.map(({ account, amount }) => ({ account, amount: grouped(amount) }));

async function arrangeNewEntry(page: Page, mode: EntryFormMode): Promise<Arranged> {
  let form: Locator;
  let memo: string;
  if (mode === 'Two-line mode') {
    ({ form, memo } = await startTwoLineEntry(page));
  } else {
    form = await openForm(page, mode);
    memo = memoOf('Amount expression');
    await form.getByLabel('Date').fill(DAY);
    await form.getByLabel('Memo').fill(memo);
    await chooseLines(form, MULTI_LINE_AMOUNTS);
  }
  return {
    scope: form,
    amounts: mode === 'Two-line mode' ? TWO_LINE : multiLine(),
    save: form.getByRole('button', { name: 'Add entry', exact: true }),
    memo: form.getByLabel('Memo'),
    expectSaved: () => expectListed(page, memo, DAY, listedLines(mode)),
  };
}

async function arrangeEditEntry(page: Page, mode: EntryFormMode): Promise<Arranged> {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  const memo = memoOf('Edited amount expression');
  const before =
    mode === 'Two-line mode'
      ? [
          { side: 'Debit' as const, account: 'Food' as const, amount: '100' },
          { side: 'Credit' as const, account: 'Cash' as const, amount: '100' },
        ]
      : MULTI_LINE_AMOUNTS.map(({ side, account }) => ({ side, account, amount: side === 'Debit' ? '100' : '200' }));
  await postEntries(page, [{ day: DAY, memo, lines: before }]);
  await openEntryForm(page, mode);
  const dialog = await openEditEntry(listedEntry(page, memo));
  return {
    scope: dialog,
    amounts: mode === 'Two-line mode' ? TWO_LINE : multiLine(),
    save: dialog.getByRole('button', { name: 'Save', exact: true }),
    memo: dialog.getByLabel('Memo'),
    expectSaved: async () => {
      await expect(dialog).toBeHidden();
      await expectListed(page, memo, DAY, listedLines(mode));
    },
  };
}

async function arrangeTemplate(page: Page, mode: EntryFormMode): Promise<Arranged> {
  await openForm(page, mode);
  const list = await openManaging(page);
  await addTemplateButton(list).click();
  const dialog = addDialog(page);
  const title = uniqueTitle('Expression');
  await titleField(dialog).fill(title);
  if (mode === 'Two-line mode') {
    await accountChoice(dialog, 'Debit', 'Food').check();
    await accountChoice(dialog, 'Credit', 'Cash').check();
  } else {
    await chooseLines(dialog, MULTI_LINE_AMOUNTS);
  }
  const amounts = mode === 'Two-line mode' ? TWO_LINE : multiLine();
  return {
    scope: dialog,
    amounts,
    save: dialog.getByRole('button', { name: 'Save', exact: true }),
    memo: dialog.getByLabel('Memo', { exact: true }),
    expectSaved: async () => {
      await expect(dialog).toBeHidden();
      await rowEdit(await openManaging(page), title).click();
      const saved = editTemplateDialog(page);
      for (const { field, amount } of amounts) {
        await expect(field(saved)).toHaveValue(amount);
      }
    },
  };
}

async function arrangeBudget(page: Page): Promise<Arranged> {
  await signInForBudget(page);
  await openPlan(page, JUNE);
  const planned = (account: string, typed: string, amount: string): Amount => ({
    typed,
    amount,
    field: () => amountField(page, account),
  });
  return {
    scope: page,
    amounts: [
      planned('Food', '1200+350', '1550'),
      planned('Transportation', '980*3', '2940'),
      planned('Salary', '3600/3', '1200'),
    ],
    save: saveButton(page),
    memo: undefined,
    expectSaved: async () => {
      await expectView(page, JUNE);
      await expectFigure(budgetTable(page, 'Expenses'), 'Food', 'Budget', '1,550');
      await expectFigure(budgetTable(page, 'Expenses'), 'Transportation', 'Budget', '2,940');
      await expectFigure(budgetTable(page, 'Revenue'), 'Salary', 'Budget', '1,200');
    },
  };
}

const MODES = ['Two-line mode', 'Multi-line mode'] as const;

const ENTRY_SURFACES: readonly Surface[] = MODES.flatMap((mode) => [
  { name: `the entry form in ${mode}`, arrange: (page: Page) => arrangeNewEntry(page, mode) },
  { name: `Edit entry in ${mode}`, arrange: (page: Page) => arrangeEditEntry(page, mode) },
  { name: `the frequent entry dialog in ${mode}`, arrange: (page: Page) => arrangeTemplate(page, mode) },
]);

const SURFACES: readonly Surface[] = [...ENTRY_SURFACES, { name: 'the Budget plan', arrange: arrangeBudget }];

const EXAMPLES = [
  ['1200+350+480', '2030'],
  ['5000-1200', '3800'],
  ['980*3', '2940'],
  ['3600/3', '1200'],
  ['1000+500*2', '2000'],
  ['(1000+500)*2', '3000'],
  ['980*1.1', '1078'],
  ['1000/3', '333'],
  ['1000/3*3', '1000'],
  ['5/2', '3'],
] as const;

const ACCEPTED = [
  ['980\u00D73', '2940'],
  ['3600\u00F73', '1200'],
  ['5000\u22121200', '3800'],
  [' 1200 + 350 ', '1550'],
  ['-500+1000', '500'],
  ['+500', '500'],
  ['.5*2000', '1000'],
  ['(500)', '500'],
  ['((1+2)*(3+4))', '21'],
  [AT_THE_LIMIT, '59'],
] as const;

async function expectCalculatedOnLeaving(page: Page, cases: readonly (readonly [string, string])[]): Promise<void> {
  const { form } = await startTwoLineEntry(page);
  for (const [typed, amount] of cases) {
    await onlyAmount(form).fill(typed);
    await onlyAmount(form).blur();
    await expect(onlyAmount(form), typed).toHaveValue(amount);
  }
}

test('replaces each example expression with its amount on leaving the field', async ({ page }) => {
  await expectCalculatedOnLeaving(page, EXAMPLES);
});

test('takes pasted operator signs, spaces, a leading sign, a leading point, parentheses and 100 characters', async ({ page }) => {
  await expectCalculatedOnLeaving(page, ACCEPTED);
});

for (const { name, arrange } of SURFACES) {
  test(`keeps the numeric keypad and leaves an expression as typed while it is edited in ${name}`, async ({ page }) => {
    const { scope, amounts } = await arrange(page);

    for (const { field, typed } of amounts) {
      await expect(field(scope)).toHaveAttribute('inputmode', 'numeric');
      await field(scope).fill('');
      await field(scope).pressSequentially(typed.slice(0, -1));
      await expect(field(scope)).toHaveValue(typed.slice(0, -1));
      await field(scope).press(typed.slice(-1));
      await expect(field(scope)).toHaveValue(typed);
      await expect(field(scope)).toBeFocused();
    }
  });

  test(`replaces each expression with its ungrouped amount on leaving its field and saves that amount in ${name}`, async ({ page }) => {
    const { scope, amounts, save, expectSaved } = await arrange(page);

    for (const { field, typed, amount } of amounts) {
      await field(scope).fill(typed);
      await field(scope).blur();
      await expect(field(scope)).toHaveValue(amount);
    }
    await save.click();

    await expectSaved();
  });

  test(`calculates and saves with one press of the submit button in ${name}`, async ({ page }) => {
    const { scope, amounts, save, expectSaved } = await arrange(page);

    for (const { field, typed } of amounts) {
      await field(scope).fill(typed);
    }
    await save.click();

    await expectSaved();
  });

  test(`calculates on a first Enter, announcing the amount and sending nothing, and saves on a second in ${name}`, async ({ page }) => {
    const { scope, amounts, expectSaved } = await arrange(page);
    for (const { field, amount } of amounts) {
      await field(scope).fill(amount);
    }
    const [{ field, typed, amount }] = amounts;
    await field(scope).fill(typed);
    const sent = recordServerActionIds(page);

    await field(scope).press('Enter');

    await expect(field(scope)).toHaveValue(amount);
    await expect(field(scope)).toBeFocused();
    await expectVisuallyHidden(scope.getByRole('status').filter({ hasText: amountAnnounced(amount) }));
    expect(sent().size).toBe(0);

    await field(scope).press('Enter');

    await expectSaved();
  });
}

for (const { name, arrange } of ENTRY_SURFACES) {
  test(`saves the calculated amounts on Enter in the Memo in ${name}`, async ({ page }) => {
    const { scope, amounts, memo, expectSaved } = await arrange(page);
    if (memo === undefined) throw new Error('every entry form has a Memo');
    const written = await memo.inputValue();

    for (const { field, typed } of amounts) {
      await field(scope).fill(typed);
    }
    await memo.fill(written);
    await memo.press('Enter');

    await expectSaved();
  });
}

for (const mode of MODES) {
  test(`posts one Entry when Add entry is pressed twice quickly on an expression in ${mode}`, async ({ page }) => {
    const { scope, amounts, save, expectSaved } = await arrangeNewEntry(page, mode);
    for (const { field, typed } of amounts) {
      await field(scope).fill(typed);
    }
    const saving = await holdServerActions(page, ENTRY_LOG.path);

    await save.dblclick();
    await expect((scope as Locator).getByRole('button', { name: 'Adding...', exact: true })).toBeDisabled();
    saving.release();

    await expectSaved();
    await page.reload();
    await expectSaved();
  });
}

test('posts an Entry at once on Enter on a plain amount', async ({ page }) => {
  const { form, memo } = await startTwoLineEntry(page);
  await onlyAmount(form).fill(TWO_LINE_AMOUNT.amount);

  await onlyAmount(form).press('Enter');

  await expectListed(page, memo, DAY, listedLines('Two-line mode'));
});

test('saves the plan at once on Enter on a plain amount', async ({ page }) => {
  await signInForBudget(page);
  await openPlan(page, JUNE);
  await amountField(page, 'Food').fill('4000');

  await amountField(page, 'Food').press('Enter');

  await expectView(page, JUNE);
  await expectFigure(budgetTable(page, 'Expenses'), 'Food', 'Budget', '4,000');
});

test('shows nothing new in the entry form after Enter calculates an expression', async ({ page }) => {
  const { form } = await startTwoLineEntry(page);
  await onlyAmount(form).fill(TWO_LINE_AMOUNT.amount);
  const plain = await form.screenshot({ animations: 'disabled', caret: 'hide' });
  await onlyAmount(form).fill(TWO_LINE_AMOUNT.typed);

  await onlyAmount(form).press('Enter');

  await expect(onlyAmount(form)).toHaveValue(TWO_LINE_AMOUNT.amount);
  await expect
    .poll(async () => (await form.screenshot({ animations: 'disabled', caret: 'hide' })).equals(plain))
    .toBe(true);
});
