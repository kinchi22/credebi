import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { addAccount, addGroup, BOOKS_OPEN } from './accounts';
import { reportTable } from './assets-and-liabilities';
import { added, entryOn, intoCash, postEntries } from './entries';
import { tabTo } from './language';
import { accountLink, collapseGroup, groupControl, reloadUntilExpanded } from './report-tables';
import { ASSETS_AND_LIABILITIES_PATH as REPORT, ENTRY_SEARCH_WITH_QUERY } from './routes';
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

const JUNE_LAST = `${REPORT}?date=2026-06-30`;

const OPENING = 'Opening balance equity';

const ASSETS = ['Cash and deposits', 'Cash', 'Bank deposits', 'Gold'] as const;

const LIABILITIES = ['Credit card payable', 'Loans', 'Mortgage', 'Overdraft'] as const;

async function signInWithGroupedAccounts(page: Page): Promise<void> {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await addGroup(page, 'Liabilities', { name: 'Loans' });
  await addAccount(page, 'Liabilities', { name: 'Mortgage', group: 'Loans', activeFrom: BOOKS_OPEN });
  await addAccount(page, 'Liabilities', { name: 'Overdraft', activeFrom: BOOKS_OPEN });
  await addAccount(page, 'Assets', { name: 'Gold', activeFrom: BOOKS_OPEN });
}

async function signInWithMixedReport(page: Page): Promise<void> {
  const run = randomUUID();
  await signInWithGroupedAccounts(page);
  await postEntries(page, [
    intoCash(IN_JUNE, `Paid in ${run}`, '2000'),
    entryOn(IN_JUNE, `Banked ${run}`, 'Bank deposits', OPENING, '4000'),
    entryOn(IN_JUNE, `Bought gold ${run}`, added('Gold'), OPENING, '10000'),
    entryOn(IN_JUNE, `Mortgaged ${run}`, 'Cash', added('Mortgage'), '3000'),
    entryOn(IN_JUNE, `Carded ${run}`, 'Cash', 'Credit card payable', '1000'),
  ]);
}

test('sets each Share smaller than its amount, in the muted text colour, on a row no taller than a row without a Share on a wide window and on one line with its amount at 390px', async ({ page }) => {
  test.slow();
  await signInWithMixedReport(page);

  for (const viewport of [WIDE, PHONE]) {
    await page.setViewportSize(viewport);
    await page.goto(JUNE_LAST);
    for (const [table, labels, total] of [
      [reportTable(page, 'Assets'), ASSETS, 'Total assets'],
      [reportTable(page, 'Liabilities'), LIABILITIES, 'Total liabilities'],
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
  await signInWithMixedReport(page);

  for (const viewport of [WIDE, PHONE]) {
    await page.setViewportSize(viewport);
    await page.goto(JUNE_LAST);
    for (const [table, labels] of [
      [reportTable(page, 'Assets'), ASSETS],
      [reportTable(page, 'Liabilities'), LIABILITIES],
    ] as const) {
      await expectNarrowAlignedShareColumn(table, labels);
    }
  }
});

test('shows a long Account name, a large amount and Shares of -12.5% and 1,250.0% without sideways scrolling, clipping or wrapping a Share, on a wide window and at 390px', async ({ page }) => {
  test.slow();
  const run = randomUUID();
  await signInWithGroupedAccounts(page);
  await addAccount(page, 'Assets', { name: LONG_ACCOUNT_NAME, activeFrom: BOOKS_OPEN });
  await postEntries(page, [
    intoCash(IN_JUNE, `Paid in ${run}`, '125000000'),
    entryOn(IN_JUNE, `Overdrawn ${run}`, OPENING, 'Bank deposits', '113750000'),
    entryOn(IN_JUNE, `Pledged ${run}`, OPENING, added(LONG_ACCOUNT_NAME), '1250000'),
  ]);
  const assets = ['Cash', 'Bank deposits', LONG_ACCOUNT_NAME] as const;

  for (const viewport of [WIDE, PHONE]) {
    await page.setViewportSize(viewport);
    await page.goto(JUNE_LAST);
    await expectShares(reportTable(page, 'Assets'), {
      Cash: '1,250.0%',
      [LONG_ACCOUNT_NAME]: '-12.5%',
    });
    await expectNothingClipped(page, reportTable(page, 'Assets'), assets);
    await expectNothingClipped(page, reportTable(page, 'Liabilities'), LIABILITIES);
  }
});

test('sets an Account group name and subtotal heavier than an Account name and amount, whether the group is expanded or a Collapsed group', async ({ page }) => {
  test.slow();
  await signInWithMixedReport(page);
  await page.goto(JUNE_LAST);
  const assets = reportTable(page, 'Assets');
  const liabilities = reportTable(page, 'Liabilities');

  await expectGroupHeavierThanAccount(assets, 'Cash and deposits', 'Gold');
  await expectGroupHeavierThanAccount(assets, 'Cash and deposits', 'Cash');
  await expectGroupHeavierThanAccount(liabilities, 'Loans', 'Credit card payable');
  await expectGroupHeavierThanAccount(liabilities, 'Loans', 'Mortgage');

  await collapseGroup(assets, 'Cash and deposits');
  await collapseGroup(liabilities, 'Loans');

  await expectGroupHeavierThanAccount(assets, 'Cash and deposits', 'Gold');
  await expectGroupHeavierThanAccount(liabilities, 'Loans', 'Credit card payable');
});

test('sets the Share of a group, of an ungrouped Account and of a grouped Account alike, for an expanded group and a Collapsed group', async ({ page }) => {
  test.slow();
  await signInWithMixedReport(page);
  await page.goto(JUNE_LAST);
  const assets = reportTable(page, 'Assets');
  const liabilities = reportTable(page, 'Liabilities');

  await expectSharesStyledAlike(assets, ['Cash and deposits', 'Gold', 'Cash']);
  await expectSharesStyledAlike(liabilities, ['Loans', 'Credit card payable', 'Mortgage']);

  await collapseGroup(assets, 'Cash and deposits');
  await collapseGroup(liabilities, 'Loans');

  await expectSharesStyledAlike(assets, ['Cash and deposits', 'Gold']);
  await expectSharesStyledAlike(liabilities, ['Loans', 'Credit card payable']);

  await reloadUntilExpanded(page, groupControl(assets, 'Cash and deposits'), false);
  await expectSharesStyledAlike(assets, ['Cash and deposits', 'Gold']);
});

test('keeps Account names opening their Entry search and group names collapsing and expanding by pointer and by keyboard', async ({ page }) => {
  test.slow();
  await signInWithMixedReport(page);
  await page.goto(JUNE_LAST);
  const control = groupControl(reportTable(page, 'Assets'), 'Cash and deposits');

  await control.click();
  await expect(control).toHaveAttribute('aria-expanded', 'false');
  await tabTo(page, control);
  await page.keyboard.press('Enter');
  await expect(control).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Space');
  await expect(control).toHaveAttribute('aria-expanded', 'false');
  await page.keyboard.press('Space');
  await expect(control).toHaveAttribute('aria-expanded', 'true');

  await accountLink(page, 'Assets', 'Gold').click();

  await expect(page).toHaveURL(ENTRY_SEARCH_WITH_QUERY);
});
