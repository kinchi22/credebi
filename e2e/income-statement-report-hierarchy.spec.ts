import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { addAccount, addGroup, BOOKS_OPEN } from './accounts';
import { added, entryOn, postEntries } from './entries';
import { earned, spent, statementTable } from './income-statement';
import { tabTo } from './language';
import { accountLink, collapseGroup, groupControl, reloadUntilExpanded } from './report-tables';
import { ENTRY_SEARCH_WITH_QUERY, INCOME_STATEMENT_PATH as STATEMENT } from './routes';
import { signIn } from './session';
import {
  expectGroupHeavierThanAccount,
  expectNarrowAlignedShareColumn,
  expectNoTallerThanTotal,
  expectNothingClipped,
  expectQuietShare,
  expectShareOnAmountLine,
  expectShares,
  expectSharesStyledAlike,
  LONG_ACCOUNT_NAME,
} from './shares';
import { PHONE, WIDE } from './viewport';

const IN_JUNE = '2026-06-15';

const JUNE = `${STATEMENT}?from=2026-06-01&to=2026-06-30`;

const REVENUE = ['Salary', 'Pay', 'Base pay', 'Tips'] as const;

const EXPENSES = ['Rent', 'Living expenses', 'Food', 'Transportation', 'Other living expenses'] as const;

async function signInWithGroupedAccounts(page: Page): Promise<void> {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await addGroup(page, 'Revenue', { name: 'Pay' });
  await addAccount(page, 'Revenue', { name: 'Base pay', group: 'Pay', activeFrom: BOOKS_OPEN });
  await addAccount(page, 'Revenue', { name: 'Tips', activeFrom: BOOKS_OPEN });
  await addAccount(page, 'Expenses', { name: 'Rent', activeFrom: BOOKS_OPEN });
}

async function signInWithMixedStatement(page: Page): Promise<void> {
  const run = randomUUID();
  await signInWithGroupedAccounts(page);
  await postEntries(page, [
    earned(IN_JUNE, `Salary ${run}`, '6000'),
    earned(IN_JUNE, `Base ${run}`, '4000', added('Base pay')),
    spent(IN_JUNE, `Food ${run}`, '50000'),
    spent(IN_JUNE, `Bus ${run}`, '50000', 'Transportation'),
    spent(IN_JUNE, `Rent ${run}`, '150000', added('Rent')),
  ]);
}

test('sets each Share smaller than its amount, in the muted text colour, on a row no taller than a row without a Share on a wide window and on one line with its amount at 390px', async ({ page }) => {
  test.slow();
  await signInWithMixedStatement(page);

  for (const viewport of [WIDE, PHONE]) {
    await page.setViewportSize(viewport);
    await page.goto(JUNE);
    for (const [table, labels, total] of [
      [statementTable(page, 'Revenue'), REVENUE, 'Total revenue'],
      [statementTable(page, 'Expenses'), EXPENSES, 'Total expenses'],
    ] as const) {
      for (const label of labels) {
        await expectQuietShare(table, label);
        if (viewport === WIDE) await expectNoTallerThanTotal(table, label, total);
        else await expectShareOnAmountLine(table, label);
      }
    }
  }
});

test('sets the Share column narrower than 96px with the right edges of its Shares lined up, on a wide window and at 390px', async ({ page }) => {
  test.slow();
  await signInWithMixedStatement(page);

  for (const viewport of [WIDE, PHONE]) {
    await page.setViewportSize(viewport);
    await page.goto(JUNE);
    for (const [table, labels] of [
      [statementTable(page, 'Revenue'), REVENUE],
      [statementTable(page, 'Expenses'), EXPENSES],
    ] as const) {
      await expectNarrowAlignedShareColumn(table, labels);
    }
  }
});

test('shows a long Account name, a large amount and Shares of -12.5% and 1,250.0% without sideways scrolling, clipping or wrapping a Share, on a wide window and at 390px', async ({ page }) => {
  test.slow();
  const run = randomUUID();
  await signInWithGroupedAccounts(page);
  await addAccount(page, 'Expenses', { name: LONG_ACCOUNT_NAME, activeFrom: BOOKS_OPEN });
  await postEntries(page, [
    spent(IN_JUNE, `Food ${run}`, '125000000'),
    entryOn(IN_JUNE, `Bus back ${run}`, 'Cash', 'Transportation', '1250000'),
    entryOn(IN_JUNE, `Long back ${run}`, 'Cash', added(LONG_ACCOUNT_NAME), '113750000'),
  ]);
  const expenses = ['Food', 'Transportation', LONG_ACCOUNT_NAME] as const;

  for (const viewport of [WIDE, PHONE]) {
    await page.setViewportSize(viewport);
    await page.goto(JUNE);
    await expectShares(statementTable(page, 'Expenses'), {
      Food: '1,250.0%',
      Transportation: '-12.5%',
    });
    await expectNothingClipped(page, statementTable(page, 'Expenses'), expenses);
    await expectNothingClipped(page, statementTable(page, 'Revenue'), REVENUE);
  }
});

test('sets an Account group name and subtotal heavier than an Account name and amount, whether the group is expanded or a Collapsed group', async ({ page }) => {
  test.slow();
  await signInWithMixedStatement(page);
  await page.goto(JUNE);
  const revenue = statementTable(page, 'Revenue');
  const expenses = statementTable(page, 'Expenses');

  await expectGroupHeavierThanAccount(revenue, 'Pay', 'Salary');
  await expectGroupHeavierThanAccount(revenue, 'Pay', 'Base pay');
  await expectGroupHeavierThanAccount(expenses, 'Living expenses', 'Rent');
  await expectGroupHeavierThanAccount(expenses, 'Living expenses', 'Food');

  await collapseGroup(revenue, 'Pay');
  await collapseGroup(expenses, 'Living expenses');

  await expectGroupHeavierThanAccount(revenue, 'Pay', 'Salary');
  await expectGroupHeavierThanAccount(expenses, 'Living expenses', 'Rent');
});

test('sets the Share of a group, of an ungrouped Account and of a grouped Account alike, for an expanded group and a Collapsed group', async ({ page }) => {
  test.slow();
  await signInWithMixedStatement(page);
  await page.goto(JUNE);
  const expenses = statementTable(page, 'Expenses');
  const revenue = statementTable(page, 'Revenue');

  await expectSharesStyledAlike(expenses, ['Living expenses', 'Rent', 'Food']);
  await expectSharesStyledAlike(revenue, ['Pay', 'Salary', 'Base pay']);

  await collapseGroup(expenses, 'Living expenses');
  await collapseGroup(revenue, 'Pay');

  await expectSharesStyledAlike(expenses, ['Living expenses', 'Rent']);
  await expectSharesStyledAlike(revenue, ['Pay', 'Salary']);

  await reloadUntilExpanded(page, groupControl(expenses, 'Living expenses'), false);
  await expectSharesStyledAlike(expenses, ['Living expenses', 'Rent']);
});

test('keeps Account names opening their Entry search and group names collapsing and expanding by pointer and by keyboard', async ({ page }) => {
  test.slow();
  await signInWithMixedStatement(page);
  await page.goto(JUNE);
  const control = groupControl(statementTable(page, 'Expenses'), 'Living expenses');

  await control.click();
  await expect(control).toHaveAttribute('aria-expanded', 'false');
  await tabTo(page, control);
  await page.keyboard.press('Enter');
  await expect(control).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Space');
  await expect(control).toHaveAttribute('aria-expanded', 'false');
  await page.keyboard.press('Space');
  await expect(control).toHaveAttribute('aria-expanded', 'true');

  await accountLink(page, 'Expenses', 'Food').click();

  await expect(page).toHaveURL(ENTRY_SEARCH_WITH_QUERY);
});
