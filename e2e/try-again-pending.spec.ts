import { expect, test } from '@playwright/test';
import { signInWithSeededEntries } from './progressive-pages';
import { ENTRIES_PATH, SETTINGS_PATH } from './routes';
import { pressAgain, LATE_FRAMES } from './search-pending';
import { sectionError } from './section-states';
import { linkTo, sidebar } from './sidebar';
import {
  activate,
  EVERY_SECTION,
  expectPendingRetry,
  holdRefresh,
  idleButton,
  KEYS,
  openFailed,
  pendingButton,
  SECTIONS,
} from './try-again';
import { waitFrames } from './viewport';

for (const section of EVERY_SECTION) {
  for (const key of KEYS) {
    test(`${section.page}: ${section.id} is pending at once on ${key}, sends one request however often it is pressed, and then shows its content`, async ({ page }) => {
      const seeded = await signInWithSeededEntries(page);
      const faults = await openFailed(page, [section]);
      await faults.set({});
      const held = await holdRefresh(page);

      await activate(idleButton(page), key);

      await expectPendingRetry(page, section);
      const button = pendingButton(page, section);
      await expect(button).toBeFocused();
      await expect.poll(held.sent).toBe(1);

      await pressAgain(button);
      await page.keyboard.press('Enter');
      await page.keyboard.press('Space');
      await waitFrames(page, LATE_FRAMES);
      await expectPendingRetry(page, section);
      await expect(button).toBeFocused();

      await held.release();

      await expect(section.content(page, seeded)).toBeVisible();
      await expect(sectionError(page)).toHaveCount(0);
      await expect(button).toHaveCount(0);
      await waitFrames(page, LATE_FRAMES);
      expect(held.sent()).toBe(1);
    });
  }
}

const PAIRS = [
  [SECTIONS.entryForm, SECTIONS.entryList],
  [SECTIONS.entryFormMode, SECTIONS.accounts],
  [SECTIONS.searchForm, SECTIONS.searchResults],
] as const;

for (const [first, second] of PAIRS) {
  test(`${first.page}: with ${first.id} and ${second.id} failed, only the pressed button is pending and the other can be pressed`, async ({ page }) => {
    const seeded = await signInWithSeededEntries(page);
    const faults = await openFailed(page, [first, second]);
    await faults.set({});
    const held = await holdRefresh(page);

    await idleButton(page).first().click();

    await expectPendingRetry(page, first);
    await expect(idleButton(page)).toHaveCount(1);
    await expect(idleButton(page)).not.toHaveAttribute('aria-disabled', 'true');
    await expect(pendingButton(page, second)).toHaveCount(0);

    await idleButton(page).click();

    await expectPendingRetry(page, second);
    await expectPendingRetry(page, first);

    await held.release();

    await expect(first.content(page, seeded)).toBeVisible();
    await expect(second.content(page, seeded)).toBeVisible();
    await expect(sectionError(page)).toHaveCount(0);
  });
}

const LEFT = [
  SECTIONS.entryList,
  SECTIONS.language,
  SECTIONS.searchResults,
  SECTIONS.incomeStatement,
  SECTIONS.assetsAndLiabilities,
  SECTIONS.trend,
  SECTIONS.budgetReport,
  SECTIONS.budgetPlan,
] as const;

for (const section of LEFT) {
  const destination =
    section.page === 'Entries' ? { path: SETTINGS_PATH, heading: 'Settings' } : { path: ENTRIES_PATH, heading: 'Entries' };

  test(`${section.page}: leaving by a link while ${section.id} is being read again shows that page, and no late result replaces it`, async ({ page }) => {
    await signInWithSeededEntries(page);
    const faults = await openFailed(page, [section]);
    await faults.set({});
    const held = await holdRefresh(page);
    const heading = page.getByRole('heading', { level: 1, name: destination.heading, exact: true });
    await idleButton(page).click();
    await expect.poll(held.sent).toBe(1);

    await linkTo(sidebar(page), destination.path).click();

    await expect(heading).toBeVisible();
    await held.release();
    await waitFrames(page, LATE_FRAMES);
    await expect(heading).toBeVisible();
    expect(new URL(page.url()).pathname).toBe(destination.path);
    await expect(sectionError(page)).toHaveCount(0);
  });
}
