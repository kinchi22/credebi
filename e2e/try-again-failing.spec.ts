import { expect, test } from '@playwright/test';
import { signInWithSeededEntries } from './progressive-pages';
import { shownOn } from './search-pending';
import { countAnnouncements, SECTION_NOT_LOADED, sectionError, tryAgain } from './section-states';
import {
  activate,
  EVERY_SECTION,
  expectPendingRetry,
  holdRefresh,
  LABELS,
  openFailed,
  openMissedWhileEmpty,
  SECTIONS,
} from './try-again';

for (const section of EVERY_SECTION) {
  const kept = section.failure === 'output' ? ', with focus still on it' : '';

  test(`${section.page}: when ${section.id} fails again, the error is announced again and the button is back to normal${kept}`, async ({ page }) => {
    await signInWithSeededEntries(page);
    await openFailed(page, [section]);
    const held = await holdRefresh(page);
    await activate(tryAgain(page), 'Enter');
    await expect.poll(held.sent).toBe(1);
    const announced = await countAnnouncements(page, SECTION_NOT_LOADED);

    await held.release();

    await expect.poll(announced).toBeGreaterThan(0);
    await expect(sectionError(page)).toContainText(SECTION_NOT_LOADED);
    await expect(tryAgain(page)).toHaveCount(1);
    await expect(tryAgain(page)).not.toHaveAttribute('aria-disabled', 'true');
    await expect(tryAgain(page)).toBeEnabled();
    await expect.poll(() => shownOn(tryAgain(page), LABELS.en)).toEqual({ label: true, icon: false });
    if (section.failure === 'output') await expect(tryAgain(page)).toBeFocused();
  });
}

test('Entries: when entries.list missed while empty fails again, Try again is pending while the request is held, then the error is announced again and the button is back to normal, with focus still on it', async ({ page }) => {
  await openMissedWhileEmpty(page);
  const held = await holdRefresh(page);
  await activate(tryAgain(page), 'Enter');
  await expectPendingRetry(page, SECTIONS.entryList);
  await expect.poll(held.sent).toBe(1);
  const announced = await countAnnouncements(page, SECTION_NOT_LOADED);

  await held.release();

  await expect.poll(announced).toBeGreaterThan(0);
  await expect(sectionError(page)).toContainText(SECTION_NOT_LOADED);
  await expect(tryAgain(page)).toHaveCount(1);
  await expect(tryAgain(page)).not.toHaveAttribute('aria-disabled', 'true');
  await expect(tryAgain(page)).toBeEnabled();
  await expect.poll(() => shownOn(tryAgain(page), LABELS.en)).toEqual({ label: true, icon: false });
  await expect(tryAgain(page)).toBeFocused();
});
