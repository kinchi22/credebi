import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { type Heading, openEntryForm, pressEntryMenuItem, submit, submitTwoLineEntry, twoLine } from './entries';
import { type Change, CHANGES, expectAnnounced, expectEntries, type Listed, openWithThree } from './entry-changes';
import { results, search } from './entry-search';
import { COLD_VISIT_TODAY, ENTRY_LOG, ENTRY_SEARCH, ENTRY_SEARCH_COLD_VISIT, type Surface } from './entry-surfaces';
import { SAVE_AS_FREQUENT_ENTRY, saveAsDialog, savedAnnouncement } from './entry-templates';
import { abortEveryReadAfterTheChange, ENTRY_SEARCH_PATH, rangePath } from './routes';
import { type FaultSection, injectFaults } from './section-faults';
import { entriesNotLoaded, sectionError, tryAgain } from './section-states';
import { headingOf } from './select-entries';
import { BOOKS_OPEN, signIn } from './session';

type Rendered = {
  readonly surface: Surface;
  readonly fault: FaultSection;
  readonly visit: string;
  readonly changes: readonly Change[];
  readonly expectRenderFailing: (page: Page) => Promise<void>;
};

function postedAfter([first]: Listed): Heading {
  const posted = (text: string): string => text.replace(/^\S+/, 'Posted');
  return { day: first.day, title: posted(first.title ?? ''), memo: posted(first.memo) };
}

const POSTING: Change = {
  name: 'posting an Entry',
  prepare: async (page, surface, listed) => {
    const form = await openEntryForm(page, 'Two-line mode');
    await expectEntries(page, surface, listed);
    return () => submitTwoLineEntry(form, twoLine(postedAfter(listed)));
  },
  current: (listed) => [postedAfter(listed), ...listed],
  gone: () => [],
};

const nothingMore = (): Promise<void> => Promise.resolve();

const RENDERED: readonly Rendered[] = [
  {
    surface: ENTRY_LOG,
    fault: 'entries.list',
    visit: ENTRY_LOG.path,
    changes: [...CHANGES, POSTING],
    expectRenderFailing: nothingMore,
  },
  {
    surface: { ...ENTRY_SEARCH, name: 'Entry search with a query' },
    fault: 'entry-search.results',
    visit: rangePath(ENTRY_SEARCH_PATH, COLD_VISIT_TODAY, COLD_VISIT_TODAY),
    changes: CHANGES,
    expectRenderFailing: nothingMore,
  },
  {
    surface: ENTRY_SEARCH_COLD_VISIT,
    fault: 'entry-search.cold-visit',
    visit: ENTRY_SEARCH_PATH,
    changes: CHANGES,
    expectRenderFailing: async (page) => {
      await page.goto(ENTRY_SEARCH_PATH);
      await expect(sectionError(page)).toBeVisible();
    },
  },
];

for (const { surface, fault, visit, changes, expectRenderFailing } of RENDERED) {
  test(`shows the Section error when the server read of a first visit to ${surface.name} fails`, async ({ page }) => {
    await signIn(page, { accountsStartOn: BOOKS_OPEN });
    await injectFaults(page, { [fault]: 'fail' });

    await page.goto(visit);

    await expect(sectionError(page)).toBeVisible();
    await expect(tryAgain(page)).toHaveCount(1);
  });

  for (const change of changes) {
    test.describe(`${change.name} in ${surface.name} while the server render fails`, () => {
      test('keeps the Entries shown, with the failure message and Try again, while every later read fails, and Try again then shows the current Entries', async ({ page }) => {
        test.slow();
        const listed = await openWithThree(page, surface);
        const commit = await change.prepare(page, surface, listed);
        const failing = await abortEveryReadAfterTheChange(page, surface.path);
        await injectFaults(page, { [fault]: 'fail' });

        await commit();

        await expect(surface.showMore(page)).toHaveAccessibleName(/try again/i);
        await expect(entriesNotLoaded(page)).toBeVisible();
        await expectEntries(page, surface, listed);
        await expect(sectionError(page)).toHaveCount(0);
        await expectAnnounced(page, change);

        await expect.poll(failing.settled).toBe(true);
        failing.release();
        await surface.showMore(page).click();

        await expectEntries(page, surface, change.current(listed));
        for (const heading of change.gone(listed)) await expect(surface.entry(page, heading)).toHaveCount(0);
        await expect(entriesNotLoaded(page)).toHaveCount(0);
        await expect(tryAgain(page)).toHaveCount(0);
        await expect(sectionError(page)).toHaveCount(0);
        await expectRenderFailing(page);
      });

      test('brings the list up to date with no error shown when only the server render fails', async ({ page }) => {
        test.slow();
        const listed = await openWithThree(page, surface);
        const commit = await change.prepare(page, surface, listed);
        await injectFaults(page, { [fault]: 'fail' });

        await commit();

        await expectEntries(page, surface, change.current(listed));
        for (const heading of change.gone(listed)) await expect(surface.entry(page, heading)).toHaveCount(0);
        await expect(sectionError(page)).toHaveCount(0);
        await expect(tryAgain(page)).toHaveCount(0);
        await expect(entriesNotLoaded(page)).toHaveCount(0);
        await expectAnnounced(page, change);
        await expectRenderFailing(page);
      });
    });
  }
}

test('shows the Section error, not the empty message, when the render after a post onto an empty Entry log fails, and Try again shows the Entry once reads work', async ({ page }) => {
  test.slow();
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  const form = await openEntryForm(page, 'Two-line mode');
  await expect(ENTRY_LOG.empty(page)).toBeVisible();
  const faults = await injectFaults(page, { 'entries.list': 'fail' });
  const posted = { ...headingOf(randomUUID(), 'Posted'), day: COLD_VISIT_TODAY };

  await submitTwoLineEntry(form, twoLine(posted));

  await expect(sectionError(page)).toBeVisible();
  await expect(ENTRY_LOG.empty(page)).toHaveCount(0);

  await faults.set({});
  await tryAgain(page).click();

  await expect(ENTRY_LOG.entry(page, posted)).toHaveCount(1);
  await expect(sectionError(page)).toHaveCount(0);
});

test('keeps the Entries shown when the render after saving an Entry template fails', async ({ page }) => {
  test.slow();
  const listed = await openWithThree(page, ENTRY_LOG);
  await pressEntryMenuItem(ENTRY_LOG.entry(page, listed[0]), SAVE_AS_FREQUENT_ENTRY);
  const dialog = saveAsDialog(page);
  await expect(dialog).toBeVisible();
  await injectFaults(page, { 'entries.list': 'fail' });

  await submit(dialog, 'Save');

  await expect(dialog).toBeHidden();
  await expect(savedAnnouncement(page)).toHaveCount(1);
  await expectEntries(page, ENTRY_LOG, listed);
  await expect(sectionError(page)).toHaveCount(0);
  await expect(tryAgain(page)).toHaveCount(0);
});

test('shows the Section error when a new query in Entry search fails', async ({ page }) => {
  test.slow();
  const listed = await openWithThree(page, ENTRY_SEARCH);
  await injectFaults(page, { 'entry-search.results': 'fail' });

  await search(page, { memo: listed[0].memo });

  await expect(sectionError(page)).toBeVisible();
  await expect(results(page)).toHaveCount(0);
});
