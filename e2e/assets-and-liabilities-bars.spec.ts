import { expect, test, type Locator, type Page } from '@playwright/test';
import { TYPE_COLOUR } from './account-type-cues';
import { addAccount, addGroup, BOOKS_OPEN, boxOf } from './accounts';
import { reportTable } from './assets-and-liabilities';
import { ACCENT_TEXT } from './assets-and-liabilities-trend';
import { added, entryOn, type LineAccount, memoOf, postEntries, type TwoLineEntry } from './entries';
import {
  barOf,
  barWidths,
  type BarRow,
  expectBarFillsUpToAmounts,
  expectBarOnRowLine,
  expectBarOverRowWidth,
  expectBarUnderFigures,
  expectNoBars,
  expectProportionalBars,
  expectRowsAsRead,
  expectTotalsAsRead,
} from './report-bars';
import { amountCell, collapseGroup, groupControl, reloadUntilExpanded, reportRow } from './report-tables';
import { ASSETS_AND_LIABILITIES_PATH as REPORT } from './routes';
import { signIn } from './session';
import { LONG_ACCOUNT_NAME, shareCell } from './shares';
import { expectNoSidewaysScroll, PHONE, WIDE } from './viewport';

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

const labelsOf = (rows: readonly BarRow[]): readonly string[] => rows.map(([label]) => label);

const rowName = (row: Locator): Locator => row.getByRole('rowheader');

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
  const sections = [
    ['Assets', ASSETS, 'Cash and deposits', [...labelsOf(ASSETS), 'Total assets']],
    ['Liabilities', LIABILITIES, 'Credit card payable', [...labelsOf(LIABILITIES), 'Total liabilities']],
    ['Totals', TOTALS, 'Total assets', labelsOf(TOTALS)],
  ] as const;

  for (const viewport of [WIDE, PHONE]) {
    await page.setViewportSize(viewport);
    await page.goto(JUNE_LAST);
    for (const [name, rows, largest, labels] of sections) {
      const table = reportTable(page, name);
      await expectProportionalBars(table, rows);
      if (viewport === WIDE) await expectBarFillsUpToAmounts(table, largest, labels);
      else await expectBarOverRowWidth(reportRow(table, largest), largest);
    }
  }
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
    await expectRowsAsRead(
      assets,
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
      [
        ['Credit card payable', '3,000', '115.4%'],
        ['Loans', '-400', '-15.4%'],
        ['Mortgage', '0', '0.0%'],
        ['Overdraft', '-400', '-15.4%'],
      ],
      ['Total liabilities', '2,600'],
    );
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
  const assetsKept = await barWidths(assets, ['Gold', 'Cash and deposits']);
  const liabilitiesKept = await barWidths(liabilities, ['Credit card payable', 'Loans']);
  const expectKept = async (): Promise<void> => {
    for (const [table, labels, kept] of [
      [assets, ['Gold', 'Cash and deposits'], assetsKept],
      [liabilities, ['Credit card payable', 'Loans'], liabilitiesKept],
    ] as const) {
      const widths = await barWidths(table, labels);
      for (const [index, width] of widths.entries()) {
        expect(width, `the bar of ${labels[index] ?? ''}`).toBeCloseTo(kept[index] ?? Number.NaN, 0);
      }
    }
  };

  await collapseGroup(assets, 'Cash and deposits');
  await collapseGroup(liabilities, 'Loans');
  await expectKept();

  await reloadUntilExpanded(page, groupControl(liabilities, 'Loans'), false);
  await expect(groupControl(assets, 'Cash and deposits')).toHaveAttribute('aria-expanded', 'false');
  await expectKept();

  await groupControl(assets, 'Cash and deposits').click();
  await groupControl(liabilities, 'Loans').click();
  await expect(groupControl(liabilities, 'Loans')).toHaveAttribute('aria-expanded', 'true');
  await expectKept();
});

test("stands each bar on its row's line between the name and the amount on a wide window, and under them over the width of the row at 390px", async ({ page }) => {
  test.slow();
  await signInWithReport(page);
  const sections = [
    ['Assets', ASSETS],
    ['Liabilities', LIABILITIES],
    ['Totals', TOTALS],
  ] as const;

  for (const viewport of [WIDE, PHONE]) {
    await page.setViewportSize(viewport);
    await page.goto(JUNE_LAST);
    for (const [name, rows] of sections) {
      const table = reportTable(page, name);
      for (const label of labelsOf(rows)) {
        const row = reportRow(table, label);
        if (viewport === WIDE) {
          await expectBarOnRowLine(row, rowName(row), amountCell(table, label), label);
        } else {
          const figures = name === 'Totals' ? [amountCell(table, label)] : [amountCell(table, label), shareCell(table, label)];
          await expectBarUnderFigures(row, [rowName(row), ...figures], label);
        }
      }
    }
  }
});

test("fills asset and liability bars in their type's colour and the Net worth bar in the Budget page's Net income colour", async ({ page }) => {
  test.slow();
  await signInWithReport(page);
  await page.goto(JUNE_LAST);

  for (const [name, label, colour] of [
    ['Assets', 'Cash and deposits', TYPE_COLOUR.Assets],
    ['Assets', 'Cash', TYPE_COLOUR.Assets],
    ['Assets', 'Gold', TYPE_COLOUR.Assets],
    ['Liabilities', 'Credit card payable', TYPE_COLOUR.Liabilities],
    ['Liabilities', 'Loans', TYPE_COLOUR.Liabilities],
    ['Liabilities', 'Mortgage', TYPE_COLOUR.Liabilities],
    ['Totals', 'Total assets', TYPE_COLOUR.Assets],
    ['Totals', 'Total liabilities', TYPE_COLOUR.Liabilities],
    ['Totals', 'Net worth', ACCENT_TEXT],
  ] as const) {
    await expect(barOf(reportRow(reportTable(page, name), label)), `the bar of ${label}`).toHaveCSS(
      'background-color',
      colour,
    );
  }
});

test('reads the columns, cells, rows and names of the tables with bars as without them', async ({ page }) => {
  test.slow();
  await signInWithReport(page);
  await page.goto(JUNE_LAST);
  const assets = reportTable(page, 'Assets');
  await expect(barOf(reportRow(assets, 'Gold'))).toHaveText('');

  await expectRowsAsRead(
    assets,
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
});

test('draws bars beside a long Account name and a large amount without sideways scrolling, on a wide window and at 390px', async ({ page }) => {
  test.slow();
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await addAccount(page, 'Assets', { name: LONG_ACCOUNT_NAME, activeFrom: BOOKS_OPEN });
  await postEntries(page, [held(added(LONG_ACCOUNT_NAME), '125000000000'), held('Cash', '62500000000')]);

  for (const viewport of [WIDE, PHONE]) {
    await page.setViewportSize(viewport);
    await page.goto(JUNE_LAST);
    const assets = reportTable(page, 'Assets');
    await expectProportionalBars(assets, [
      [LONG_ACCOUNT_NAME, 125_000_000_000],
      ['Cash', 62_500_000_000],
    ]);
    const row = reportRow(assets, LONG_ACCOUNT_NAME);
    const amount = amountCell(assets, LONG_ACCOUNT_NAME);
    if (viewport === WIDE) await expectBarOnRowLine(row, rowName(row), amount, LONG_ACCOUNT_NAME);
    else await expectBarUnderFigures(row, [rowName(row), amount], LONG_ACCOUNT_NAME);
    expect((await boxOf(barOf(row), 'the longest bar')).width, 'the longest bar is long enough to see').toBeGreaterThan(20);
    await expectNoSidewaysScroll(page);
  }
});
