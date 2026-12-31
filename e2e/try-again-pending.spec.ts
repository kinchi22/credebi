import { expect, test } from '@playwright/test';
import { ENTRY_LOG } from './entry-surfaces';
import { signInWithSeededEntries } from './progressive-pages';
import { ENTRIES_PATH, SETTINGS_PATH } from './routes';
import { isNavigation, LATE_FRAMES, pressAgain } from './search-pending';
import { busySections, countAnnouncements, SECTION_NOT_LOADED, sectionError, tryAgain } from './section-states';
import { linkTo, sidebar } from './sidebar';
import {
  ACTIVATIONS,
  activate,
  type Activation,
  EVERY_SECTION,
  expectPendingRetry,
  holdRefresh,
  openFailed,
  openMissedWhileEmpty,
  pendingButton,
  type RetrySection,
  SECTIONS,
} from './try-again';
import { waitFrames } from './viewport';

const REPRESENTATIVE: RetrySection = SECTIONS.entryForm;

for (const section of EVERY_SECTION) {
  const activations: readonly Activation[] = section === REPRESENTATIVE ? ACTIVATIONS : ['click'];
  for (const activation of activations) {
    test(`${section.page}: ${section.id} is pending at once on ${activation}, sends one request however often it is pressed, and then shows its content`, async ({ page }) => {
      const seeded = await signInWithSeededEntries(page);
      const faults = await openFailed(page, [section]);
      await faults.set({});
      const held = await holdRefresh(page);
      const announced = await countAnnouncements(page, SECTION_NOT_LOADED);

      await activate(tryAgain(page), activation);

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
      expect(await announced(), 'the error is not announced again when pending starts').toBe(0);

      await held.release();

      await expect(section.content(page, seeded)).toBeVisible();
      await expect(sectionError(page)).toHaveCount(0);
      await expect(button).toHaveCount(0);
      await waitFrames(page, LATE_FRAMES);
      expect(held.sent()).toBe(1);
    });
  }
}

test('Entries: with entries.list missed while empty, Try again is pending while the request is held, and the Entries then take over with no second announcement of the error', async ({ page }) => {
  const { faults, posted } = await openMissedWhileEmpty(page);
  await faults.set({});
  const held = await holdRefresh(page);
  const announced = await countAnnouncements(page, SECTION_NOT_LOADED);

  await tryAgain(page).click();

  await expectPendingRetry(page, SECTIONS.entryList);
  await expect.poll(held.sent).toBe(1);

  await held.release();

  await expect(ENTRY_LOG.entry(page, posted)).toHaveCount(1);
  await expect(sectionError(page)).toHaveCount(0);
  await expect(pendingButton(page, SECTIONS.entryList)).toHaveCount(0);
  await waitFrames(page, LATE_FRAMES);
  expect(await announced(), 'the error is not announced again').toBe(0);
});

const PAIRS = [
  [SECTIONS.entryForm, SECTIONS.entryList],
  [SECTIONS.entryFormMode, SECTIONS.accounts],
  [SECTIONS.searchForm, SECTIONS.searchResults],
] as const;

for (const [first, second] of PAIRS) {
  test(`${first.page}: with ${first.id} and ${second.id} failed, only the pressed button is pending, the other can be pressed, and each sends its own request`, async ({ page }) => {
    const seeded = await signInWithSeededEntries(page);
    const faults = await openFailed(page, [first, second]);
    await faults.set({});
    const held = await holdRefresh(page);

    await tryAgain(page).first().click();

    await expectPendingRetry(page, first);
    await expect(tryAgain(page)).toHaveCount(1);
    await expect(tryAgain(page)).not.toHaveAttribute('aria-disabled', 'true');
    await expect(pendingButton(page, second)).toHaveCount(0);

    await tryAgain(page).click();

    await expectPendingRetry(page, second);
    await expectPendingRetry(page, first);

    await held.release();

    await expect.poll(held.sent).toBe(2);

    await expect(first.content(page, seeded)).toBeVisible();
    await expect(second.content(page, seeded)).toBeVisible();
    await expect(sectionError(page)).toHaveCount(0);
    await waitFrames(page, LATE_FRAMES);
    expect(held.sent()).toBe(2);
  });
}

const LEFT = [SECTIONS.entryList, SECTIONS.language] as const;

for (const section of LEFT) {
  const destination =
    section.page === 'Entries' ? { path: SETTINGS_PATH, heading: 'Settings' } : { path: ENTRIES_PATH, heading: 'Entries' };

  test(`${section.page}: leaving by a link while the server is still reading ${section.id} again shows that page at once, and no late result replaces it`, async ({ page }) => {
    await signInWithSeededEntries(page);
    const faults = await openFailed(page, [section]);
    await faults.set({ [section.id]: 'hold' });
    const path = new URL(page.url()).pathname;
    const answer = page.waitForResponse((response) => isNavigation(response.request(), path));
    const heading = page.getByRole('heading', { level: 1, name: destination.heading, exact: true });
    await tryAgain(page).click();
    await answer;
    if (section.failure === 'boundary') await expect(busySections(page)).toHaveCount(1);
    await waitFrames(page, LATE_FRAMES);
    if (section.failure === 'boundary') await expect(busySections(page)).toHaveCount(1);
    if (section.failure === 'output') await expect(sectionError(page)).toBeVisible();

    await linkTo(sidebar(page), destination.path).click();

    await expect(heading).toBeVisible();
    await faults.release(section.id);
    await waitFrames(page, LATE_FRAMES);
    await expect(heading).toBeVisible();
    expect(new URL(page.url()).pathname).toBe(destination.path);
    await expect(sectionError(page)).toHaveCount(0);
  });

  test(`${section.page}: leaving by a link while the request to read ${section.id} again is unanswered shows that page once it is answered, and no late result replaces it`, async ({ page }) => {
    await signInWithSeededEntries(page);
    const faults = await openFailed(page, [section]);
    await faults.set({});
    const held = await holdRefresh(page);
    const heading = page.getByRole('heading', { level: 1, name: destination.heading, exact: true });
    await tryAgain(page).click();
    await expect.poll(held.sent).toBe(1);

    await linkTo(sidebar(page), destination.path).click();
    await held.release();

    await expect(heading).toBeVisible();
    await waitFrames(page, LATE_FRAMES);
    await expect(heading).toBeVisible();
    expect(new URL(page.url()).pathname).toBe(destination.path);
    await expect(sectionError(page)).toHaveCount(0);
  });
}
