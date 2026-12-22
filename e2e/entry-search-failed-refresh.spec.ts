import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { deleteButton, deleteListed, type Heading, listedHeading, openDelete, openEditEntry, saveEdit } from './entries';
import { COLD_VISIT_TODAY, ENTRY_SEARCH_COLD_VISIT as SURFACE } from './entry-surfaces';
import { abortEveryReadAfterTheChange, ENTRY_SEARCH_PATH } from './routes';
import { injectFaults } from './section-faults';
import { entriesNotLoaded, sectionError, statusSaying, tryAgain } from './section-states';
import { confirmBulkDelete, headingOf, openWith, selectByMemo, twoLineOf } from './select-entries';
import { BOOKS_OPEN, signIn } from './session';

type Listed = readonly [Heading, Heading, Heading];

type Change = {
  readonly name: string;
  readonly prepare: (page: Page, listed: Listed) => Promise<() => Promise<void>>;
  readonly current: (listed: Listed) => readonly Heading[];
  readonly gone: (listed: Listed) => readonly Heading[];
  readonly announcement?: string;
};

const rewritten = (heading: Heading): Heading => ({ ...heading, memo: heading.memo.replace(/^\S+/, 'Rewritten') });

const CHANGES: readonly Change[] = [
  {
    name: 'deleting one Entry',
    prepare: async (page, [first]) => {
      const dialog = await openDelete(SURFACE.entry(page, first));
      return async () => {
        await deleteButton(dialog).click();
        await expect(dialog).toBeHidden();
      };
    },
    current: ([, second, third]) => [second, third],
    gone: ([first]) => [first],
  },
  {
    name: 'editing an Entry',
    prepare: async (page, [first]) => {
      const dialog = await openEditEntry(SURFACE.entry(page, first));
      await dialog.getByLabel('Memo').fill(rewritten(first).memo);
      return () => saveEdit(dialog);
    },
    current: ([first, second, third]) => [rewritten(first), second, third],
    gone: ([first]) => [first],
  },
  {
    name: 'bulk deleting several Entries',
    prepare: async (page, [first, second]) => {
      await selectByMemo(page, SURFACE, [first, second]);
      return () => confirmBulkDelete(page, 2);
    },
    current: ([, , third]) => [third],
    gone: ([first, second]) => [first, second],
    announcement: '2 entries deleted.',
  },
  {
    name: 'a bulk delete that refuses some of the selected Entries',
    prepare: async (page, [first, second]) => {
      await selectByMemo(page, SURFACE, [first, second]);
      const other = await page.context().newPage();
      await other.goto('/entries');
      await deleteListed(listedHeading(other, first));
      await expect(listedHeading(other, first)).toHaveCount(0);
      await other.close();
      return () => confirmBulkDelete(page, 2);
    },
    current: ([, second, third]) => [second, third],
    gone: ([first]) => [first],
    announcement: 'Nothing was deleted.',
  },
];

async function openWithThree(page: Page): Promise<Listed> {
  const run = randomUUID();
  const headingAs = (label: string): Heading => ({ ...headingOf(run, label), day: COLD_VISIT_TODAY });
  const listed: Listed = [headingAs('First'), headingAs('Second'), headingAs('Third')];
  await openWith(
    page,
    SURFACE,
    listed.map((heading) => twoLineOf(heading, 'Food', 'Cash', '1000')),
  );
  await expect(SURFACE.shown(page)).toHaveCount(listed.length);
  return listed;
}

async function expectEntries(page: Page, headings: readonly Heading[]): Promise<void> {
  await expect(SURFACE.shown(page)).toHaveCount(headings.length);
  for (const heading of headings) await expect(SURFACE.entry(page, heading)).toHaveCount(1);
}

async function expectAnnounced(page: Page, change: Change): Promise<void> {
  if (change.announcement !== undefined) await expect(statusSaying(page, change.announcement)).toHaveCount(1);
}

test('shows the Section error when the first default search of a visit to Entry search with no query fails', async ({ page }) => {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await injectFaults(page, { 'entry-search.results': 'fail' });

  await page.goto(ENTRY_SEARCH_PATH);

  await expect(sectionError(page)).toContainText('Results');
  await expect(tryAgain(page)).toHaveCount(1);
});

for (const change of CHANGES) {
  test.describe(`${change.name} in Entry search with no query`, () => {
    test('keeps the Entries shown, with the failure message and Try again, while every later read fails, and Try again shows the current Entries by rereading them, even while the default search still fails', async ({ page }) => {
      test.slow();
      const listed = await openWithThree(page);
      const commit = await change.prepare(page, listed);
      const failing = await abortEveryReadAfterTheChange(page, ENTRY_SEARCH_PATH);

      await commit();

      await expect(SURFACE.showMore(page)).toHaveAccessibleName(/try again/i);
      await expect(entriesNotLoaded(page)).toBeVisible();
      await expectEntries(page, listed);
      await expect(sectionError(page)).toHaveCount(0);
      await expectAnnounced(page, change);

      await expect.poll(failing.settled).toBe(true);
      failing.release();
      await injectFaults(page, { 'entry-search.results': 'fail' });
      await SURFACE.showMore(page).click();

      await expectEntries(page, change.current(listed));
      for (const heading of change.gone(listed)) await expect(SURFACE.entry(page, heading)).toHaveCount(0);
      await expect(entriesNotLoaded(page)).toHaveCount(0);
      await expect(tryAgain(page)).toHaveCount(0);
      await expect(sectionError(page)).toHaveCount(0);
    });

    test('brings the list up to date with no Section error when only the default search fails', async ({ page }) => {
      test.slow();
      const listed = await openWithThree(page);
      const commit = await change.prepare(page, listed);
      await injectFaults(page, { 'entry-search.results': 'fail' });

      await commit();

      await expectEntries(page, change.current(listed));
      for (const heading of change.gone(listed)) await expect(SURFACE.entry(page, heading)).toHaveCount(0);
      await expect(sectionError(page)).toHaveCount(0);
      await expect(tryAgain(page)).toHaveCount(0);
      await expect(entriesNotLoaded(page)).toHaveCount(0);
      await expectAnnounced(page, change);
    });
  });
}
