import { expect, test, type Locator, type Page } from '@playwright/test';
import { TYPE_COLOUR } from './account-type-cues';
import { addAccount, addGroup, BOOKS_OPEN } from './accounts';
import { dated, reportTable } from './assets-and-liabilities';
import { added, entryOn, type LineAccount, memoOf, postEntries, type TwoLineEntry } from './entries';
import { earned, spent, statementTable } from './income-statement';
import { CATALOGUE, expectSettingsPageIn, type Language, languageChoice, documentLanguage } from './language';
import {
  type BarRow,
  barOf,
  expectBarFillsColumn,
  expectBarsHidden,
  expectBarsKeptThroughCollapse,
  expectNoBars,
  expectProportionalBars,
  expectRowsAsRead,
  expectTotalsAsRead,
} from './report-bars';
import { groupControl, namedTable, reportRow } from './report-tables';
import { INCOME_STATEMENT_PATH as STATEMENT, SETTINGS_PATH } from './routes';
import {
  type BrokenSection,
  expectBarsClearOfFigures,
  expectBrokenSection,
  expectNotes,
  expectPlainSection,
  expectWholeBar,
  NOT_TO_SCALE,
  type NotedSection,
  type PlainSection,
} from './scale-breaks';
import { signIn } from './session';
import { LONG_ACCOUNT_NAME } from './shares';
import { atBothWidths, expectNoSidewaysScroll, PHONE, viewportOf, WIDE } from './viewport';
import { HANGUL, JAPANESE } from './typed-text';

const IN_JUNE = '2026-06-15';

const JUNE_LAST = dated('2026-06-30');

const OPENING = 'Opening balance equity';

const NOTE: Readonly<Record<Language, RegExp>> = {
  en: NOT_TO_SCALE,
  ko: HANGUL,
  ja: JAPANESE,
};

const TOTAL_ASSETS: Readonly<Record<Language, string>> = {
  en: 'Total assets',
  ko: '\uC790\uC0B0 \uD569\uACC4',
  ja: '\u8CC7\u7523\u5408\u8A08',
};

const TOTALS_NAMES: Readonly<Record<Language, string>> = {
  en: 'Totals',
  ko: '\uD569\uACC4',
  ja: '\u5408\u8A08',
};

type Bars = Pick<BrokenSection, 'broken' | 'unbroken' | 'scale'>;

const held = (account: LineAccount, amount: string): TwoLineEntry =>
  entryOn(IN_JUNE, memoOf('Held'), account, OPENING, amount);

const owed = (account: LineAccount, amount: string): TwoLineEntry =>
  entryOn(IN_JUNE, memoOf('Owed'), OPENING, account, amount);

const addAssets = async (page: Page, ...names: readonly string[]): Promise<void> => {
  for (const name of names) await addAccount(page, 'Assets', { name, activeFrom: BOOKS_OPEN });
};

const addLiabilities = async (page: Page, ...names: readonly string[]): Promise<void> => {
  for (const name of names) await addAccount(page, 'Liabilities', { name, activeFrom: BOOKS_OPEN });
};

const assetsOf = (page: Page): Locator => reportTable(page, 'Assets');

const liabilitiesOf = (page: Page): Locator => reportTable(page, 'Liabilities');

const tablesOf = (page: Page): readonly Locator[] => [assetsOf(page), liabilitiesOf(page), reportTable(page, 'Totals')];

const brokenAssets = (page: Page, bars: Bars): BrokenSection => ({ table: assetsOf(page), colour: TYPE_COLOUR.Assets, total: 'Total assets', ...bars });

const brokenLiabilities = (page: Page, bars: Bars): BrokenSection => ({ table: liabilitiesOf(page), colour: TYPE_COLOUR.Liabilities, total: 'Total liabilities', ...bars });

const plainAssets = (page: Page, rows: readonly BarRow[]): PlainSection => ({
  table: assetsOf(page),
  colour: TYPE_COLOUR.Assets,
  total: 'Total assets',
  rows,
});

const plainLiabilities = (page: Page, rows: readonly BarRow[]): PlainSection => ({
  table: liabilitiesOf(page),
  colour: TYPE_COLOUR.Liabilities,
  total: 'Total liabilities',
  rows,
});

const notedAssets = (page: Page, beside = 'Gold'): NotedSection => ({ table: assetsOf(page), total: 'Total assets', beside });

const notedLiabilities = (page: Page, beside: string): NotedSection => ({
  table: liabilitiesOf(page),
  total: 'Total liabilities',
  beside,
});

const expectNotesUnder = (page: Page, ...under: readonly NotedSection[]): Promise<void> =>
  expectNotes(page, NOTE.en, { tables: tablesOf(page), under });

const DOMINANT_ASSETS: Bars = {
  broken: [['Gold', 835]],
  unbroken: [
    ['Cash and deposits', 140],
    ['Cash', 90],
    ['Bank deposits', 50],
    ['Silver', 25],
  ],
  scale: 140,
};

const DOMINANT_LIABILITIES: Bars = {
  broken: [['Mortgage', 10_000]],
  unbroken: [
    ['Car loan', 1000],
    ['Credit card payable', 100],
    ['Overdraft', 90],
    ['Student loan', 80],
  ],
  scale: 1000,
};

const DISTRIBUTED_ASSETS_COLLAPSED: Bars = {
  broken: [['Property', 69_860_000]],
  unbroken: [
    ['Investments', 8_753_810],
    ['Cash and deposits', 4_517_901],
    ['Other', 286_900],
    ['Foreign currency', 203_052],
    ['Code payments', 47_373],
  ],
  scale: 8_753_810,
};

const DISTRIBUTED_ASSETS_EXPANDED: Bars = {
  broken: [...DISTRIBUTED_ASSETS_COLLAPSED.broken, ['Apartment', 69_860_000]],
  unbroken: [
    ...DISTRIBUTED_ASSETS_COLLAPSED.unbroken,
    ['Pension fund', 5_099_580],
    ['Brokerage', 3_654_230],
    ['Bank deposits', 4_300_000],
    ['Cash', 150_000],
    ['Savings box', 67_901],
  ],
  scale: 8_753_810,
};

const SEVERAL_DOMINANT_LIABILITIES: Bars = {
  broken: [
    ['Mortgage', 1000],
    ['Car loan', 900],
  ],
  unbroken: [
    ['Credit card payable', 100],
    ['Overdraft', 90],
    ['Student loan', 80],
  ],
  scale: 100,
};

async function signInWithDominantBalances(page: Page): Promise<void> {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await addAssets(page, 'Gold', 'Silver');
  await addLiabilities(page, 'Mortgage', 'Car loan', 'Overdraft', 'Student loan');
  await postEntries(page, [
    held(added('Gold'), '835'),
    held('Cash', '90'),
    held('Bank deposits', '50'),
    held(added('Silver'), '25'),
    owed(added('Mortgage'), '10000'),
    owed(added('Car loan'), '1000'),
    owed('Credit card payable', '100'),
    owed(added('Overdraft'), '90'),
    owed(added('Student loan'), '80'),
  ]);
}

async function signInWithDominantAssets(page: Page): Promise<void> {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await addAssets(page, 'Gold', 'Silver');
  await addLiabilities(page, 'Mortgage');
  await postEntries(page, [
    held(added('Gold'), '835'),
    held('Cash', '90'),
    held('Bank deposits', '50'),
    held(added('Silver'), '25'),
    owed('Credit card payable', '1000'),
    owed(added('Mortgage'), '500'),
  ]);
}

test('breaks the one dominant asset and the one dominant liability, drawing the other bars in proportion, the longest 24px short of the column, with a muted line under each table', async ({ page }) => {
  test.slow();
  await signInWithDominantBalances(page);

  await atBothWidths(page, JUNE_LAST, async (viewport) => {
    const assets = brokenAssets(page, DOMINANT_ASSETS);
    const liabilities = brokenLiabilities(page, DOMINANT_LIABILITIES);
    await expectBrokenSection(viewport, assets);
    await expectBrokenSection(viewport, liabilities);
    await expectNotesUnder(page, notedAssets(page), notedLiabilities(page, 'Mortgage'));
  });
});

test('breaks only the most dominant asset group and its equally large Account, and each of several similarly dominant liabilities, with groups collapsed and expanded', async ({ page }) => {
  test.slow();
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await addGroup(page, 'Assets', { name: 'Investments' });
  await addGroup(page, 'Assets', { name: 'Property' });
  const grouped = [
    ['Savings box', 'Cash and deposits'],
    ['Brokerage', 'Investments'],
    ['Pension fund', 'Investments'],
    ['Apartment', 'Property'],
  ] as const;
  for (const [name, group] of grouped) await addAccount(page, 'Assets', { name, group, activeFrom: BOOKS_OPEN });
  await addAssets(page, 'Code payments', 'Foreign currency', 'Other');
  await addLiabilities(page, 'Mortgage', 'Car loan', 'Overdraft', 'Student loan');
  await postEntries(page, [
    held('Cash', '150000'),
    held('Bank deposits', '4300000'),
    held(added('Savings box'), '67901'),
    held(added('Code payments'), '47373'),
    held(added('Foreign currency'), '203052'),
    held(added('Brokerage'), '3654230'),
    held(added('Pension fund'), '5099580'),
    held(added('Apartment'), '69860000'),
    held(added('Other'), '286900'),
    owed(added('Mortgage'), '1000'),
    owed(added('Car loan'), '900'),
    owed('Credit card payable', '100'),
    owed(added('Overdraft'), '90'),
    owed(added('Student loan'), '80'),
  ]);

  await atBothWidths(page, JUNE_LAST, async (viewport) => {
    const controls = ['Cash and deposits', 'Investments', 'Property'].map((name) => groupControl(assetsOf(page), name));
    const expectState = async (assets: Bars): Promise<void> => {
      await expectBrokenSection(viewport, brokenAssets(page, assets));
      await expectBrokenSection(viewport, brokenLiabilities(page, SEVERAL_DOMINANT_LIABILITIES));
      await expectNotesUnder(page, notedAssets(page, 'Property'), notedLiabilities(page, 'Mortgage'));
    };

    for (const control of controls) {
      if ((await control.getAttribute('aria-expanded')) === 'false') await control.click();
      await expect(control).toHaveAttribute('aria-expanded', 'true');
    }
    await expectState(DISTRIBUTED_ASSETS_EXPANDED);

    for (const control of controls) {
      await control.click();
      await expect(control).toHaveAttribute('aria-expanded', 'false');
    }
    await expectState(DISTRIBUTED_ASSETS_COLLAPSED);
  });
});

test('breaks both a dominant Account group and its equally large Account, and a group five times every other balance', async ({ page }) => {
  test.slow();
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await addGroup(page, 'Assets', { name: 'Property' });
  await addAccount(page, 'Assets', { name: 'Apartment', group: 'Property', activeFrom: BOOKS_OPEN });
  await addGroup(page, 'Liabilities', { name: 'Loans' });
  const loans = ['Mortgage', 'Car loan', 'Overdraft', 'Student loan', 'Family loan'];
  for (const name of loans) {
    await addAccount(page, 'Liabilities', { name, group: 'Loans', activeFrom: BOOKS_OPEN });
  }
  await postEntries(page, [
    held(added('Apartment'), '835'),
    held('Cash', '90'),
    held('Bank deposits', '50'),
    owed('Credit card payable', '100'),
    ...loans.map((name) => owed(added(name), '100')),
  ]);

  await atBothWidths(page, JUNE_LAST, async (viewport) => {
    await expectBrokenSection(
      viewport,
      brokenAssets(page, {
        broken: [
          ['Property', 835],
          ['Apartment', 835],
        ],
        unbroken: [
          ['Cash and deposits', 140],
          ['Cash', 90],
          ['Bank deposits', 50],
        ],
        scale: 140,
      }),
    );
    await expectBrokenSection(
      viewport,
      brokenLiabilities(page, {
        broken: [['Loans', 500]],
        unbroken: [['Credit card payable', 100], ...loans.map((name) => [name, 100] as const)],
        scale: 100,
      }),
    );
  });
});

test('breaks the bars of the assets alone when only the assets have a dominant balance', async ({ page }) => {
  test.slow();
  await signInWithDominantAssets(page);

  await atBothWidths(page, JUNE_LAST, async (viewport) => {
    await expectBrokenSection(viewport, brokenAssets(page, DOMINANT_ASSETS));
    await expectPlainSection(
      viewport,
      plainLiabilities(page, [
        ['Credit card payable', 1000],
        ['Mortgage', 500],
      ]),
    );
    await expectNotesUnder(page, notedAssets(page));
  });
});

test('breaks the bars of the liabilities alone when only the liabilities have a dominant balance', async ({ page }) => {
  test.slow();
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await addAssets(page, 'Gold');
  await addLiabilities(page, 'Mortgage', 'Overdraft');
  await postEntries(page, [
    held('Cash', '1000'),
    held(added('Gold'), '500'),
    owed(added('Mortgage'), '835'),
    owed('Credit card payable', '90'),
    owed(added('Overdraft'), '50'),
  ]);

  await atBothWidths(page, JUNE_LAST, async (viewport) => {
    const liabilities = brokenLiabilities(page, {
      broken: [['Mortgage', 835]],
      unbroken: [
        ['Credit card payable', 90],
        ['Overdraft', 50],
      ],
      scale: 90,
    });
    await expectBrokenSection(viewport, liabilities);
    await expectPlainSection(
      viewport,
      plainAssets(page, [
        ['Cash and deposits', 1000],
        ['Cash', 1000],
        ['Gold', 500],
      ]),
    );
    await expectNotesUnder(page, notedLiabilities(page, 'Mortgage'));
  });
});

test('draws no break for ordinary balances or where the Accounts above the gap are not fewer than those below it, the longest bar filling the column', async ({ page }) => {
  test.slow();
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await addAssets(page, 'Gold');
  await addLiabilities(page, 'Mortgage', 'Overdraft', 'Student loan');
  await postEntries(page, [
    held('Cash', '1000000'),
    held(added('Gold'), '1'),
    owed('Credit card payable', '1000'),
    owed(added('Mortgage'), '900'),
    owed(added('Overdraft'), '800'),
    owed(added('Student loan'), '50'),
  ]);

  await atBothWidths(page, JUNE_LAST, async (viewport) => {
    await expectPlainSection(
      viewport,
      plainAssets(page, [
        ['Cash and deposits', 1_000_000],
        ['Cash', 1_000_000],
      ]),
    );
    await expectPlainSection(
      viewport,
      plainLiabilities(page, [
        ['Credit card payable', 1000],
        ['Mortgage', 900],
        ['Overdraft', 800],
        ['Student loan', 50],
      ]),
    );
    await expectNotesUnder(page);
  });
});

test('draws no break where every gap is under five times, though the Accounts above each are fewer than those below', async ({ page }) => {
  test.slow();
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await addLiabilities(page, 'Mortgage', 'Overdraft', 'Student loan');
  await postEntries(page, [
    owed('Credit card payable', '499'),
    owed(added('Mortgage'), '100'),
    owed(added('Overdraft'), '90'),
    owed(added('Student loan'), '80'),
  ]);

  await atBothWidths(page, JUNE_LAST, async (viewport) => {
    await expectPlainSection(
      viewport,
      plainLiabilities(page, [
        ['Credit card payable', 499],
        ['Mortgage', 100],
        ['Overdraft', 90],
        ['Student loan', 80],
      ]),
    );
    await expectNotesUnder(page);
  });
});

test('gives balances of zero and below no bar and no part in deciding the scale or the break', async ({ page }) => {
  test.slow();
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await addAssets(page, 'Gold', 'Silver');
  await addLiabilities(page, 'Mortgage', 'Overdraft', 'Car loan', 'Student loan');
  await postEntries(page, [
    held(added('Gold'), '835'),
    held('Cash', '90'),
    owed('Bank deposits', '40'),
    owed(added('Mortgage'), '835'),
    owed('Credit card payable', '90'),
    owed(added('Overdraft'), '50'),
    held(added('Car loan'), '400'),
  ]);

  await atBothWidths(page, JUNE_LAST, async (viewport) => {
    await expectPlainSection(
      viewport,
      plainAssets(page, [
        ['Gold', 835],
        ['Cash and deposits', 50],
        ['Cash', 90],
      ]),
    );
    const liabilities = brokenLiabilities(page, {
      broken: [['Mortgage', 835]],
      unbroken: [
        ['Credit card payable', 90],
        ['Overdraft', 50],
      ],
      scale: 90,
    });
    await expectBrokenSection(viewport, liabilities);
    await expectNoBars(assetsOf(page), ['Bank deposits', 'Silver']);
    await expectNoBars(liabilitiesOf(page), ['Car loan', 'Student loan']);
    await expectNotesUnder(page, notedLiabilities(page, 'Mortgage'));
  });
});

test('keeps every bar, break and line while groups are collapsed, after a reload and once expanded again, also when the only broken bar is hidden in its group', async ({ page }) => {
  test.slow();
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await addAssets(page, 'Gold', 'Silver', 'Copper');
  await addGroup(page, 'Liabilities', { name: 'Loans' });
  for (const name of ['Mortgage', 'Overdraft']) {
    await addAccount(page, 'Liabilities', { name, group: 'Loans', activeFrom: BOOKS_OPEN });
  }
  await addLiabilities(page, 'Family loan');
  await postEntries(page, [
    held('Cash', '835'),
    owed('Bank deposits', '800'),
    held(added('Gold'), '50'),
    held(added('Silver'), '40'),
    held(added('Copper'), '25'),
    owed(added('Mortgage'), '1000'),
    owed(added('Overdraft'), '100'),
    owed('Credit card payable', '90'),
    owed(added('Family loan'), '80'),
  ]);

  const assetsShown: readonly BarRow[] = [
    ['Cash and deposits', 35],
    ['Gold', 50],
    ['Silver', 40],
    ['Copper', 25],
  ];
  const liabilitiesCollapsed: Bars = {
    broken: [['Loans', 1100]],
    unbroken: [
      ['Credit card payable', 90],
      ['Family loan', 80],
    ],
    scale: 100,
  };
  const liabilitiesExpanded: Bars = {
    broken: [...liabilitiesCollapsed.broken, ['Mortgage', 1000]],
    unbroken: [...liabilitiesCollapsed.unbroken, ['Overdraft', 100]],
    scale: 100,
  };
  const labelsOf = (rows: readonly BarRow[]): readonly string[] => rows.map(([label]) => label);

  const expectState = async (expanded: boolean): Promise<void> => {
    const viewport = viewportOf(page);
    await expectBrokenSection(viewport, brokenLiabilities(page, expanded ? liabilitiesExpanded : liabilitiesCollapsed));
    if (expanded) {
      await expectBrokenSection(viewport, brokenAssets(page, { broken: [['Cash', 835]], unbroken: assetsShown, scale: 50 }));
    } else {
      await expectProportionalBars(assetsOf(page), assetsShown);
      for (const [label] of assetsShown) await expectWholeBar(assetsOf(page), label, TYPE_COLOUR.Assets);
    }
    await expectNotesUnder(page, notedAssets(page), notedLiabilities(page, 'Loans'));
  };

  await atBothWidths(page, JUNE_LAST, async () => {
    for (const control of [
      groupControl(assetsOf(page), 'Cash and deposits'),
      groupControl(liabilitiesOf(page), 'Loans'),
    ]) {
      if ((await control.getAttribute('aria-expanded')) === 'false') await control.click();
      await expect(control).toHaveAttribute('aria-expanded', 'true');
    }

    await expectBarsKeptThroughCollapse(
      page,
      [
        { table: assetsOf(page), shown: labelsOf(assetsShown), group: { name: 'Cash and deposits', accounts: ['Cash'] } },
        {
          table: liabilitiesOf(page),
          shown: labelsOf([...liabilitiesCollapsed.broken, ...liabilitiesCollapsed.unbroken]),
          group: { name: 'Loans', accounts: ['Mortgage', 'Overdraft'] },
        },
      ],
      expectState,
    );
  });
});

test('says in each Language what the wave means under a table with a break alone, hidden from assistive technology', async ({ page }) => {
  test.slow();
  await signInWithDominantAssets(page);

  let shown: Language = 'en';
  for (const language of ['en', 'ko', 'ja'] as const) {
    if (language !== shown) {
      await page.setViewportSize(WIDE);
      await page.goto(SETTINGS_PATH);
      await languageChoice(page, shown, language).check();
      await expectSettingsPageIn(page, language);
      shown = language;
    }
    await atBothWidths(page, JUNE_LAST, async () => {
      const { types } = CATALOGUE[language].accounts;
      const assets = namedTable(page, types.Assets);
      await expect(documentLanguage(page)).toHaveAttribute('lang', language);
      await expect(barOf(reportRow(assets, 'Gold'))).toHaveCount(1);
      await expectNotes(page, NOTE[language], {
        tables: [assets, namedTable(page, types.Liabilities), namedTable(page, TOTALS_NAMES[language])],
        under: [{ table: assets, total: TOTAL_ASSETS[language], beside: 'Gold' }],
      });
    });
  }
});

test('reads amounts, Shares, rows and names beside broken bars, covering no figure, with Totals on one linear scale and no sideways scroll at 390px', async ({ page }) => {
  test.slow();
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await addAssets(page, 'Gold');
  await addLiabilities(page, LONG_ACCOUNT_NAME, 'Overdraft');
  await postEntries(page, [
    held(added('Gold'), '835000000000'),
    held('Cash', '100000000000'),
    held('Bank deposits', '65000000000'),
    owed(added(LONG_ACCOUNT_NAME), '9000000000000'),
    owed('Credit card payable', '600000000000'),
    owed(added('Overdraft'), '400000000000'),
  ]);

  await atBothWidths(page, JUNE_LAST, async (viewport) => {
    const assets = assetsOf(page);
    const liabilities = liabilitiesOf(page);
    const totals = reportTable(page, 'Totals');
    await expectBrokenSection(
      viewport,
      brokenAssets(page, {
        broken: [['Gold', 835]],
        unbroken: [
          ['Cash and deposits', 165],
          ['Cash', 100],
          ['Bank deposits', 65],
        ],
        scale: 165,
      }),
    );
    await expectBrokenSection(
      viewport,
      brokenLiabilities(page, {
        broken: [[LONG_ACCOUNT_NAME, 90]],
        unbroken: [
          ['Credit card payable', 6],
          ['Overdraft', 4],
        ],
        scale: 6,
      }),
    );
    await expectRowsAsRead(
      assets,
      'Share of total assets',
      [
        ['Cash and deposits', '165,000,000,000', '16.5%'],
        ['Cash', '100,000,000,000', '10.0%'],
        ['Bank deposits', '65,000,000,000', '6.5%'],
        ['Gold', '835,000,000,000', '83.5%'],
      ],
      ['Total assets', '1,000,000,000,000'],
    );
    await expectRowsAsRead(
      liabilities,
      'Share of total liabilities',
      [
        ['Credit card payable', '600,000,000,000', '6.0%'],
        [LONG_ACCOUNT_NAME, '9,000,000,000,000', '90.0%'],
        ['Overdraft', '400,000,000,000', '4.0%'],
      ],
      ['Total liabilities', '10,000,000,000,000'],
    );
    await expectTotalsAsRead(totals, [
      ['Total assets', '1,000,000,000,000'],
      ['Total liabilities', '10,000,000,000,000'],
      ['Net worth', '-9,000,000,000,000'],
    ]);
    for (const name of ['Cash', 'Gold']) {
      await expect(assets.getByRole('link', { name, exact: true })).toBeVisible();
    }
    await expectProportionalBars(totals, [
      ['Total assets', 1],
      ['Total liabilities', 10],
    ]);
    await expectBarFillsColumn(viewport, totals, 'Total liabilities', ['Total assets', 'Total liabilities', 'Net worth']);
    await expectWholeBar(totals, 'Total assets', TYPE_COLOUR.Assets);
    await expectWholeBar(totals, 'Total liabilities', TYPE_COLOUR.Liabilities);
    await expectNoBars(totals, ['Net worth']);
    await expectBarsHidden(assets, ['Cash and deposits', 'Cash', 'Bank deposits', 'Gold']);
    await expectBarsHidden(liabilities, ['Credit card payable', LONG_ACCOUNT_NAME, 'Overdraft']);
    await expectBarsClearOfFigures(assets, ['Cash and deposits', 'Cash', 'Bank deposits', 'Gold']);
    await expectBarsClearOfFigures(liabilities, ['Credit card payable', LONG_ACCOUNT_NAME, 'Overdraft']);
    if (viewport.width === PHONE.width) await expectNoSidewaysScroll(page);
  });
});

test('draws an Income statement with a dominant Account on one linear scale, without a break or the line', async ({ page }) => {
  test.slow();
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await addAccount(page, 'Expenses', { name: 'Rent', activeFrom: BOOKS_OPEN });
  await postEntries(page, [
    earned(IN_JUNE, memoOf('Salary'), '2000'),
    spent(IN_JUNE, memoOf('Rent'), '835', added('Rent')),
    spent(IN_JUNE, memoOf('Food'), '90'),
    spent(IN_JUNE, memoOf('Bus'), '50', 'Transportation'),
    spent(IN_JUNE, memoOf('Other'), '25', 'Other living expenses'),
  ]);

  await atBothWidths(page, `${STATEMENT}?from=2026-06-01&to=2026-06-30`, async (viewport) => {
    await expectPlainSection(viewport, {
      table: statementTable(page, 'Expenses'),
      colour: TYPE_COLOUR.Expenses,
      total: 'Total expenses',
      rows: [
        ['Rent', 835],
        ['Living expenses', 165],
        ['Food', 90],
        ['Transportation', 50],
        ['Other living expenses', 25],
      ],
    });
    await expectNotes(page, NOTE.en, { tables: [], under: [] });
  });
});
