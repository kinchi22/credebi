import { randomUUID } from 'node:crypto';
import { expect, type Page } from '@playwright/test';
import { deleteButton, deleteListed, type Heading, listedHeading, openDelete, openEditEntry, saveEdit } from './entries';
import { COLD_VISIT_TODAY, type Surface } from './entry-surfaces';
import { statusSaying } from './section-states';
import { confirmBulkDelete, headingOf, openWith, selectByMemo, TWO_ENTRIES_DELETED, twoLineOf } from './select-entries';

export type Listed = readonly [Heading, Heading, Heading];

export type Change = {
  readonly name: string;
  readonly prepare: (page: Page, surface: Surface, listed: Listed) => Promise<() => Promise<void>>;
  readonly current: (listed: Listed) => readonly Heading[];
  readonly gone: (listed: Listed) => readonly Heading[];
  readonly announcement?: string;
};

export const relabelled = (text: string, word: string): string => text.replace(/^\S+/, word);

export const rewritten = (heading: Heading): Heading => ({ ...heading, memo: relabelled(heading.memo, 'Rewritten') });

export const DELETING_ONE: Change = {
  name: 'deleting one Entry',
  prepare: async (page: Page, surface: Surface, [first]: Listed) => {
    const dialog = await openDelete(surface.entry(page, first));
    return async () => {
      await deleteButton(dialog).click();
      await expect(dialog).toBeHidden();
    };
  },
  current: ([, second, third]) => [second, third],
  gone: ([first]) => [first],
};

export const EDITING: Change = {
  name: 'editing an Entry',
  prepare: async (page: Page, surface: Surface, [first]: Listed) => {
    const dialog = await openEditEntry(surface.entry(page, first));
    await dialog.getByLabel('Memo').fill(rewritten(first).memo);
    return () => saveEdit(dialog);
  },
  current: ([first, second, third]) => [rewritten(first), second, third],
  gone: ([first]) => [first],
};

export const BULK_DELETING: Change = {
  name: 'bulk deleting several Entries',
  prepare: async (page: Page, surface: Surface, [first, second]: Listed) => {
    await selectByMemo(page, surface, [first, second]);
    return () => confirmBulkDelete(page, 2);
  },
  current: ([, , third]) => [third],
  gone: ([first, second]) => [first, second],
  announcement: TWO_ENTRIES_DELETED,
};

const REFUSED_BULK_DELETE: Change = {
  name: 'a bulk delete that refuses some of the selected Entries',
  prepare: async (page: Page, surface: Surface, [first, second]: Listed) => {
    await selectByMemo(page, surface, [first, second]);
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
};

export const CHANGES: readonly Change[] = [DELETING_ONE, EDITING, BULK_DELETING, REFUSED_BULK_DELETE];

export async function openWithThree(page: Page, surface: Surface): Promise<Listed> {
  const run = randomUUID();
  const headingAs = (label: string): Heading => ({ ...headingOf(run, label), day: COLD_VISIT_TODAY });
  const listed: Listed = [headingAs('First'), headingAs('Second'), headingAs('Third')];
  await openWith(
    page,
    surface,
    listed.map((heading) => twoLineOf(heading, 'Food', 'Cash', '1000')),
  );
  await expect(surface.shown(page)).toHaveCount(listed.length);
  return listed;
}

export async function expectEntries(page: Page, surface: Surface, headings: readonly Heading[]): Promise<void> {
  await expect(surface.shown(page)).toHaveCount(headings.length);
  for (const heading of headings) await expect(surface.entry(page, heading)).toHaveCount(1);
}

export async function expectCurrent(page: Page, surface: Surface, change: Change, listed: Listed): Promise<void> {
  await expectEntries(page, surface, change.current(listed));
  for (const heading of change.gone(listed)) await expect(surface.entry(page, heading)).toHaveCount(0);
}

export async function expectAnnounced(page: Page, change: Change): Promise<void> {
  if (change.announcement !== undefined) await expect(statusSaying(page, change.announcement)).toHaveCount(1);
}
