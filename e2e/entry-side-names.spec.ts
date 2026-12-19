import { test, type Locator, type Page, type ViewportSize } from '@playwright/test';
import { DAY, entries, listedHeading } from './entries';
import {
  expectColumnHeadersForAssistiveTechnology,
  expectDetailed,
  expectNoChevron,
  expectNoSideNameRow,
  line,
  post,
  shownLines,
  type Titled,
} from './entry-density';
import { resultFor, results, search } from './entry-search';
import { expectSideRulesAndHairline } from './entry-side-rules';
import { ENTRY_SEARCH_PATH } from './routes';
import { BOOKS_OPEN, signIn } from './session';
import { WIDE, WIDE_BELOW_SPLIT } from './viewport';

const PAYROLL: Titled = {
  day: DAY,
  title: 'Payroll',
  memo: 'September pay and a lunch',
  lines: [
    line('Debit', 'Cash', '10000'),
    line('Debit', 'Food', '2500'),
    line('Credit', 'Salary', '12000'),
    line('Credit', 'Opening balance equity', '500'),
  ],
};

const LUNCH: Titled = {
  day: DAY,
  title: 'Lunch',
  memo: 'Noodles near the office',
  lines: [line('Debit', 'Food', '3580'), line('Credit', 'Cash', '3580')],
};

const RENT: Titled = {
  day: DAY,
  title: 'Rent',
  memo: 'Rent for the flat by the river for the whole of the coming year, paid in one transfer so that the landlord holds the deposit until the lease ends',
  lines: [line('Debit', 'Other living expenses', '9999999999'), line('Credit', 'Bank deposits', '9999999999')],
};

const POSTED: readonly Titled[] = [PAYROLL, LUNCH, RENT];

async function openWith(page: Page, width: ViewportSize): Promise<void> {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await post(page, POSTED);
  await page.setViewportSize(width);
}

async function expectWithoutSideNames(entry: Locator, posted: Titled): Promise<void> {
  await expectNoChevron(entry);
  await expectDetailed(entry, shownLines(posted), 'side by side');
  await expectNoSideNameRow(entry, posted, shownLines(posted));
  await expectSideRulesAndHairline(entry, posted, shownLines(posted));
}

for (const width of [WIDE_BELOW_SPLIT, WIDE]) {
  test(`hides the Side names of every Entry in the Entry log at ${String(width.width)}px and takes their row away, keeping each Side's rule, the hairline between the Sides and the column headers`, async ({ page }) => {
    test.slow();
    await openWith(page, width);
    await page.goto('/entries');

    for (const posted of POSTED) {
      await expectWithoutSideNames(listedHeading(page, posted), posted);
    }
    await expectColumnHeadersForAssistiveTechnology(entries(page));
  });

  test(`hides the Side names of every result of Entry search at ${String(width.width)}px and takes their row away, keeping each Side's rule, the hairline between the Sides and the column headers`, async ({ page }) => {
    test.slow();
    await openWith(page, width);
    await page.goto(ENTRY_SEARCH_PATH);
    await search(page, {});

    for (const posted of POSTED) {
      await expectWithoutSideNames(resultFor(page, posted.memo), posted);
    }
    await expectColumnHeadersForAssistiveTechnology(results(page));
  });
}
