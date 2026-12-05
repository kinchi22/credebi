import { type Locator, type Page } from '@playwright/test';
import { ON_SCREEN_BELOW, TOGGLED } from './animations';
import { postEntries } from './entries';
import { line, type Titled } from './entry-density';

export const LONG_LOG_SIZE = 700;

const MULTI_LINE_EVERY = 10;

const isMultiLine = (index: number): boolean => index % MULTI_LINE_EVERY === 0;

const FIRST_DAY = Date.UTC(2024, 0, 1);

const BATCH = 20;

const MS_PER_DAY = 86_400_000;

const dayNumbered = (index: number): string =>
  new Date(FIRST_DAY + index * MS_PER_DAY).toISOString().slice(0, 10);

function longLogEntry(index: number): Titled {
  const day = dayNumbered(index);
  const memo = `Long log ${String(index)}.`;
  const title = `Entry ${String(index)}`;
  return isMultiLine(index)
    ? {
        day,
        title,
        memo,
        lines: [
          line('Debit', 'Cash', '10000'),
          line('Debit', 'Food', '2500'),
          line('Credit', 'Salary', '12000'),
          line('Credit', 'Opening balance equity', '500'),
        ],
      }
    : { day, title, memo, lines: [line('Debit', 'Food', '1200'), line('Credit', 'Cash', '1200')] };
}

const FAR_DOWN_INDEX = 33 * MULTI_LINE_EVERY;

export const FAR_DOWN_MULTI_LINE: Titled = longLogEntry(FAR_DOWN_INDEX);

function postingRuns(): readonly (readonly Titled[])[] {
  const runs: Titled[][] = [];
  let singles: Titled[] = [];
  for (let index = 0; index < LONG_LOG_SIZE; index += 1) {
    if (isMultiLine(index)) {
      runs.push(singles, [longLogEntry(index)]);
      singles = [];
    } else {
      singles.push(longLogEntry(index));
      if (singles.length === BATCH) {
        runs.push(singles);
        singles = [];
      }
    }
  }
  runs.push(singles);
  return runs.filter((run) => run.length > 0);
}

export async function postLongLog(page: Page): Promise<void> {
  for (const run of postingRuns()) {
    await postEntries(page, run, BATCH);
  }
}

export async function onScreenCount(page: Page, selector: string, below?: Locator): Promise<number> {
  const box = await below?.boundingBox();
  const lowest = box ? String(box.y + box.height) : 'Number.NEGATIVE_INFINITY';
  return Number(
    await page.evaluate(
      `[...document.querySelectorAll(${JSON.stringify(selector)})].filter((element) => (${ON_SCREEN_BELOW})(element, ${lowest})).length`,
    ),
  );
}

export const markToggled = (entry: Locator): Promise<void> =>
  entry.evaluate((element: { setAttribute: (name: string, value: string) => void }, attribute: string) => {
    element.setAttribute(attribute, '');
  }, TOGGLED);
