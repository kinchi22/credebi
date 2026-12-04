import { expect, test, type Locator, type Page } from '@playwright/test';
import { entries, listedHeading } from './entries';
import { chevron, expectDetailed, expectExpanded, shownLines } from './entry-density';
import { resultFor, results, search } from './entry-search';
import {
  groupsSeen,
  LONG_LOG_SIZE,
  FAR_DOWN_MULTI_LINE,
  onScreen,
  onScreenBelow,
  postLongLog,
  recordTransitionGroups,
  namedEntriesSeen,
  transitionFinished,
  transitionSeen,
} from './long-log';
import { ENTRY_SEARCH_PATH } from './routes';
import { BOOKS_OPEN, signIn } from './session';
import { PHONE } from './viewport';

type Surface = {
  readonly name: string;
  readonly open: (page: Page) => Promise<Locator>;
  readonly entry: (page: Page) => Locator;
};

const SURFACES: readonly Surface[] = [
  {
    name: 'the Entry log',
    open: async (page) => {
      await page.goto('/entries');
      return entries(page);
    },
    entry: (page) => listedHeading(page, FAR_DOWN_MULTI_LINE),
  },
  {
    name: 'an Entry search result',
    open: async (page) => {
      await page.goto(ENTRY_SEARCH_PATH);
      await search(page, {});
      return results(page);
    },
    entry: (page) => resultFor(page, FAR_DOWN_MULTI_LINE.memo),
  },
];

const ENTRIES_AND_LINES = '[data-testid="entry"], [data-testid="entry-line"]';

async function openLongLog(page: Page, surface: Surface): Promise<Locator> {
  test.slow();
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postLongLog(page);
  await page.setViewportSize(PHONE);
  const list = await surface.open(page);
  await expect(list.getByTestId('entry')).toHaveCount(LONG_LOG_SIZE);
  const entry = surface.entry(page);
  await entry.scrollIntoViewIfNeeded();
  return entry;
}

async function expandAndWait(page: Page, entry: Locator): Promise<void> {
  await recordTransitionGroups(page);
  await chevron(entry, FAR_DOWN_MULTI_LINE).click();
  await expect.poll(() => transitionSeen(page), { timeout: 30_000 }).toBe(true);
  await expect.poll(() => transitionFinished(page), { timeout: 60_000 }).toBe(true);
}

for (const surface of SURFACES) {
  test(`shows every line of a Multi-line Entry far down ${surface.name} when it expands at 390px, without reloading the page`, async ({ page }) => {
    const entry = await openLongLog(page, surface);
    await page.evaluate('window.stayedOnThePage = true');

    await chevron(entry, FAR_DOWN_MULTI_LINE).click();

    await expectExpanded(entry, FAR_DOWN_MULTI_LINE, true);
    await expectDetailed(entry, shownLines(FAR_DOWN_MULTI_LINE), 'stacked');
    expect(await page.evaluate('window.stayedOnThePage'), 'the page was not reloaded').toBe(true);
  });

  test(`runs a View Transition when a Multi-line Entry far down ${surface.name} expands at 390px`, async ({ page }) => {
    const entry = await openLongLog(page, surface);

    await expandAndWait(page, entry);

    await expectExpanded(entry, FAR_DOWN_MULTI_LINE, true);
  });

  test(`names no more elements for the View Transition than the Entries and lines on screen when a Multi-line Entry expands in ${surface.name} at 390px`, async ({ page }) => {
    const entry = await openLongLog(page, surface);
    const onScreenBefore = await onScreen(page, ENTRIES_AND_LINES);

    await expandAndWait(page, entry);

    const linesOfToggled = shownLines(FAR_DOWN_MULTI_LINE).length;
    expect(await groupsSeen(page)).toBeLessThanOrEqual(onScreenBefore + linesOfToggled);
  });

  test(`slides the Entries below a Multi-line Entry rather than jumping them when it expands in ${surface.name} at 390px`, async ({ page }) => {
    const entry = await openLongLog(page, surface);
    const below = await onScreenBelow(page, '[data-testid="entry"]', entry);
    expect(below, 'Entries are on screen below the Entry that expands').toBeGreaterThan(0);

    await expandAndWait(page, entry);

    expect(await namedEntriesSeen(page)).toBeGreaterThanOrEqual(below);
  });
}
