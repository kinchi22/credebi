import { type Locator, type Page } from '@playwright/test';
import { type MultiLineEntry, nameOf } from './entries';
import { line, type Titled } from './entry-density';
import { accountIdsByName, callProcedure, idNamed, withSession } from './seeding';

export const LONG_LOG_SIZE = 700;

const MULTI_LINE_EVERY = 10;

const FIRST_DAY = Date.UTC(2024, 0, 1);

const BATCH = 20;

const MS_PER_DAY = 86_400_000;

const dayNumbered = (index: number): string =>
  new Date(FIRST_DAY + index * MS_PER_DAY).toISOString().slice(0, 10);

const isMultiLine = (index: number): boolean => index % MULTI_LINE_EVERY === 0;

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

export const longLog: readonly Titled[] = Array.from({ length: LONG_LOG_SIZE }, (_, index) => longLogEntry(index));

export const FAR_DOWN_MULTI_LINE: Titled = longLogEntry(MULTI_LINE_EVERY);

export async function postLongLog(page: Page): Promise<void> {
  await withSession(page, async (api) => {
    const ids = await accountIdsByName(api);
    for (let first = 0; first < longLog.length; first += BATCH) {
      await Promise.all(
        longLog.slice(first, first + BATCH).map((entry: MultiLineEntry & Titled) =>
          callProcedure(api, 'entries.post', {
            entryDate: entry.day,
            title: entry.title,
            memo: entry.memo,
            lines: entry.lines.map(({ side, account, amount }) => ({
              account: idNamed(ids, nameOf(account), 'account'),
              side: side.toLowerCase(),
              amount: Number(amount),
            })),
          }),
        ),
      );
    }
  });
}

export async function recordTransitionGroups(page: Page): Promise<void> {
  await page.evaluate(`(() => {
    window.groupsSeen = new Set();
    window.namedEntries = new Set();
    window.transitionSeen = false;
    window.transitionFinished = false;
    const sample = () => {
      for (const element of document.querySelectorAll('*')) {
        const name = getComputedStyle(element).viewTransitionName;
        if (name === 'none') continue;
        window.groupsSeen.add(name);
        if (element.getAttribute('data-testid') === 'entry') window.namedEntries.add(name);
      }
    };
    const start = document.startViewTransition.bind(document);
    document.startViewTransition = (update) => {
      const transition = start(async () => {
        sample();
        await update();
        sample();
      });
      window.transitionSeen = true;
      transition.finished.then(() => { window.transitionFinished = true; });
      return transition;
    };
  })()`);
}

const flag = async (page: Page, expression: string): Promise<boolean> =>
  (await page.evaluate<unknown>(expression)) === true;

export const transitionSeen = (page: Page): Promise<boolean> => flag(page, 'window.transitionSeen');

export const transitionFinished = (page: Page): Promise<boolean> => flag(page, 'window.transitionFinished');

export const groupsSeen = async (page: Page): Promise<number> =>
  Number(await page.evaluate('window.groupsSeen.size'));

export const namedEntriesSeen = async (page: Page): Promise<number> =>
  Number(await page.evaluate('window.namedEntries.size'));

const countOnScreen = async (page: Page, selector: string, below: number): Promise<number> =>
  Number(
    await page.evaluate(`[...document.querySelectorAll(${JSON.stringify(selector)})].filter((element) => {
      const box = element.getBoundingClientRect();
      return box.height > 0 && box.bottom > 0 && box.top >= ${String(below)} && box.top < window.innerHeight;
    }).length`),
  );

export const onScreen = (page: Page, selector: string): Promise<number> => countOnScreen(page, selector, -1e9);

export async function onScreenBelow(page: Page, selector: string, entry: Locator): Promise<number> {
  const box = await entry.boundingBox();
  if (box === null) throw new Error('the Entry that expands is not on screen');
  return countOnScreen(page, selector, box.y + box.height);
}
