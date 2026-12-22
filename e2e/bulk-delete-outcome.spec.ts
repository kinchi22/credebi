import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { deleteListed, listedHeading, type Heading } from './entries';
import { entryMemo } from './entry-density';
import { COLD_VISIT_TODAY, ENTRY_LOG, ENTRY_SEARCH, ENTRY_SEARCH_COLD_VISIT, type Surface } from './entry-surfaces';
import { confirmBulkDelete, countShown, headingOf, openWith, twoLineOf } from './select-entries';

const SURFACES_AND_COLD_VISIT: readonly Surface[] = [
  ENTRY_LOG,
  { ...ENTRY_SEARCH, name: 'Entry search with a query' },
  ENTRY_SEARCH_COLD_VISIT,
];

const statusSaying = (page: Page, text: string): ReturnType<Page['getByRole']> =>
  page.getByRole('status').filter({ hasText: text });

async function selectTheOnlyTwo(page: Page, surface: Surface): Promise<readonly Heading[]> {
  const run = randomUUID();
  const listed = ['First', 'Second'].map((label) => ({ ...headingOf(run, label), day: COLD_VISIT_TODAY }));
  await openWith(
    page,
    surface,
    listed.map((heading) => twoLineOf(heading, 'Food', 'Cash', '1000')),
  );
  for (const heading of listed) await entryMemo(surface.entry(page, heading), heading).click();
  await expect(countShown(page, listed.length)).toBeVisible();
  return listed;
}

async function expectOutcomeKept(page: Page, surface: Surface, outcome: string): Promise<void> {
  await expect(surface.empty(page)).toBeVisible();
  await expect(statusSaying(page, outcome)).toHaveCount(1);
  await expect(surface.heading(page)).toBeFocused();
}

for (const surface of SURFACES_AND_COLD_VISIT) {
  test.describe(`bulk deleting every Entry there is in ${surface.name}`, () => {
    test('shows the empty message and keeps the deletion announced, with the page heading focused', async ({ page }) => {
      test.slow();
      await selectTheOnlyTwo(page, surface);

      await confirmBulkDelete(page, 2);

      await expectOutcomeKept(page, surface, '2 entries deleted.');
    });

    test('shows the empty message and keeps the refusal announced, with the page heading focused, when every selected Entry was deleted in a second page', async ({ page }) => {
      test.slow();
      const listed = await selectTheOnlyTwo(page, surface);
      const other = await page.context().newPage();
      await other.goto('/entries');
      for (const heading of listed) {
        await deleteListed(listedHeading(other, heading));
        await expect(listedHeading(other, heading)).toHaveCount(0);
      }
      await other.close();

      await confirmBulkDelete(page, 2);

      await expectOutcomeKept(page, surface, 'Nothing was deleted.');
    });
  });
}
