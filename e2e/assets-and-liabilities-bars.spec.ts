import { expect, test, type Page } from '@playwright/test';
import { TYPE_COLOUR } from './account-type-cues';
import { addAccount, addGroup, BOOKS_OPEN } from './accounts';
import { reportTable } from './assets-and-liabilities';
import { ACCENT_TEXT } from './assets-and-liabilities-trend';
import { added, entryOn, type LineAccount, memoOf, postEntries, type TwoLineEntry } from './entries';
import {
  type BarRow,
  type BarSection,
  expectBarColours,
  expectBarsHidden,
  expectBarsKeptThroughCollapse,
  expectLongNameBars,
  expectNoBars,
  expectPlacedBars,
  expectProportionalBars,
  expectRowsAsRead,
  expectScaledSections,
  expectTotalsAsRead,
  expectTrueLengthOfSmallBar,
} from './report-bars';
import { ASSETS_AND_LIABILITIES_PATH as REPORT } from './routes';
import { signIn } from './session';
import { LONG_ACCOUNT_NAME } from './shares';
import { PHONE, WIDE } from './viewport';

const IN_JUNE = '2026-06-15';

const JUNE_LAST = `${REPORT}?date=2026-06-30`;

const OPENING = 'Opening balance equity';

const ASSETS: readonly BarRow[] = [
  ['Cash and deposits', 11_000],
  ['Cash', 8000],
  ['Bank deposits', 3000],
  ['Gold', 2000],
];

const LIABILITIES: readonly BarRow[] = [
  ['Credit card payable', 1000],
  ['Loans', 500],
  ['Mortgage', 400],
  ['Overdraft', 100],
];

const TOTALS: readonly BarRow[] = [
  ['Total assets', 13_000],
  ['Total liabilities', 1500],
  ['Net worth', 11_500],
];

const sectionsOf = (page: Page): readonly BarSection[] => [
  { table: reportTable(page, 'Assets'), rows: ASSETS, total: 'Total assets' },
  { table: reportTable(page, 'Liabilities'), rows: LIABILITIES, total: 'Total liabilities' },
  { table: reportTable(page, 'Totals'), rows: TOTALS },
];

const held = (account: LineAccount, amount: string): TwoLineEntry =>
  entryOn(IN_JUNE, memoOf('Held'), account, OPENING, amount);

const owed = (account: LineAccount, amount: string): TwoLineEntry =>
  entryOn(IN_JUNE, memoOf('Owed'), OPENING, account, amount);

async function signInWithGroups(page: Page): Promise<void> {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await addGroup(page, 'Liabilities', { name: 'Loans' });
  await addAccount(page, 'Liabilities', { name: 'Mortgage', group: 'Loans', activeFrom: BOOKS_OPEN });
  await addAccount(page, 'Liabilities', { name: 'Overdraft', group: 'Loans', activeFrom: BOOKS_OPEN });
  await addAccount(page, 'Assets', { name: 'Gold', activeFrom: BOOKS_OPEN });
}

async function signInWithReport(page: Page): Promise<void> {
  await signInWithGroups(page);
  await postEntries(page, [
    held('Cash', '8000'),
    held('Bank deposits', '3000'),
    held(added('Gold'), '2000'),
    owed('Credit card payable', '1000'),
    owed(added('Mortgage'), '400'),
    owed(added('Overdraft'), '100'),
  ]);
}

test('draws the bars of each section and of Totals from one place in proportion to their amounts, group subtotals included, the largest filling the space up to the amounts on a wide window and the whole row at 390px', async ({ page }) => {
  test.slow();
  await signInWithReport(page);

  await expectScaledSections(page, JUNE_LAST, sectionsOf(page));
});

test('draws no bar for an Account or an Account group at 0 or below, keeping its amount and Share, none on the total row of a section and none for a Net worth below 0', async ({ page }) => {
  test.slow();
  await signInWithGroups(page);
  await postEntries(page, [
    held('Cash', '1000'),
    owed('Bank deposits', '200'),
    owed('Credit card payable', '3000'),
    held(added('Overdraft'), '400'),
  ]);

  for (const viewport of [WIDE, PHONE]) {
    await page.setViewportSize(viewport);
    await page.goto(JUNE_LAST);
    const assets = reportTable(page, 'Assets');
    const liabilities = reportTable(page, 'Liabilities');
    const totals = reportTable(page, 'Totals');
    await expectRowsAsRead(
      assets,
      'Share of total assets',
      [
        ['Cash and deposits', '800', '100.0%'],
        ['Cash', '1,000', '125.0%'],
        ['Bank deposits', '-200', '-25.0%'],
        ['Gold', '0', '0.0%'],
      ],
      ['Total assets', '800'],
    );
    await expectRowsAsRead(
      liabilities,
      'Share of total liabilities',
      [
        ['Credit card payable', '3,000', '115.4%'],
        ['Loans', '-400', '-15.4%'],
        ['Mortgage', '0', '0.0%'],
        ['Overdraft', '-400', '-15.4%'],
      ],
      ['Total liabilities', '2,600'],
    );
    await expectProportionalBars(assets, [
      ['Cash and deposits', 800],
      ['Cash', 1000],
    ]);
    await expectProportionalBars(liabilities, [['Credit card payable', 3000]]);
    await expectProportionalBars(totals, [
      ['Total assets', 800],
      ['Total liabilities', 2600],
    ]);
    await expectNoBars(assets, ['Bank deposits', 'Gold', 'Total assets']);
    await expectNoBars(liabilities, ['Loans', 'Mortgage', 'Overdraft', 'Total liabilities']);
    await expectNoBars(totals, ['Net worth']);
  }
});

test('draws no bar for a Net worth of 0', async ({ page }) => {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, [entryOn(IN_JUNE, memoOf('Borrowed'), 'Cash', 'Credit card payable', '1000')]);
  await page.goto(JUNE_LAST);
  const totals = reportTable(page, 'Totals');

  await expectProportionalBars(totals, [
    ['Total assets', 1000],
    ['Total liabilities', 1000],
  ]);
  await expectNoBars(totals, ['Net worth']);
});

test('draws a very small amount beside a large one no longer than its proportion', async ({ page }) => {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, [held('Cash', '1000000'), held('Bank deposits', '1')]);
  const assets = reportTable(page, 'Assets');

  await expectTrueLengthOfSmallBar(page, JUNE_LAST, assets, ['Cash', 1_000_000], 'Bank deposits');
});

test('keeps the length of every bar while a group is collapsed, after a reload and once expanded again, also where an Account of a Collapsed group is the largest row of its section', async ({ page }) => {
  test.slow();
  await signInWithGroups(page);
  await postEntries(page, [
    held('Cash', '1000'),
    owed('Bank deposits', '600'),
    held(added('Gold'), '500'),
    owed(added('Mortgage'), '1000'),
    held(added('Overdraft'), '600'),
    owed('Credit card payable', '500'),
  ]);
  await page.goto(JUNE_LAST);
  const assets = reportTable(page, 'Assets');
  const liabilities = reportTable(page, 'Liabilities');
  await expectProportionalBars(assets, [
    ['Gold', 500],
    ['Cash and deposits', 400],
    ['Cash', 1000],
  ]);
  await expectProportionalBars(liabilities, [
    ['Credit card payable', 500],
    ['Loans', 400],
    ['Mortgage', 1000],
  ]);

  await expectBarsKeptThroughCollapse(page, [
    { table: assets, shown: ['Gold', 'Cash and deposits'], group: { name: 'Cash and deposits', accounts: ['Cash'] } },
    { table: liabilities, shown: ['Credit card payable', 'Loans'], group: { name: 'Loans', accounts: ['Mortgage'] } },
    { table: reportTable(page, 'Totals'), shown: ['Total assets', 'Total liabilities'] },
  ]);
});

test("stands each bar on its row's line between the name and the amount on a wide window, and under them over the width of the row at 390px", async ({ page }) => {
  test.slow();
  await signInWithReport(page);

  await expectPlacedBars(page, JUNE_LAST, sectionsOf(page));
});

test("fills asset and liability bars in their type's colour and the Net worth bar in the Budget page's Net income colour", async ({ page }) => {
  test.slow();
  await signInWithReport(page);
  const assets = reportTable(page, 'Assets');
  const liabilities = reportTable(page, 'Liabilities');
  const totals = reportTable(page, 'Totals');

  await expectBarColours(page, JUNE_LAST, [
    [assets, 'Cash and deposits', TYPE_COLOUR.Assets],
    [assets, 'Cash', TYPE_COLOUR.Assets],
    [assets, 'Gold', TYPE_COLOUR.Assets],
    [liabilities, 'Credit card payable', TYPE_COLOUR.Liabilities],
    [liabilities, 'Loans', TYPE_COLOUR.Liabilities],
    [liabilities, 'Mortgage', TYPE_COLOUR.Liabilities],
    [totals, 'Total assets', TYPE_COLOUR.Assets],
    [totals, 'Total liabilities', TYPE_COLOUR.Liabilities],
    [totals, 'Net worth', ACCENT_TEXT],
  ]);
});

test('reads the columns, cells, rows and names of the tables with bars as without them', async ({ page }) => {
  test.slow();
  await signInWithReport(page);
  await page.goto(JUNE_LAST);
  const assets = reportTable(page, 'Assets');

  await expectRowsAsRead(
    assets,
    'Share of total assets',
    [
      ['Cash and deposits', '11,000', '84.6%'],
      ['Cash', '8,000', '61.5%'],
      ['Bank deposits', '3,000', '23.1%'],
      ['Gold', '2,000', '15.4%'],
    ],
    ['Total assets', '13,000'],
  );
  await expectRowsAsRead(
    reportTable(page, 'Liabilities'),
    'Share of total liabilities',
    [
      ['Credit card payable', '1,000', '66.7%'],
      ['Loans', '500', '33.3%'],
      ['Mortgage', '400', '26.7%'],
      ['Overdraft', '100', '6.7%'],
    ],
    ['Total liabilities', '1,500'],
  );
  await expectTotalsAsRead(reportTable(page, 'Totals'), [
    ['Total assets', '13,000'],
    ['Total liabilities', '1,500'],
    ['Net worth', '11,500'],
  ]);
  for (const name of ['Cash', 'Gold']) {
    await expect(assets.getByRole('link', { name, exact: true })).toBeVisible();
  }
  await expectBarsHidden(assets, ['Cash and deposits', 'Cash', 'Bank deposits', 'Gold']);
  await expectBarsHidden(reportTable(page, 'Liabilities'), ['Credit card payable', 'Loans', 'Mortgage', 'Overdraft']);
  await expectBarsHidden(reportTable(page, 'Totals'), ['Total assets', 'Total liabilities', 'Net worth']);
});

test('draws bars beside a long Account name and a large amount without sideways scrolling, on a wide window and at 390px', async ({ page }) => {
  test.slow();
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await addAccount(page, 'Assets', { name: LONG_ACCOUNT_NAME, activeFrom: BOOKS_OPEN });
  await postEntries(page, [held(added(LONG_ACCOUNT_NAME), '125000000000'), held('Cash', '62500000000')]);

  await expectLongNameBars(page, JUNE_LAST, reportTable(page, 'Assets'), [
    [LONG_ACCOUNT_NAME, 125_000_000_000],
    ['Cash', 62_500_000_000],
  ]);
});
