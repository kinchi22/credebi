import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { deleteListed, listedHeading, type Heading } from './entries';
import { COLD_VISIT_TODAY, SURFACES_AND_COLD_VISIT, type Surface } from './entry-surfaces';
import {
  confirmBulkDelete,
  expectSelectionOutcome,
  headingOf,
  openWith,
  selectByMemo,
  TWO_ENTRIES_DELETED,
  twoLineOf,
} from './select-entries';

async function selectTheOnlyTwo(page: Page, surface: Surface): Promise<readonly Heading[]> {
  const run = randomUUID();
  const listed = ['First', 'Second'].map((label) => ({ ...headingOf(run, label), day: COLD_VISIT_TODAY }));
  await openWith(
    page,
    surface,
    listed.map((heading) => twoLineOf(heading, 'Food', 'Cash', '1000')),
  );
  await selectByMemo(page, surface, listed);
  return listed;
}

async function expectOutcomeKept(page: Page, surface: Surface, outcome: string): Promise<void> {
  await expect(surface.empty(page)).toBeVisible();
  await expectSelectionOutcome(page, surface, outcome);
}

for (const surface of SURFACES_AND_COLD_VISIT) {
  test.describe(`bulk deleting every Entry there is in ${surface.name}`, () => {
    test('shows the empty message and keeps the deletion announced, with the page heading focused', async ({ page }) => {
      test.slow();
      await selectTheOnlyTwo(page, surface);

      await confirmBulkDelete(page, 2);

      await expectOutcomeKept(page, surface, TWO_ENTRIES_DELETED);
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
