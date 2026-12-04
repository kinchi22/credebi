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

const ENTRIES = '[data-testid="entry"]';

const ENTRIES_AND_LINES = `${ENTRIES}, [data-testid="entry-line"]`;

async function openLongLog(page: Page, surface: Surface): Promise<Locator> {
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
  await markToggled(entry);
  await chevron(entry, FAR_DOWN_MULTI_LINE).click();
  await expect.poll(() => transitionStarted(page), { timeout: 30_000 }).toBe(true);
  await expect.poll(() => transitionFinished(page), { timeout: 60_000 }).toBe(true);
}

const ROOT_GROUP = 1;

async function collapseAndWait(page: Page, entry: Locator): Promise<void> {
  await recordTransitionGroups(page);
  await markToggled(entry);
  await chevron(entry, FAR_DOWN_MULTI_LINE).click();
  await expect.poll(() => transitionStarted(page), { timeout: 30_000 }).toBe(true);
  await expect.poll(() => transitionFinished(page), { timeout: 60_000 }).toBe(true);
  await expectExpanded(entry, FAR_DOWN_MULTI_LINE, false);
}

async function expectOnlyOnScreenNamed(page: Page, onScreenBefore: number): Promise<void> {
  const linesOfToggled = shownLines(FAR_DOWN_MULTI_LINE).length;
  expect(
    await namedForTransition(page),
    'elements named for the View Transition: only the Entries and lines on screen, and :root',
  ).toBeLessThanOrEqual(onScreenBefore + linesOfToggled + ROOT_GROUP);
  expect(await animationsRead(page), 'the transition animations could be read').toBe(true);
}

for (const surface of SURFACES) {
  test(`shows every line of a Multi-line Entry far down ${surface.name} when it expands at 390px, without reloading the page`, async ({ page }) => {
    test.slow();
    const entry = await openLongLog(page, surface);
    await page.evaluate('window.stayedOnThePage = true');

    await chevron(entry, FAR_DOWN_MULTI_LINE).click();

    await expectExpanded(entry, FAR_DOWN_MULTI_LINE, true);
    await expectDetailed(entry, shownLines(FAR_DOWN_MULTI_LINE), 'stacked');
    expect(await page.evaluate('window.stayedOnThePage'), 'the page was not reloaded').toBe(true);
  });

  test(`runs a View Transition when a Multi-line Entry far down ${surface.name} expands at 390px`, async ({ page }) => {
    test.slow();
    const entry = await openLongLog(page, surface);
    const onScreenBefore = await onScreenCount(page, ENTRIES_AND_LINES);

    await expandAndWait(page, entry);

    await expectOnlyOnScreenNamed(page, onScreenBefore);
    expect(await transitionAnimations(page), 'animations ran on ::view-transition pseudo-elements').toBeGreaterThan(0);
    await expectExpanded(entry, FAR_DOWN_MULTI_LINE, true);
  });

  test(`names no more elements for the View Transition than the Entries and lines on screen, and :root, when a Multi-line Entry expands in ${surface.name} at 390px`, async ({ page }) => {
    test.slow();
    const entry = await openLongLog(page, surface);
    const onScreenBefore = await onScreenCount(page, ENTRIES_AND_LINES);

    await expandAndWait(page, entry);

    await expectOnlyOnScreenNamed(page, onScreenBefore);
  });

  test(`slides every Entry on screen below a Multi-line Entry rather than jumping it when it expands in ${surface.name} at 390px`, async ({ page }) => {
    test.slow();
    const entry = await openLongLog(page, surface);
    const onScreenBefore = await onScreenCount(page, ENTRIES_AND_LINES);
    const onScreenBelow = await onScreenCount(page, ENTRIES, entry);
    expect(onScreenBelow, 'Entries are on screen below the Entry that expands').toBeGreaterThan(0);

    await expandAndWait(page, entry);

    await expectOnlyOnScreenNamed(page, onScreenBefore);
    const { below, slid } = await belowThatSlid(page);
    expect(below, 'the Entries on screen below the Entry that expands are in the transition').toBe(onScreenBelow);
    expect(slid, 'each of them has a group animation that moves it').toBe(below);
  });

  test(`slides every Entry on screen below a Multi-line Entry, those coming onto the screen included, rather than jumping it when it collapses in ${surface.name} at 390px`, async ({ page }) => {
    test.slow();
    const entry = await openLongLog(page, surface);
    await expandAndWait(page, entry);
    await expectExpanded(entry, FAR_DOWN_MULTI_LINE, true);
    const onScreenBeforeCollapse = await onScreenCount(page, ENTRIES, entry);

    await collapseAndWait(page, entry);

    const onScreenAfterCollapse = await onScreenCount(page, ENTRIES, entry);
    expect(onScreenAfterCollapse, 'more Entries are on screen below the Entry once it collapses').toBeGreaterThan(
      onScreenBeforeCollapse,
    );
    const { below, slid } = await belowThatSlid(page);
    expect(below, 'the Entries on screen below the Entry before and after it collapses are in the transition').toBeGreaterThanOrEqual(
      onScreenAfterCollapse,
    );
    expect(slid, 'each of them has a group animation that moves it').toBe(below);
  });
}
