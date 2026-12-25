import { expect, test } from '@playwright/test';
import { BOOKS_OPEN } from './accounts';
import { showButton, statementTable } from './income-statement';
import { INITIAL_CHART } from './initial-chart';
import { reportTables } from './report-tables';
import { INCOME_STATEMENT_PATH as STATEMENT } from './routes';
import { signIn } from './session';
import { JUST_BELOW_SPLIT, PHONE, WIDE } from './viewport';

const READING_ORDER = ['Expenses', 'Revenue', 'Totals'] as const;

const initialAccounts = (type: 'Expenses' | 'Revenue'): readonly string[] =>
  INITIAL_CHART.en[type].flatMap((node) => (node.kind === 'group' ? node.members : [node])).map(({ name }) => name);

for (const { at, size } of [
  { at: 'at 390px', size: PHONE },
  { at: 'at 1279px', size: JUST_BELOW_SPLIT },
  { at: 'at 1280px', size: WIDE },
] as const) {
  test(`reads the tables in the order Expenses, Revenue, Totals, ${at}`, async ({ page }) => {
    await signIn(page, { accountsStartOn: BOOKS_OPEN });
    await page.setViewportSize(size);
    await page.goto(STATEMENT);

    const tables = reportTables(page);
    await expect(tables).toHaveCount(READING_ORDER.length);
    for (const [index, name] of READING_ORDER.entries()) {
      await expect(tables.nth(index)).toHaveAccessibleName(name);
    }
  });

  test(`moves focus through the Account links of Expenses before those of Revenue, ${at}`, async ({ page }) => {
    await signIn(page, { accountsStartOn: BOOKS_OPEN });
    await page.setViewportSize(size);
    await page.goto(STATEMENT);
    for (const type of ['Expenses', 'Revenue'] as const) {
      await expect(statementTable(page, type).getByRole('link')).toHaveText([...initialAccounts(type)]);
    }
    const focusedLink = reportTables(page).getByRole('link').and(page.locator(':focus'));
    const expected = [...initialAccounts('Expenses'), ...initialAccounts('Revenue')];

    await showButton(page).focus();
    const visited: string[] = [];
    for (let presses = 0; presses < 50 && visited.length < expected.length; presses += 1) {
      await page.keyboard.press('Tab');
      if ((await focusedLink.count()) > 0) visited.push(await focusedLink.innerText());
    }

    expect(visited).toEqual(expected);
  });
}
