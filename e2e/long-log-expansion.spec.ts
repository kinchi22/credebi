import { expect, test, type Locator, type Page } from '@playwright/test';
import { entries, listedHeading } from './entries';
import { chevron, expectDetailed, expectExpanded, shownLines } from './entry-density';
import { resultFor, results, search } from './entry-search';
import {
  animationsRead,
  belowThatSlid,
  namedForTransition,
  recordTransitionGroups,
  transitionAnimations,
  transitionFinished,
  transitionStarted,
} from './animations';
import { FAR_DOWN_MULTI_LINE, LONG_LOG_SIZE, markToggled, onScreenCount, postLongLog } from './long-log';
import { loadUntilListed } from './entry-log-pages';
import { loadResultsUpTo } from './entry-search-pages';
import { ENTRY_SEARCH_PATH } from './routes';
import { BOOKS_OPEN, signIn } from './session';
import { PHONE } from './viewport';

type Surface = {
  readonly name: string;
  readonly open: (page: Page) => Promise<Locator>;
  readonly entry: (page: Page) => Locator;
  readonly reveal: (page: Page, list: Locator) => Promise<void>;
};

const ENTRY_LOG: Surface = {
  name: 'the Entry log',
  open: async (page) => {
    await page.goto('/entries');
    return entries(page);
  },
  entry: (page) => listedHeading(page, FAR_DOWN_MULTI_LINE),
  reveal: (page) => loadUntilListed(page, listedHeading(page, FAR_DOWN_MULTI_LINE)),
};

const ENTRY_SEARCH: Surface = {
  name: 'an Entry search result',
  open: async (page) => {
    await page.goto(ENTRY_SEARCH_PATH);
    await search(page, {});
    return results(page);
  },
  entry: (page) => resultFor(page, FAR_DOWN_MULTI_LINE.memo),
  reveal: (page) => loadResultsUpTo(page, LONG_LOG_SIZE),
};

const ENTRIES = '[data-testid="entry"]';

const ENTRIES_AND_LINES = `${ENTRIES}, [data-testid="entry-line"]`;

async function openFarDownEntry(page: Page, surface: Surface): Promise<Locator> {
  const list = await surface.open(page);
  await surface.reveal(page, list);
  const entry = surface.entry(page);
  await entry.scrollIntoViewIfNeeded();
  await markToggled(entry);
  return entry;
}

async function openLongLog(page: Page, surface: Surface): Promise<Locator> {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postLongLog(page);
  await page.setViewportSize(PHONE);
  return openFarDownEntry(page, surface);
}

async function toggleAndWait(page: Page, entry: Locator): Promise<void> {
  await recordTransitionGroups(page);
  await chevron(entry, FAR_DOWN_MULTI_LINE).click();
  await expect.poll(() => transitionStarted(page), { timeout: 30_000 }).toBe(true);
  await expect.poll(() => transitionFinished(page), { timeout: 60_000 }).toBe(true);
}

const ROOT_GROUP = 1;

async function expectOnlyOnScreenNamed(page: Page, onScreenBefore: number): Promise<void> {
  const linesOfToggled = shownLines(FAR_DOWN_MULTI_LINE).length;
  expect(
    await namedForTransition(page),
    'elements named for the View Transition: only the Entries and lines on screen, and :root',
  ).toBeLessThanOrEqual(onScreenBefore + linesOfToggled + ROOT_GROUP);
  expect(await animationsRead(page), 'the transition animations could be read').toBe(true);
}

async function expandAndCheck(page: Page, entry: Locator): Promise<void> {
  await page.evaluate('window.stayedOnThePage = true');
  const onScreenBefore = await onScreenCount(page, ENTRIES_AND_LINES);
  const onScreenBelow = await onScreenCount(page, ENTRIES, entry);
  expect(onScreenBelow, 'Entries are on screen below the Entry that expands').toBeGreaterThan(0);

  await toggleAndWait(page, entry);

  await expectExpanded(entry, FAR_DOWN_MULTI_LINE, true);
  await expectDetailed(entry, shownLines(FAR_DOWN_MULTI_LINE), 'stacked');
  expect(await page.evaluate('window.stayedOnThePage'), 'the page was not reloaded').toBe(true);
  await expectOnlyOnScreenNamed(page, onScreenBefore);
  expect(await transitionAnimations(page), 'animations ran on ::view-transition pseudo-elements').toBeGreaterThan(0);
  const { below, slid } = await belowThatSlid(page);
  expect(below, 'the Entries on screen below the Entry that expands are in the transition').toBe(onScreenBelow);
  expect(slid, 'each of them has a group animation that moves it').toBe(below);
}

async function collapseAndCheck(page: Page, entry: Locator): Promise<void> {
  const onScreenBeforeCollapse = await onScreenCount(page, ENTRIES, entry);

  await toggleAndWait(page, entry);
  await expectExpanded(entry, FAR_DOWN_MULTI_LINE, false);

  const onScreenAfterCollapse = await onScreenCount(page, ENTRIES, entry);
  expect(onScreenAfterCollapse, 'more Entries are on screen below the Entry once it collapses').toBeGreaterThan(
    onScreenBeforeCollapse,
  );
  const { below, slid } = await belowThatSlid(page);
  expect(below, 'the Entries on screen below the Entry before and after it collapses are in the transition').toBe(
    onScreenAfterCollapse,
  );
  expect(slid, 'each of them has a group animation that moves it').toBe(below);
}

test(`expands and collapses a Multi-line Entry far down ${ENTRY_LOG.name} at 390px, showing every line without reloading the page, and sliding every Entry below it in a View Transition both ways`, async ({ page }) => {
  test.slow();
  const entry = await openLongLog(page, ENTRY_LOG);
  await expandAndCheck(page, entry);
  await collapseAndCheck(page, entry);
});

test(`shows every line of a Multi-line Entry far down ${ENTRY_SEARCH.name} when it expands at 390px, without reloading the page, sliding every Entry below it in a View Transition`, async ({ page }) => {
  test.slow();
  const entry = await openLongLog(page, ENTRY_SEARCH);
  await expandAndCheck(page, entry);
});

test(`slides every Entry on screen below a Multi-line Entry, those coming onto the screen included, when it collapses in ${ENTRY_SEARCH.name} at 390px`, async ({ page }) => {
  test.slow();
  const entry = await openLongLog(page, ENTRY_SEARCH);
  await toggleAndWait(page, entry);
  await expectExpanded(entry, FAR_DOWN_MULTI_LINE, true);
  await collapseAndCheck(page, entry);
});
