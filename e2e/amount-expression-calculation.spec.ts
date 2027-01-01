import { expect, test, type Locator, type Page } from '@playwright/test';
import { parkPointer } from './account-row-actions';
import {
  amountAnnounced,
  AT_THE_LIMIT,
  chooseLines,
  expectVisuallyHidden,
  grouped,
  MULTI_LINE_AMOUNTS,
  onlyAmount,
  openForm,
  openFrequentEntry,
  startTwoLineEntry,
  TWO_LINE_AMOUNT,
} from './amount-expressions';
import { BOOKS_OPEN } from './accounts';
import { amountField, budgetTable, expectFigure, expectView, JUNE, main, openPlan, saveButton, signInForBudget } from './budget';
import {
  dateField,
  DAY,
  expectListed,
  fillHeading,
  lineAmount,
  listedEntry,
  memoOf,
  openEditEntry,
  openEntryForm,
  postEntries,
  ADD_ENTRY_NAME,
} from './entries';
import {
  editTemplateDialog,
  memoField,
  reopenList,
  pressRowMenu,
  uniqueTitle,
} from './entry-templates';
import { largestShadeDifferenceSource } from './pixel-rules';
import { holdServerActions, recordServerActionIds } from './routes';
import { ENTRY_LOG } from './entry-surfaces';
import { signIn } from './session';
import { type EntryFormMode } from './settings';
import { waitFrames } from './viewport';

type Amount = {
  readonly typed: string;
  readonly amount: string;
  readonly field: (scope: Locator) => Locator;
};

type Arranged = {
  readonly scope: Locator;
  readonly announcedIn: Locator;
  readonly amounts: readonly [Amount, ...Amount[]];
  readonly save: Locator;
  readonly expectSaved: () => Promise<void>;
};

type ArrangedNewEntry = Arranged & { readonly memo: Locator };

type Surface = {
  readonly name: string;
  readonly arrange: (page: Page) => Promise<Arranged>;
};

const TWO_LINE: readonly [Amount] = [{ ...TWO_LINE_AMOUNT, field: onlyAmount }];

const multiLine = (): readonly [Amount, ...Amount[]] => {
  const [first, ...rest] = MULTI_LINE_AMOUNTS.map((line) => ({
    typed: line.typed,
    amount: line.amount,
    field: (scope: Locator) => lineAmount(scope, line.side, line.account),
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

async function arrangeNewEntry(page: Page, mode: EntryFormMode): Promise<ArrangedNewEntry> {
  let form: Locator;
  let memo: string;
  if (mode === 'Two-line mode') {
    ({ form, memo } = await startTwoLineEntry(page));
  } else {
    form = await openForm(page, mode);
    memo = memoOf('Amount expression');
    await fillHeading(form, { day: DAY, memo });
    await chooseLines(form, MULTI_LINE_AMOUNTS);
  }
  return {
    scope: form,
    announcedIn: page.locator('body'),
    amounts: mode === 'Two-line mode' ? TWO_LINE : multiLine(),
    save: form.getByRole('button', { name: ADD_ENTRY_NAME, exact: true }),
    memo: memoField(form),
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
    announcedIn: dialog,
    amounts: mode === 'Two-line mode' ? TWO_LINE : multiLine(),
    save: dialog.getByRole('button', { name: 'Save', exact: true }),
    expectSaved: async () => {
      await expect(dialog).toBeHidden();
      await expectListed(page, memo, DAY, listedLines(mode));
    },
  };
}

async function arrangeTemplate(page: Page, mode: EntryFormMode): Promise<Arranged> {
  const title = uniqueTitle('Expression');
  const dialog = await openFrequentEntry(page, mode, title);
  const amounts = mode === 'Two-line mode' ? TWO_LINE : multiLine();
  return {
    scope: dialog,
    announcedIn: dialog,
    amounts,
    save: dialog.getByRole('button', { name: 'Save', exact: true }),
    expectSaved: async () => {
      await expect(dialog).toBeHidden();
      await pressRowMenu(await reopenList(page), title, 'Edit');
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
    scope: main(page),
    announcedIn: page.locator('body'),
    amounts: [
      planned('Food', '1200+350', '1550'),
      planned('Transportation', '980*3', '2940'),
      planned('Salary', '3600/3', '1200'),
    ],
    save: saveButton(page),
    expectSaved: async () => {
      await expectView(page, JUNE);
      await expectFigure(budgetTable(page, 'Expenses'), 'Food', 'Budget', '1,550');
      await expectFigure(budgetTable(page, 'Expenses'), 'Transportation', 'Budget', '2,940');
      await expectFigure(budgetTable(page, 'Revenue'), 'Salary', 'Budget', '1,200');
    },
  };
}

const MODES = ['Two-line mode', 'Multi-line mode'] as const;

const REPRESENTATIVE: Surface = {
  name: 'the entry form in Two-line mode',
  arrange: (page) => arrangeNewEntry(page, 'Two-line mode'),
};

const BUDGET_PLAN: Surface = { name: 'the Budget plan', arrange: arrangeBudget };

const SURFACES: readonly Surface[] = [
  REPRESENTATIVE,
  { name: 'the entry form in Multi-line mode', arrange: (page) => arrangeNewEntry(page, 'Multi-line mode') },
  ...MODES.flatMap((mode) => [
    { name: `Edit entry in ${mode}`, arrange: (page: Page) => arrangeEditEntry(page, mode) },
    { name: `the frequent entry dialog in ${mode}`, arrange: (page: Page) => arrangeTemplate(page, mode) },
  ]),
  BUDGET_PLAN,
];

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

const KEYDOWNS_WHILE_HELD = 3;

const FRAMES_TO_SEND = 10;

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

test(`keeps the numeric keypad and leaves an expression as typed while it is edited in ${REPRESENTATIVE.name}`, async ({ page }) => {
  const { scope, amounts } = await REPRESENTATIVE.arrange(page);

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

test(`replaces each expression with its ungrouped amount on leaving its field and saves that amount in ${REPRESENTATIVE.name}`, async ({ page }) => {
  const { scope, amounts, save, expectSaved } = await REPRESENTATIVE.arrange(page);

  for (const { field, typed, amount } of amounts) {
    await field(scope).fill(typed);
    await field(scope).blur();
    await expect(field(scope)).toHaveValue(amount);
  }
  await save.click();

  await expectSaved();
});

for (const { name, arrange } of SURFACES) {
  test(`calculates and saves with one press of the submit button in ${name}`, async ({ page }) => {
    const { scope, amounts, save, expectSaved } = await arrange(page);

    for (const { field, typed } of amounts) {
      await field(scope).fill(typed);
    }
    await save.click();

    await expectSaved();
  });
}

for (const { name, arrange } of [REPRESENTATIVE, BUDGET_PLAN]) {
  test(`calculates on a first Enter, announcing the amount and sending nothing, and saves on a second in ${name}`, async ({ page }) => {
    const { scope, announcedIn, amounts, expectSaved } = await arrange(page);
    for (const { field, amount } of amounts) {
      await field(scope).fill(amount);
    }
    const [{ field, typed, amount }] = amounts;
    await field(scope).fill(typed);
    const sent = recordServerActionIds(page);

    await field(scope).press('Enter');

    await expect(field(scope)).toHaveValue(amount);
    await expect(field(scope)).toBeFocused();
    await expectVisuallyHidden(announcedIn.getByRole('status').filter({ hasText: amountAnnounced(amount) }));
    expect(sent().size).toBe(0);

    await field(scope).press('Enter');

    await expectSaved();
  });
}

test(`calculates without saving while Enter is held on an expression in ${REPRESENTATIVE.name}`, async ({ page }) => {
  const { scope, amounts, expectSaved } = await REPRESENTATIVE.arrange(page);
  for (const { field, amount } of amounts) {
    await field(scope).fill(amount);
  }
  const [{ field, typed, amount }] = amounts;
  await field(scope).fill(typed);
  const sent = recordServerActionIds(page);

  for (let keydown = 0; keydown < KEYDOWNS_WHILE_HELD; keydown += 1) {
    await page.keyboard.down('Enter');
  }
  await page.keyboard.up('Enter');
  await waitFrames(page, FRAMES_TO_SEND);

  await expect(field(scope)).toHaveValue(amount);
  await expect(field(scope)).toBeFocused();
  expect(sent().size).toBe(0);

  await field(scope).press('Enter');

  await expectSaved();
});

for (const mode of MODES) {
  test(`saves the calculated amounts on Enter in the Memo in the entry form in ${mode}`, async ({ page }) => {
    const { scope, amounts, memo, expectSaved } = await arrangeNewEntry(page, mode);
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
    await expect(scope.getByRole('button', { name: 'Adding...', exact: true })).toBeDisabled();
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

const RASTER_NOISE_SHADES = 2;

const shotOf = (form: Locator): Promise<Buffer> =>
  form.screenshot({ animations: 'disabled', caret: 'hide', mask: [dateField(form)] });

async function shotAfterFirstCapture(form: Locator): Promise<Buffer> {
  await shotOf(form);
  return shotOf(form);
}

test('shows nothing new in the entry form after Enter calculates an expression', async ({ page }, testInfo) => {
  const { form } = await startTwoLineEntry(page);
  await onlyAmount(form).fill(TWO_LINE_AMOUNT.amount);
  await parkPointer(page);
  const plain = await shotAfterFirstCapture(form);
  await onlyAmount(form).fill(TWO_LINE_AMOUNT.typed);

  await onlyAmount(form).press('Enter');

  await expect(onlyAmount(form)).toHaveValue(TWO_LINE_AMOUNT.amount);
  let calculated: Buffer | undefined;
  try {
    await expect
      .poll(async () => {
        calculated = await shotOf(form);
        return page.evaluate<number>(largestShadeDifferenceSource(plain, calculated));
      })
      .toBeLessThanOrEqual(RASTER_NOISE_SHADES);
  } catch (failure) {
    await testInfo.attach('before the expression', { body: plain, contentType: 'image/png' });
    if (calculated !== undefined) {
      await testInfo.attach('after Enter', { body: calculated, contentType: 'image/png' });
    }
    throw failure;
  }
});
